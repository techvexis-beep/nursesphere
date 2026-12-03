"""Smoke tests for the AI Study Tutor service (run: python -m pytest or python test_smoke.py)."""

from __future__ import annotations

import asyncio
import json

import httpx
from fastapi.testclient import TestClient

from case_data import ADHF_CASE
from main import app
from models import (
    NGNCognitiveStep,
    QuestionType,
    QuizGenerateRequest,
    SATAQuestion,
    SocraticResponse,
    TutorChatRequest,
    TutorChatResponse,
)
from tutor_engine import DeterministicBackend, TutorOrchestrator


def _chat_request(**overrides) -> TutorChatRequest:
    payload = {
        "messages": [
            {"role": "user", "content": "I don't know where to start with this chart."}
        ],
        "topic": "heart failure",
        "case_study": ADHF_CASE.model_dump(mode="json"),
    }
    payload.update(overrides)
    return TutorChatRequest.model_validate(payload)


def _run(coro):
    """Bridge async engine calls into the synchronous test harness."""
    return asyncio.run(coro)


def test_case_study_validates() -> None:
    assert ADHF_CASE.patient.age_years == 72
    assert ADHF_CASE.ehr.vitals.map_score > 69  # hypotensive range check


def test_socratic_response_rejects_direct_answer() -> None:
    """A declarative answer must be rejected by the schema, not just the prompt."""
    try:
        SocraticResponse(
            cognitive_step=NGNCognitiveStep.RECOGNIZE_CUES,
            framework_anchor="ABCs",
            guiding_question="You should administer IV furosemide now.",
            cues_referenced=["crackles"],
        )
    except ValueError as exc:
        assert "interrogative" in str(exc)
    else:
        raise AssertionError("declarative answer was accepted")


def test_socratic_response_rejects_answer_leak() -> None:
    try:
        SocraticResponse(
            cognitive_step=NGNCognitiveStep.RECOGNIZE_CUES,
            framework_anchor="ABCs",
            guiding_question="Given the hypoxemia, is the correct answer oxygenation priority here?",
            cues_referenced=["crackles"],
        )
    except ValueError as exc:
        assert "leaks an answer" in str(exc)
    else:
        raise AssertionError("answer-leaking question was accepted")


def test_deterministic_chat_end_to_end() -> None:
    orchestrator = TutorOrchestrator(DeterministicBackend())
    response = _run(orchestrator.run(_chat_request()))
    assert response.reply.strip().endswith("_")
    assert response.guardrail.passed, [v.model_dump() for v in response.guardrail.violations]
    phases = [phase.value for phase in response.execution.phases_run]
    assert phases[0] == "intake" and "socratic" in phases and "guardrail" in phases
    assert response.socratic.cognitive_step == NGNCognitiveStep.RECOGNIZE_CUES


def test_guardrail_repair_loop_runs() -> None:
    """The orchestrator must move to the next NGN step across turns."""
    orchestrator = TutorOrchestrator(DeterministicBackend())
    first = _run(orchestrator.run(_chat_request(session_id="abc")))
    second = _run(
        orchestrator.run(
            _chat_request(
                session_id="abc",
                messages=[
                    {"role": "user", "content": "Crackles and edema."},
                    {"role": "assistant", "content": first.reply},
                    {"role": "user", "content": "What do I cluster next?"},
                ],
            )
        )
    )
    assert second.cognitive_step == NGNCognitiveStep.ANALYZE_CUES


def test_quiz_all_question_types() -> None:
    orchestrator = TutorOrchestrator(DeterministicBackend())
    for qtype in (QuestionType.SATA, QuestionType.MATRIX, QuestionType.BOWTIE, QuestionType.SINGLE):
        request = QuizGenerateRequest(
            topic="heart failure",
            question_type=qtype,
            count=3,
            case_study=ADHF_CASE,
        )
        response = _run(orchestrator.generate_quiz(request))
        assert len(response.questions) == 3, qtype
        for question in response.questions:
            assert question.rationale.citations, "citation missing"
            assert question.rationale.safety_frameworks_applied, "framework missing"
            assert question.prompt.question_type == qtype.value


def test_sata_schema_bounds() -> None:
    orchestrator = TutorOrchestrator(DeterministicBackend())
    response = _run(
        orchestrator.generate_quiz(
            QuizGenerateRequest(
                topic="heart failure",
                question_type=QuestionType.SATA,
                count=5,
                case_study=ADHF_CASE,
            )
        )
    )
    for question in response.questions:
        sata: SATAQuestion = question.prompt  # type: ignore[assignment]
        assert 4 <= len(sata.options) <= 8
        assert len(sata.correct_option_ids) >= 2
        ids = {o.option_id for o in sata.options}
        assert set(sata.correct_option_ids) <= ids


def test_http_endpoints() -> None:
    with TestClient(app) as client:
        health = client.get("/api/v1/health")
        assert health.status_code == 200, health.text
        assert health.json()["schema_validated"] is True

        case = client.get("/api/v1/tutor/case-study")
        assert case.status_code == 200, case.text
        assert case.json()["case_study"]["ehr"]["vitals"]["spo2"] == 88.0

        bp = client.get("/api/v1/tutor/blueprint")
        assert bp.status_code == 200
        assert len(bp.json()["steps"]) == 6

        chat = client.post("/api/v1/tutor/chat", json=_chat_request().model_dump(mode="json"))
        assert chat.status_code == 200, chat.text
        body = chat.json()
        assert body["socratic"]["guiding_question"].endswith("?")
        assert body["guardrail"]["passed"] is True
        assert body["execution"]["backend"] in ("llm", "deterministic")

        quiz = client.post(
            "/api/v1/tutor/quiz",
            json={
                "topic": "heart failure",
                "question_type": "BOWTIE",
                "count": 2,
                "case_study": ADHF_CASE.model_dump(mode="json"),
            },
        )
        assert quiz.status_code == 200, quiz.text
        assert quiz.json()["blueprint"], "blueprint coverage missing"

        stream = client.post(
            "/api/v1/tutor/chat/stream",
            json=_chat_request().model_dump(mode="json"),
        )
        assert stream.status_code == 200
        assert "event: final" in stream.text
        json.loads(stream.text.split("event: final\ndata: ", 1)[1].split("\n\n", 1)[0])


def test_llm_failure_degrades_to_deterministic() -> None:
    """A dead/revoked API key must degrade, not 502 the student's request."""
    from tutor_engine import LLMBackend

    async def scenario() -> str:
        async with httpx.AsyncClient(timeout=httpx.Timeout(5.0, connect=3.0)) as client:
            backend = LLMBackend(client, "gemini", "gemini-3.5-flash", "revoked-key")
            orchestrator = TutorOrchestrator(backend)
            response = await orchestrator.run(_chat_request())
            assert response.guardrail.passed
            return response.execution.backend

    assert asyncio.run(scenario()) == "deterministic"


if __name__ == "__main__":
    failures = 0
    for name, fn in sorted(globals().items()):
        if name.startswith("test_") and callable(fn):
            try:
                fn()
                print(f"PASS  {name}")
            except Exception as exc:  # noqa: BLE001
                failures += 1
                print(f"FAIL  {name}: {type(exc).__name__}: {exc}")
    raise SystemExit(1 if failures else 0)
