"""NurseSphere AI Study Tutor — FastAPI service.

Dual-agent Socratic/Guardrail tutor exposing:
  * POST /api/v1/tutor/chat        JSON turn  (full guardrail + execution trace)
  * POST /api/v1/tutor/chat/stream Server-sent events turn
  * POST /api/v1/tutor/quiz        NGN item generation (SATA/Matrix/Bowtie/Single)
  * GET  /api/v1/tutor/case-study  Mock Acute Decompensated Heart Failure case
  * GET  /api/v1/tutor/blueprint   Cognitive-step reference for the UI
  * GET  /api/v1/health            Liveness + backend identity

Run:
    uvicorn main:app --reload --port 8000
"""

from __future__ import annotations

import json
import logging
import os
from contextlib import asynccontextmanager
from typing import Any, AsyncIterator

import httpx
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from models import (
    HealthResponse,
    QuizGenerateRequest,
    QuizGenerateResponse,
    SampleCaseResponse,
    STEP_GUIDANCE,
    NGN_STEP_SEQUENCE,
    TutorChatRequest,
    TutorChatResponse,
)
from case_data import ADHF_CASE
from tutor_engine import TutorOrchestrator, build_backend

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO"),
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
log = logging.getLogger("tutor.api")

API_PREFIX = "/api/v1"
DEFAULT_ORIGINS = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "https://nursesphere-web-woad.vercel.app",
]


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    app.state.http = httpx.AsyncClient(timeout=httpx.Timeout(60.0, connect=10.0))
    backend, provider, model = build_backend(app.state.http)
    app.state.orchestrator = TutorOrchestrator(backend)
    log.info(
        "tutor-service up — backend=%s provider=%s model=%s",
        backend.name,
        provider,
        model,
    )
    try:
        yield
    finally:
        await app.state.http.aclose()


app = FastAPI(
    title="NurseSphere AI Study Tutor",
    version="1.0.0",
    description=(
        "Socratic NGN/NCLEX tutor with a parallel clinical guardrail agent. "
        "The tutor structurally cannot emit an answer: responses are validated "
        "as interrogatives with at least one citation-backed rationale."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o for o in DEFAULT_ORIGINS if o]
    + [o for o in os.getenv("CORS_ORIGINS", "").split(",") if o],
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


def _orchestrator() -> TutorOrchestrator:
    orchestrator: TutorOrchestrator | None = getattr(app.state, "orchestrator", None)
    if orchestrator is None:  # pragma: no cover - lifespan always sets it
        raise HTTPException(status_code=503, detail="tutor engine not initialised")
    return orchestrator


# --------------------------------------------------------------------------- #
# Health
# --------------------------------------------------------------------------- #
@app.get("/health", response_model=HealthResponse, tags=["meta"])
@app.get(f"{API_PREFIX}/health", response_model=HealthResponse, tags=["meta"])
async def health() -> HealthResponse:
    orchestrator = _orchestrator()
    return HealthResponse(
        status="ok",
        backend=orchestrator.backend_name,
        model=orchestrator.model_name,
        schema_validated=True,
    )


# --------------------------------------------------------------------------- #
# Tutor chat
# --------------------------------------------------------------------------- #
@app.post(
    f"{API_PREFIX}/tutor/chat",
    response_model=TutorChatResponse,
    tags=["tutor"],
)
async def chat(request: TutorChatRequest) -> TutorChatResponse:
    """One Socratic turn, evaluated by the guardrail before it is published."""
    try:
        return await _orchestrator().run(request)
    except ValueError as exc:  # schema/enum mismatch surfaced as 422 by pydantic
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:  # noqa: BLE001
        log.exception("chat turn failed")
        raise HTTPException(status_code=502, detail=f"tutor turn failed: {exc}") from exc


@app.post(f"{API_PREFIX}/tutor/chat/stream", tags=["tutor"])
async def chat_stream(request: TutorChatRequest) -> StreamingResponse:
    """SSE stream: status -> token* -> guardrail -> final."""

    async def event_source() -> AsyncIterator[str]:
        try:
            async for event in _orchestrator().stream(request):
                yield (
                    f"event: {event['type']}\n"
                    f"data: {json.dumps(event['data'], default=str)}\n\n"
                )
        except Exception as exc:  # noqa: BLE001
            log.exception("stream failed")
            yield f"event: error\ndata: {str(exc)}\n\n"

    return StreamingResponse(
        event_source(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


# --------------------------------------------------------------------------- #
# Quiz generation
# --------------------------------------------------------------------------- #
@app.post(
    f"{API_PREFIX}/tutor/quiz",
    response_model=QuizGenerateResponse,
    tags=["quiz"],
)
async def generate_quiz(request: QuizGenerateRequest) -> QuizGenerateResponse:
    """Generate NGN-style items; every rationale must carry >= 1 citation."""
    try:
        response = await _orchestrator().generate_quiz(request)
    except Exception as exc:  # noqa: BLE001
        log.exception("quiz generation failed")
        raise HTTPException(status_code=502, detail=f"quiz failed: {exc}") from exc

    missing = [q.id for q in response.questions if not q.rationale.citations]
    if missing:
        raise HTTPException(
            status_code=502,
            detail=f"rationales without citations rejected: {missing}",
        )
    return response


# --------------------------------------------------------------------------- #
# Reference data
# --------------------------------------------------------------------------- #
@app.get(
    f"{API_PREFIX}/tutor/case-study",
    response_model=SampleCaseResponse,
    tags=["reference"],
)
async def sample_case_study() -> SampleCaseResponse:
    """Mock Acute Decompensated Heart Failure case with a full EHR payload."""
    return SampleCaseResponse(case_study=ADHF_CASE, schema_version="1.0")


@app.get(f"{API_PREFIX}/tutor/blueprint", tags=["reference"])
async def blueprint() -> dict[str, Any]:
    """The six NCSBN cognitive steps in canonical order, with guidance."""
    return {
        "steps": [
            {"step": step.value, "order": i + 1, "guidance": STEP_GUIDANCE[step]}
            for i, step in enumerate(NGN_STEP_SEQUENCE)
        ],
        "question_types": ["SATA", "MATRIX", "BOWTIE", "SINGLE"],
    }


if __name__ == "__main__":  # pragma: no cover
    import uvicorn

    uvicorn.run("main:app", host="0.0.0.0", port=int(os.getenv("PORT", "8000")), reload=True)
