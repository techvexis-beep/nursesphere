# NurseSphere AI Study Tutor (FastAPI)

Dual-agent Socratic tutor for NGN / NCLEX-RN prep. The service is built around one
constraint: **the tutor never answers**. That constraint is enforced by the schema, not
by prompt hope.

## Agents

| Agent | Role |
| --- | --- |
| `SocraticTutorAgent` | Emits exactly one interrogative grounded in one of the 6 NCSBN Clinical Judgment steps and one safety framework. |
| `ClinicalGuardrailAgent` | Runs **in parallel** with drafting and again on the draft: direct-answer leakage, unsupported clinical values, dose ceilings, framework anchoring, cue grounding, plus the student's own message (over-dosing claims, "just tell me the answer"). |

`TutorOrchestrator` owns the `TutorPhase` state machine (`intake → select_step →
socratic → guardrail → [repair]* → publish`) and a bounded repair loop
(`MAX_REPAIR_ROUNDS = 2`).

## Files

- `models.py` — Pydantic v2 schemas. `SocraticResponse` has **no answer field at all**;
  its `guiding_question` must end in `?`, be ≥ 8 words, and match no answer-leak pattern.
  `GuardrailVerdict.passed` is derived from `violations`, never trusted from the caller.
  `EvaluationRationale` requires ≥ 1 `Citation` and ≥ 1 safety framework.
- `tutor_engine.py` — both agents, the two backends, the orchestrator, the repair loop.
- `main.py` — FastAPI app, CORS, SSE streaming, lifecycle-managed `httpx` client.
- `case_data.py` — mock **Acute Decompensated Heart Failure** case with a full EHR payload
  (vitals, labs, nurse notes, meds, intake/output), pertinent positives/negatives, safety flags.
- `test_smoke.py` — 9 tests: schema rejections, all four NGN question types, step cycling,
  live HTTP endpoints, SSE parsing, and dead-LLM degradation.

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/v1/tutor/chat` | One Socratic turn + guardrail verdict + execution trace |
| `POST` | `/api/v1/tutor/chat/stream` | SSE: `status` → `token`* → `guardrail` → `final` |
| `POST` | `/api/v1/tutor/quiz` | SATA / Matrix / Bowtie / Single items with cited rationales |
| `GET` | `/api/v1/tutor/case-study` | Mock ADHF case |
| `GET` | `/api/v1/tutor/blueprint` | The 6 cognitive steps with guidance |
| `GET` | `/api/v1/health` | Backend identity + schema flag |

## Run

```bash
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
python test_smoke.py        # 9/9 should PASS
```

## Backends

`build_backend()` selects at startup:

1. `GEMINI_API_KEY` set → `LLMBackend` (Gemini, `GEMINI_MODEL` default `gemini-2.0-flash`)
2. `OPENAI_API_KEY` set → `LLMBackend` (OpenAI, `OPENAI_MODEL` default `gpt-4o-mini`)
3. neither → `DeterministicBackend`, a schema-correct offline engine so dev, CI and
   tests never need credentials

If a configured key is dead (401/403) or the model returns schema-invalid JSON, the draft
**degrades to the deterministic backend** instead of failing the student's request, and
`execution.backend` / `quiz.backend` report `"deterministic"` so the degradation is visible.

> Note: the `GEMINI_API_KEY` committed in `apps/web/src/app/api/ai/chat/route.ts` is
> reported by Google as **leaked and revoked** (`API_KEY_INVALID`). Set your own key in
> `.env` for both this service and the Next.js route.

## Environment

| Variable | Default | Effect |
| --- | --- | --- |
| `GEMINI_API_KEY` / `OPENAI_API_KEY` | unset | Enables the LLM backend |
| `GEMINI_MODEL` | `gemini-2.0-flash` | Gemini model id |
| `OPENAI_MODEL` | `gpt-4o-mini` | OpenAI model id |
| `CORS_ORIGINS` | — | Extra comma-separated allowed origins |
| `LOG_LEVEL` | `INFO` | Python log level |
| `PORT` | `8000` | Port when run as `python main.py` |
