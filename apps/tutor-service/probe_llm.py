"""Manual probe of the LLM backend (requires GEMINI_API_KEY). Run: python probe_llm.py"""

from __future__ import annotations

import asyncio
import os

import httpx

from case_data import ADHF_CASE
from models import QuestionType, QuizGenerateRequest, TutorChatRequest
from tutor_engine import SocraticContext, build_backend
from models import NGNCognitiveStep, SafetyFramework, StudentLevel


async def main() -> None:
    async with httpx.AsyncClient(timeout=60.0) as client:
        backend, provider, model = build_backend(client)
        print(f"backend={backend.name} provider={provider} model={model}")
        if backend.name != "llm":
            raise SystemExit("no LLM credentials configured")

        ctx = SocraticContext(
            step=NGNCognitiveStep.RECOGNIZE_CUES,
            topic="heart failure",
            student_level=StudentLevel.INTERMEDIATE,
            case=ADHF_CASE,
            history=[{"role": "user", "content": "I'm lost in this chart."}],
            required_frameworks=(SafetyFramework.ABCS, SafetyFramework.PRIORITY_SETTING),
            safe_values=("88", "26", "92", "58", "112"),
        )
        turn = await backend.socratic(ctx)
        print("SOCRATIC OK:", turn.model_dump())

        quiz = await backend.quiz(
            QuizGenerateRequest(
                topic="heart failure",
                question_type=QuestionType.SATA,
                count=2,
                case_study=ADHF_CASE,
            ),
            ctx,
        )
        for i, question in enumerate(quiz):
            print(f"Q{i} step={question.cognitive_step.value} cites={len(question.rationale.citations)}")
            print("   ", question.prompt.model_dump())


if __name__ == "__main__":
    asyncio.run(main())
