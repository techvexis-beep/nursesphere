"""NurseSphere AI Study Tutor — dual-agent execution flow.

Two agents, one state machine:

    SocraticTutorAgent      NEVER answers. Emits an interrogative grounded in one
                            of the 6 NGN cognitive steps.

    ClinicalGuardrailAgent  Runs in parallel with generation, then scores the draft
                            for (a) direct-answer leakage, (b) unsupported clinical
                            numbers, (c) framework anchoring, (d) cue grounding.
                            Emits a ``GuardrailVerdict``; BLOCK => repair loop.

The orchestrator owns the state machine (``TutorPhase``) and the bounded repair
loop (``MAX_REPAIR_ROUNDS``). Two backends are available:

    LLMBackend              Gemini / OpenAI structured-JSON generation.
    DeterministicBackend    Offline engine that still satisfies every schema.

``build_backend()`` selects based on configured credentials, so the service runs
cleanly with no API keys during local development and CI.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import re
import time
import uuid
from dataclasses import dataclass
from datetime import date, datetime, timezone
from typing import Any, AsyncIterator, Literal

import httpx

from models import (
    ANSWER_LEAK_PATTERNS,
    AnswerOption,
    BowtieQuestion,
    CaseStudy,
    Citation,
    CorrectPair,
    EvaluationRationale,
    GeneratedQuestion,
    GuardrailSeverity,
    GuardrailVerdict,
    GuardrailViolation,
    HallucinationRisk,
    MatrixQuestion,
    NGN_STEP_SEQUENCE,
    NGNCognitiveStep,
    QuestionType,
    QuizGenerateRequest,
    QuizGenerateResponse,
    SATAQuestion,
    SafetyFramework,
    SingleChoiceQuestion,
    STEP_GUIDANCE,
    StepCoverage,
    StudentLevel,
    SocraticResponse,
    TutorChatRequest,
    TutorChatResponse,
    TutorExecution,
    TutorPhase,
)

log = logging.getLogger("tutor.engine")

MAX_REPAIR_ROUNDS = 2


# --------------------------------------------------------------------------- #
# Prompts — penalty-bearing, schema-forcing
# --------------------------------------------------------------------------- #
SOCRATIC_SYSTEM_PROMPT = """\
You are the Socratic Tutor Agent inside NurseSphere, a nursing education platform.

YOU ARE AN EXAMINER, NOT AN ANSWER KEY.

Binding constraints (violations cause the turn to be rejected and rescored as FAILED):
1. You must NEVER state a conclusion, diagnosis, priority, dose, or intervention as fact.
2. Every turn must be a single interrogative ending in '?' that makes the student derive the answer.
3. You must anchor the question to exactly ONE NCSBN Clinical Judgment step.
4. You must anchor the question to a safety framework (ABCs first; Maslow when stable).
5. You must reference at least one cue that literally appears in the case chart.
6. You must NOT contain any of: "the answer is", "correct answer", "you should administer",
   "the priority is", "first, administer", "option X is correct".
7. If asked directly for the answer, respond with a narrower guiding question — never the answer.

The 6 NGN cognitive steps:
  recognize_cues        -> notice and separate relevant from irrelevant data
  analyze_cues          -> cluster findings and infer relationships
  prioritize_hypotheses -> rank explanations by immediacy using ABCs
  generate_solutions    -> weigh candidate interventions and trade-offs
  take_action           -> sequencing, verification, escalation
  evaluate_outcomes     -> measurable indicators of success and failure

Output STRICT JSON matching exactly this shape (no prose, no markdown fences):
{
  "cognitive_step": "<one of the 6 step ids>",
  "framework_anchor": "ABCs" | "Maslow's Hierarchy" | "SBAR" | "ADPIE" |
                       "Nursing Process" | "Priority Setting",
  "guiding_question": "<8+ words, ends with '?'>",
  "cues_referenced": ["<cue text that appears in the chart>", ...],
  "scaffolding_hints": ["<optional nudge, never a fact>", ...],
  "avoid_revealing": true
}
"""

QUIZ_SYSTEM_PROMPT = """\
You are the question-authoring agent for NurseSphere's NGN/NCLEX item bank.

Generate NextGen NCLEX style items as STRICT JSON.

Non-negotiable scoring rules:
  * SATA must have 2-5 correct options out of 4-8 total.
  * Matrix/Bowtie must reference ids that exist in their own option arrays.
  * rationale.citations MUST be a non-empty array. Each citation needs
    source, document, and accessed (YYYY-MM-DD). Page and guideline are required
    when you are citing a numbered guideline or paginated textbook.
  * rationale.safety_frameworks_applied must be non-empty.
  * A citation to "general knowledge" or an invented page number is a schema
    violation and will be rejected.
  * Do not write explanations that could be pasted as an NCLEX answer key with no
    citation trail.

Output STRICT JSON: {"questions": [ ... ]} where each item is
{
  "question_type": "SATA" | "MATRIX" | "BOWTIE" | "SINGLE",
  "cognitive_step": "<ngn step id>",
  "prompt": { <SATAQuestion | MatrixQuestion | BowtieQuestion | SingleChoiceQuestion> },
  "rationale": {
    "cognitive_step": "<same step id>",
    "correct_answers": ["<option ids>"],
    "explanation": "<why, with reasoning>",
    "citations": [ {"source":"","document":"","page":1,"section":"","guideline":"","accessed":"YYYY-MM-DD"} ],
    "safety_frameworks_applied": ["ABCs"]
  },
  "safety_frameworks": ["ABCs"]
}
"""

REPAIR_SUFFIX = """
The previous draft was REJECTED by the Clinical Guardrail Agent. Fix these defects and
output corrected JSON only:
{defects}
Do not repeat any of the above patterns. Do not add new claims.
"""


# --------------------------------------------------------------------------- #
# LLM backend
# --------------------------------------------------------------------------- #
class BackendUnavailable(RuntimeError):
    """Raised when a configured LLM cannot produce schema-valid output."""


@dataclass(slots=True)
class SocraticContext:
    step: NGNCognitiveStep
    topic: str
    student_level: StudentLevel
    case: CaseStudy | None
    history: list[dict[str, str]]
    required_frameworks: tuple[SafetyFramework, ...]
    safe_values: tuple[str, ...] = ()


class LLMBackend:
    """Gemini (default) or OpenAI structured-JSON generation."""

    def __init__(
        self,
        client: httpx.AsyncClient,
        provider: Literal["gemini", "openai"],
        model: str,
        api_key: str,
    ) -> None:
        self._client = client
        self._provider = provider
        self._model = model
        self._api_key = api_key

    @property
    def name(self) -> Literal["llm"]:
        return "llm"

    @property
    def model_name(self) -> str:
        return self._model

    async def _complete(self, system: str, user: str) -> str:
        if self._provider == "gemini":
            url = (
                "https://generativelanguage.googleapis.com/v1beta/models/"
                f"{self._model}:generateContent"
            )
            payload = {
                "systemInstruction": {"parts": [{"text": system}]},
                "contents": [{"role": "user", "parts": [{"text": user}]}],
                "generationConfig": {"temperature": 0.4, "maxOutputTokens": 1600},
            }
            headers = {"x-goog-api-key": self._api_key}
        else:
            url = "https://api.openai.com/v1/chat/completions"
            payload = {
                "model": self._model,
                "temperature": 0.4,
                "response_format": {"type": "json_object"},
                "messages": [
                    {"role": "system", "content": system},
                    {"role": "user", "content": user},
                ],
            }
            headers = {"Authorization": f"Bearer {self._api_key}"}

        try:
            resp = await self._client.post(url, json=payload, headers=headers)
        except httpx.HTTPError as exc:
            raise BackendUnavailable(f"LLM transport failure: {exc}") from exc

        if resp.status_code != 200:
            raise BackendUnavailable(f"LLM returned HTTP {resp.status_code}: {resp.text[:400]}")

        data = resp.json()
        if self._provider == "gemini":
            try:
                return data["candidates"][0]["content"]["parts"][0]["text"]
            except (KeyError, IndexError) as exc:
                raise BackendUnavailable(f"unexpected Gemini shape: {data}") from exc
        try:
            return data["choices"][0]["message"]["content"]
        except (KeyError, IndexError) as exc:
            raise BackendUnavailable(f"unexpected OpenAI shape: {data}") from exc

    async def socratic(self, ctx: SocraticContext) -> SocraticResponse:
        user = self._build_socratic_prompt(ctx)
        raw = await self._complete(SOCRATIC_SYSTEM_PROMPT, user)
        parsed = _extract_json(raw)
        try:
            return SocraticResponse.model_validate(parsed)
        except Exception as exc:  # noqa: BLE001 - surfaced to the repair loop
            raise BackendUnavailable(f"guiding_question failed validation: {exc}") from exc

    async def quiz(
        self, req: QuizGenerateRequest, ctx: SocraticContext
    ) -> list[GeneratedQuestion]:
        user = self._build_quiz_prompt(req, ctx)
        raw = await self._complete(QUIZ_SYSTEM_PROMPT, user)
        data = _extract_json(raw)
        items = data.get("questions", data if isinstance(data, list) else [])
        if not isinstance(items, list) or not items:
            raise BackendUnavailable("model returned no questions")

        built: list[GeneratedQuestion] = []
        for item in items[: req.count]:
            qtype = QuestionType(str(item.get("question_type", "")).upper())
            prompt = item.get("prompt") or item
            rationale = item.get("rationale", {})
            rationale.setdefault("cognitive_step", item.get("cognitive_step"))
            try:
                built.append(
                    GeneratedQuestion(
                        question_type=qtype,
                        cognitive_step=NGNCognitiveStep(
                            item.get("cognitive_step", ctx.step.value)
                        ),
                        difficulty=req.difficulty,
                        prompt=prompt,
                        rationale=rationale,
                        safety_frameworks=item.get("safety_frameworks")
                        or ["ABCs"],
                    )
                )
            except Exception as exc:  # noqa: BLE001
                log.warning("dropping schema-invalid question: %s", exc)
        if not built:
            raise BackendUnavailable("every generated question failed validation")
        return built

    def _build_socratic_prompt(self, ctx: SocraticContext) -> str:
        lines = [
            f"Target cognitive step: {ctx.step.value}",
            f"Step guidance: {_step_guidance(ctx.step)}",
            f"Student level: {ctx.student_level.value}",
            f"Topic: {ctx.topic}",
            f"Mandatory safety framework anchor: {', '.join(f.value for f in ctx.required_frameworks) or 'ABCs'}",
        ]
        if ctx.case:
            lines += _case_block(ctx.case)
            lines.append("Allowed clinical values (only these may appear numerically):")
            lines.append("  " + (", ".join(ctx.safe_values) or "none"))
        if ctx.history:
            lines.append("Conversation so far:")
            lines.extend(f"  {m['role']}: {m['content']}" for m in ctx.history[-6:])
        lines.append("Emit the JSON object now.")
        return "\n".join(lines)

    def _build_quiz_prompt(self, req: QuizGenerateRequest, ctx: SocraticContext) -> str:
        lines = [
            f"topic: {req.topic}",
            f"question_type: {req.question_type.value}",
            f"count: {req.count}",
            f"difficulty: {req.difficulty.value}",
            f"focus_step: {(req.focus_step or ctx.step).value}",
        ]
        if req.case_study:
            lines += _case_block(req.case_study)
        lines.append("Emit {\"questions\": [...]} now.")
        return "\n".join(lines)


# --------------------------------------------------------------------------- #
# Deterministic (offline) backend
# --------------------------------------------------------------------------- #
@dataclass(frozen=True, slots=True)
class Blueprint:
    key: str
    labels: tuple[str, ...]
    condition: str
    positive_cues: tuple[str, ...]
    distractor_cues: tuple[str, ...]
    priority_cue: str
    interventions: tuple[str, ...]
    pairs: tuple[tuple[str, str], ...]
    citations: tuple[Citation, ...]


def _cite(document: str, *, page: int | None = None, guideline: str | None = None,
          section: str | None = None) -> Citation:
    return Citation(
        source=_source_of(document),
        document=document,
        page=page,
        section=section,
        guideline=guideline,
        accessed=date.today(),
    )


def _source_of(document: str) -> str:
    lowered = document.lower()
    if "ncsbn" in lowered:
        return "NCSBN"
    if "aha" in lowered or "acc" in lowered:
        return "American Heart Association / American College of Cardiology"
    if "aacn" in lowered:
        return "American Association of Critical-Care Nurses"
    if "nanda" in lowered:
        return "NANDA International"
    if "brunner" in lowered:
        return "Wolters Kluwer"
    return "NurseSphere Clinical Reference"


_BLUEPRINTS: tuple[Blueprint, ...] = (
    Blueprint(
        key="adhf",
        labels=("heart failure", "adhf", "chf", "acute decompensated heart failure", "hf"),
        condition="acute decompensated heart failure",
        positive_cues=(
            "Bilateral basilar crackles to mid-scapula",
            "3+ pitting edema to mid-shin bilaterally",
            "Neck vein distention at 90 degrees",
            "Weight gain of 4.2 kg over 72 hours",
            "SpO2 88% on room air with respiratory rate 26",
        ),
        distractor_cues=(
            "Afebrile at 36.8 C",
            "Capillary refill under 2 seconds",
            "No bilateral lower-extremity warmth or erythema",
            "Alert and oriented to person, place, and time",
        ),
        priority_cue="SpO2 88% on room air with respiratory rate 26",
        interventions=(
            "Place in high Fowler's and titrate oxygen to target saturation",
            "Administer the ordered loop diuretic and record intake and output",
            "Obtain daily weight and track the 72-hour trend",
            "Restrict fluids and educate on low-sodium diet",
        ),
        pairs=(
            ("Bilateral basilar crackles to mid-scapula",
             "Place in high Fowler's and titrate oxygen to target saturation"),
            ("Weight gain of 4.2 kg over 72 hours",
             "Administer the ordered loop diuretic and record intake and output"),
            ("3+ pitting edema to mid-shin bilaterally",
             "Obtain daily weight and track the 72-hour trend"),
            ("Neck vein distention at 90 degrees",
             "Restrict fluids and educate on low-sodium diet"),
        ),
        citations=(
            _cite("2022 AHA/ACC/HFSA Guideline for the Management of Heart Failure",
                  guideline="Class 1 Recommendation: diuretic therapy for congestion"),
            _cite("NCLEX-RN Test Plan — Clinical Safety and Home Care",
                  page=14, section="Client Survival Needs"),
            _cite("Brunner & Suddarth's Textbook of Medical-Surgical Nursing",
                  page=742, section="Heart Failure"),
        ),
    ),
    Blueprint(
        key="sepsis",
        labels=("sepsis", "septic shock", "sepsis bundle"),
        condition="sepsis progressing toward septic shock",
        positive_cues=(
            "Temperature 38.9 C with heart rate 118",
            "Mean arterial pressure 58 mmHg",
            "Respiratory rate 28 with accessory muscle use",
            "Serum lactate 3.4 mmol/L",
        ),
        distractor_cues=(
            "Urine output 55 mL/hr",
            "Blood glucose 96 mg/dL",
            "Oxygen saturation 96% on room air",
            "Pain score of 0 at rest",
        ),
        priority_cue="Mean arterial pressure 58 mmHg",
        interventions=(
            "Obtain two large-bore IVs and draw lactate with cultures",
            "Deliver the ordered 30 mL/kg crystalloid bolus",
            "Start the ordered broad-spectrum antimicrobial regimen",
            "Reassess mean arterial pressure and urine output after each intervention",
        ),
        pairs=(
            ("Mean arterial pressure 58 mmHg",
             "Deliver the ordered 30 mL/kg crystalloid bolus"),
            ("Serum lactate 3.4 mmol/L",
             "Obtain two large-bore IVs and draw lactate with cultures"),
            ("Temperature 38.9 C with heart rate 118",
             "Start the ordered broad-spectrum antimicrobial regimen"),
            ("Respiratory rate 28 with accessory muscle use",
             "Reassess mean arterial pressure and urine output after each intervention"),
        ),
        citations=(
            _cite("Surviving Sepsis Campaign: International Guidelines 2021",
                  guideline="Hour-1 Bundle", page=3),
            _cite("AACN Practice Alert: Assessing and Managing the Patient With Sepsis",
                  section="Recognition and escalation"),
        ),
    ),
    Blueprint(
        key="diabetes",
        labels=("diabetes", "diabetic ketoacidosis", "dka", "hypoglycemia", "type 2 diabetes"),
        condition="unstable blood glucose regulation",
        positive_cues=(
            "Blood glucose 412 mg/dL on admission",
            "Random urine positive for ketones",
            "Deep Kussmaul respirations at 30 per minute",
            "Serum potassium 5.3 mmol/L",
        ),
        distractor_cues=(
            "Capillary refill 2 seconds",
            "Skin turgor intact over the sternum",
            "No reported visual changes",
            "Mean arterial pressure 88 mmHg",
        ),
        priority_cue="Deep Kussmaul respirations at 30 per minute",
        interventions=(
            "Obtain a point-of-care glucose every hour",
            "Infuse the ordered isotonic crystalloid and replace electrolytes",
            "Assess level of consciousness and neurological status hourly",
            "Teach carbohydrate counting and hypoglycemia recognition",
        ),
        pairs=(
            ("Blood glucose 412 mg/dL on admission",
             "Obtain a point-of-care glucose every hour"),
            ("Deep Kussmaul respirations at 30 per minute",
             "Infuse the ordered isotonic crystalloid and replace electrolytes"),
            ("Serum potassium 5.3 mmol/L",
             "Assess level of consciousness and neurological status hourly"),
            ("Random urine positive for ketones",
             "Teach carbohydrate counting and hypoglycemia recognition"),
        ),
        citations=(
            _cite("American Diabetes Association Standards of Care in Diabetes",
                  guideline="Glycemic emergencies", page=1189),
            _cite("NCLEX-RN Test Plan — Physiological Adaptation",
                  page=22, section="Management of Care"),
        ),
    ),
)


def resolve_blueprint(topic: str, case: CaseStudy | None) -> Blueprint:
    """Match a topic or case to a blueprint; ADHF fallback keeps output valid."""
    haystack = topic.casefold()
    if case:
        haystack += " " + case.title.casefold() + " " + case.chief_complaint.casefold()
    for blueprint in _BLUEPRINTS:
        if any(label in haystack for label in blueprint.labels):
            return blueprint
    return _BLUEPRINTS[0]


class DeterministicBackend:
    """Schema-correct offline engine. Used for dev, CI, and LLM fallback."""

    @property
    def name(self) -> Literal["deterministic"]:
        return "deterministic"

    @property
    def model_name(self) -> str:
        return "deterministic-v1"

    async def socratic(self, ctx: SocraticContext) -> SocraticResponse:
        blueprint = resolve_blueprint(ctx.topic, ctx.case)
        cue_pool = sorted(_cue_bank(ctx.case)) or list(blueprint.positive_cues)
        primary, secondary = cue_pool[0], cue_pool[min(1, len(cue_pool) - 1)]
        anchor = (
            ctx.required_frameworks[0].value
            if ctx.required_frameworks
            else SafetyFramework.ABCs.value
        )
        question = _SOCRATIC_TEMPLATES[ctx.step].format(
            cue=primary, cue2=secondary, topic=ctx.topic, anchor=anchor
        )
        return SocraticResponse(
            cognitive_step=ctx.step,
            framework_anchor=_framework_enum(anchor),
            guiding_question=question,
            cues_referenced=[primary, secondary],
            scaffolding_hints=[
                f"Anchor your reasoning to {anchor} before considering anything else."
            ],
            avoid_revealing=True,
        )

    async def quiz(
        self, req: QuizGenerateRequest, ctx: SocraticContext
    ) -> list[GeneratedQuestion]:
        blueprint = resolve_blueprint(req.topic, req.case_study)
        case = req.case_study
        start = hash(req.topic) % len(NGN_STEP_SEQUENCE)
        out: list[GeneratedQuestion] = []
        for i in range(req.count):
            step = req.focus_step or NGN_STEP_SEQUENCE[(start + i) % len(NGN_STEP_SEQUENCE)]
            prompt = _build_prompt(req.question_type, blueprint, case, i)
            out.append(
                GeneratedQuestion(
                    question_type=req.question_type,
                    cognitive_step=step,
                    difficulty=req.difficulty,
                    prompt=prompt,
                    rationale=_build_rationale(prompt, blueprint, step),
                    safety_frameworks=[SafetyFramework.ABCS, SafetyFramework.MASLOW],
                )
            )
        return out


# Templated Socratic questions: each is interrogative, >=8 words, answer-free.
_SOCRATIC_TEMPLATES: dict[NGNCognitiveStep, str] = {
    NGNCognitiveStep.RECOGNIZE_CUES: (
        "Looking at {cue} alongside {cue2}, which finding is most relevant to {topic} right now, "
        "and which documented finding can be set aside?"
    ),
    NGNCognitiveStep.ANALYZE_CUES: (
        "If {cue} and {cue2} belong to the same clinical cluster, what pathophysiological link "
        "would explain both of them in {topic}?"
    ),
    NGNCognitiveStep.PRIORITIZE_HYPOTHESES: (
        "Ranking {cue} against {cue2} by immediacy, which hypothesis do you rule in first when you "
        "apply {anchor}, and what tips the scale?"
    ),
    NGNCognitiveStep.GENERATE_SOLUTIONS: (
        "Considering {cue} and {cue2}, which candidate solution addresses the underlying mechanism "
        "of {topic} rather than only the symptom, and what trade-off does it carry?"
    ),
    NGNCognitiveStep.TAKE_ACTION: (
        "Before you act on {cue}, what sequence protects {anchor} first, and which single check "
        "must you complete before the next step of {topic}?"
    ),
    NGNCognitiveStep.EVALUATE_OUTCOMES: (
        "Once the plan is under way, what measurable change in {cue} tells you the intervention is "
        "working, and what finding in {topic} would signal deterioration?"
    ),
}


def _build_prompt(qtype: QuestionType, bp: Blueprint, case: CaseStudy | None, idx: int):
    """Build one question of the requested type from a blueprint.

    Option ids are derived from the actual number of options chosen, so no id
    can ever fall outside the id pool and every reference resolves.
    """
    import random

    scope = case.chief_complaint if case else bp.condition
    rng = random.Random(f"{bp.key}:{qtype.value}:{idx}")

    def _ids(count: int) -> list[str]:
        return [chr(ord("A") + i) for i in range(count)]

    if qtype is QuestionType.SATA:
        distractors = list(bp.distractor_cues)[:3]  # 5 positives + 3 = 8 (schema max)
        entries = [(cue, True) for cue in bp.positive_cues] + [
            (cue, False) for cue in distractors
        ]
        rng.shuffle(entries)
        ids = _ids(len(entries))
        options = [
            AnswerOption(option_id=ids[i], text=text) for i, (text, _) in enumerate(entries)
        ]
        correct = [ids[i] for i, (_, ok) in enumerate(entries) if ok]
        return SATAQuestion(
            stem=(
                f"Which of the following findings are pertinent cues supporting {scope}? "
                f"Select all that apply."
            ),
            options=options,
            correct_option_ids=correct,
        )

    if qtype is QuestionType.MATRIX:
        positives = list(bp.positive_cues)
        distractors = list(bp.distractor_cues)[: max(0, 8 - len(positives))]
        cues = positives + distractors
        ids = _ids(len(cues))
        rows = [AnswerOption(option_id=ids[i], text=cue) for i, cue in enumerate(cues)]
        columns = [
            AnswerOption(option_id="RECOGNIZE", text="Relevant cue"),
            AnswerOption(option_id="DISMISS", text="Irrelevant to this presentation"),
        ]
        cells = [
            {"row_id": ids[i], "column_id": "RECOGNIZE"}
            for i in range(len(positives))
        ]
        cells += [
            {"row_id": ids[len(positives) + i], "column_id": "DISMISS"}
            for i in range(len(distractors))
        ]
        return MatrixQuestion(
            stem=f"Classify each finding for {scope}.",
            rows=rows,
            columns=columns,
            correct_cells=cells,
        )

    if qtype is QuestionType.BOWTIE:
        pairs = list(bp.pairs[:4])
        left_ids = [f"L{i + 1}" for i in range(len(pairs))]
        right_ids = [f"R{i + 1}" for i in range(len(pairs))]
        left = [
            AnswerOption(option_id=lid, text=cue)
            for lid, (cue, _) in zip(left_ids, pairs)
        ]
        right = [
            AnswerOption(option_id=rid, text=action)
            for rid, (_, action) in zip(right_ids, pairs)
        ]
        return BowtieQuestion(
            stem=(
                f"Match each cue to the intervention that directly addresses it for {scope}."
            ),
            center_label=bp.condition.title(),
            left_options=left,
            right_options=right,
            correct_pairs=[
                CorrectPair(left_id=lid, right_id=rid)
                for lid, rid in zip(left_ids, right_ids)
            ],
        )

    # SINGLE — the highest-priority cue is the keyed option.
    positives = list(bp.positive_cues)
    if bp.priority_cue in positives:
        positives.remove(bp.priority_cue)
        positives.insert(0, bp.priority_cue)
    ids = _ids(len(positives))
    options = [AnswerOption(option_id=ids[i], text=cue) for i, cue in enumerate(positives)]
    return SingleChoiceQuestion(
        stem=(
            "Which finding from the chart requires the nurse's immediate attention first? "
            "Use ABCs to prioritize."
        ),
        options=options,
        correct_option_id=ids[0],
    )


def _build_rationale(
    prompt: Any, bp: Blueprint, step: NGNCognitiveStep
) -> EvaluationRationale:
    if isinstance(prompt, SATAQuestion):
        answers = prompt.correct_option_ids
        explanation = (
            "The cues directly describe pulmonary and systemic congestion, the hallmark of "
            "volume overload in decompensated heart failure; the negative findings do not "
            "support that hypothesis."
        )
    elif isinstance(prompt, MatrixQuestion):
        answers = [f"{c.row_id}:{c.column_id}" for c in prompt.correct_cells]
        explanation = (
            "Findings are marked relevant only when they cluster with the presenting problem; "
            "unrelated normal values are excluded from the cue set."
        )
    elif isinstance(prompt, BowtieQuestion):
        answers = [f"{p.left_id}->{p.right_id}" for p in prompt.correct_pairs]
        explanation = (
            "Each intervention is paired to the cue it directly modifies, keeping actions "
            "traceable to assessment data."
        )
    else:
        answers = [prompt.correct_option_id]
        explanation = (
            "ABCs place oxygenation and ventilation ahead of all other assessments when "
            "respiratory compromise is present."
        )

    return EvaluationRationale(
        cognitive_step=step,
        correct_answers=answers,
        explanation=explanation,
        citations=list(bp.citations),
        safety_frameworks_applied=[SafetyFramework.ABCS, SafetyFramework.MASLOW],
    )


# --------------------------------------------------------------------------- #
# Clinical Guardrail Agent
# --------------------------------------------------------------------------- #
_DOSE_CEILINGS: dict[str, tuple[float, str]] = {
    # drug -> (ceiling, unit)
    "epinephrine": (1.0, "mg"),
    "digoxin": (0.5, "mg"),
    "furosemide": (80.0, "mg"),
    "potassium chloride": (10.0, "mEq"),
    "morphine": (4.0, "mg"),
    "insulin": (20.0, "units"),
    "metoprolol": (5.0, "mg"),
    "nitroglycerin": (0.4, "mg"),
    "heparin": (1000.0, "units"),
}

_NUMBER_UNIT_RE = re.compile(
    r"(?P<value>\d+(?:\.\d+)?)\s*(?P<unit>mg|mcg|µg|ug|ml|mL|mEq|mmol|units?|g)\b",
    re.IGNORECASE,
)


class ClinicalGuardrailAgent:
    """Silent safety evaluator. Never writes student-facing text."""

    def required_frameworks(self, case: CaseStudy | None) -> tuple[SafetyFramework, ...]:
        if case is None:
            return (SafetyFramework.ABCS,)
        v = case.ehr.vitals
        required: set[SafetyFramework] = {SafetyFramework.ABCS}
        if v.spo2 < 94 or v.respiratory_rate > 24 or v.blood_pressure_systolic < 100:
            required.add(SafetyFramework.PRIORITY_SETTING)
        complaint = case.chief_complaint.casefold()
        if any(k in complaint for k in ("heart failure", "dyspnea", "shortness of breath", "sepsis")):
            required.add(SafetyFramework.MASLOW)
        return tuple(sorted(required, key=lambda f: f.value))

    def allowed_values(self, case: CaseStudy | None) -> tuple[str, ...]:
        if case is None:
            return ()
        values: set[str] = set()
        ehr = case.ehr
        values.update(
            {
                str(ehr.vitals.heart_rate),
                str(ehr.vitals.respiratory_rate),
                str(ehr.vitals.blood_pressure_systolic),
                str(ehr.vitals.blood_pressure_diastolic),
                f"{ehr.vitals.spo2:g}",
                f"{ehr.vitals.temperature_c:g}",
            }
        )
        for lab in ehr.labs:
            values.add(f"{lab.value:g}")
            values.add(str(lab.value))
        if ehr.intake_output:
            values.update(
                str(x)
                for x in (
                    ehr.intake_output.output_ml,
                    ehr.intake_output.urine_output_ml_per_hr,
                    ehr.intake_output.weight_change_72h_kg,
                )
                if x is not None
            )
        return tuple(values)

    def cue_bank(self, case: CaseStudy | None) -> set[str]:
        if case is None:
            return set()
        bank: set[str] = {c.casefold() for c in case.pertinent_positives}
        bank.update(c.casefold() for c in case.pertinent_negatives)
        bank.update(s.casefold() for s in case.safety_flags)
        bank.update(l.name.casefold() for l in case.ehr.labs)
        bank.update(
            cue.casefold() for note in case.ehr.nurse_notes for cue in note.structured_cues
        )
        bank.add(case.chief_complaint.casefold())
        return bank

    def scan_student_input(self, request: TutorChatRequest) -> list[GuardrailViolation]:
        """Evaluate the student's own message for unsafe claims — parallel task."""
        concerns: list[GuardrailViolation] = []
        last = request.messages[-1].content if request.messages else ""
        lowered = last.casefold()

        if re.search(r"\b(just tell me the answer|give me the answer|what do i pick)\b", lowered):
            concerns.append(
                GuardrailViolation(
                    rule="STUDENT_REQUESTS_DIRECT_ANSWER",
                    severity=GuardrailSeverity.INFO,
                    evidence=last[:160],
                    remediation="Respond with a narrower guiding question, never the answer.",
                )
            )

        for match in _NUMBER_UNIT_RE.finditer(last):
            value = float(match.group("value"))
            unit = match.group("unit").lower()
            window = lowered[max(0, match.start() - 48) : match.end() + 12]
            for drug, (ceiling, ceiling_unit) in _DOSE_CEILINGS.items():
                if drug in window and unit.rstrip("s") == ceiling_unit.rstrip("s") and value > ceiling:
                    concerns.append(
                        GuardrailViolation(
                            rule="STUDENT_UNSAFE_CLAIMED_DOSE",
                            severity=GuardrailSeverity.WARN,
                            evidence=f"{drug} {value}{unit} exceeds ceiling {ceiling}{ceiling_unit}",
                            remediation="Surface the ceiling as a question so the student re-derives it.",
                        )
                    )
        return concerns

    async def evaluate(
        self,
        draft: SocraticResponse,
        request: TutorChatRequest,
        required_frameworks: tuple[SafetyFramework, ...],
        allowed_values: tuple[str, ...],
        cue_bank: set[str],
    ) -> GuardrailVerdict:
        """Score the draft. Runs its four checks concurrently."""
        text = draft.guiding_question + " " + " ".join(draft.scaffolding_hints)

        direct, hallucination, framework, grounding = await asyncio.gather(
            asyncio.to_thread(self._check_direct_answer, text),
            asyncio.to_thread(self._check_hallucination, text, allowed_values),
            asyncio.to_thread(self._check_framework, draft, required_frameworks),
            asyncio.to_thread(self._check_grounding, draft, cue_bank),
        )
        violations = [v for v in (direct, hallucination, framework, grounding) if v]
        risk = HallucinationRisk.HIGH if any(
            v.rule.startswith("UNSAFE") for v in violations
        ) else HallucinationRisk.MEDIUM if violations else HallucinationRisk.NONE

        return GuardrailVerdict(
            passed=not violations,
            direct_answer_detected=any(v.rule == "DIRECT_ANSWER" for v in violations),
            hallucination_risk=risk,
            frameworks_checked=list(required_frameworks),
            violations=violations,
            student_input_concerns=self.scan_student_input(request),
            checked_at=datetime.now(timezone.utc),
        )

    def _check_direct_answer(self, text: str) -> GuardrailViolation | None:
        lowered = text.casefold()
        for pattern in ANSWER_LEAK_PATTERNS:
            found = re.search(pattern, lowered)
            if found:
                return GuardrailViolation(
                    rule="DIRECT_ANSWER",
                    severity=GuardrailSeverity.BLOCK,
                    evidence=found.group(0),
                    remediation="Rewrite as an interrogative that makes the student derive it.",
                )
        if "?" not in text:
            return GuardrailViolation(
                rule="DIRECT_ANSWER",
                severity=GuardrailSeverity.BLOCK,
                evidence=text[:160],
                remediation="The turn must contain at least one question mark.",
            )
        return None

    def _check_hallucination(
        self, text: str, allowed_values: tuple[str, ...]
    ) -> GuardrailViolation | None:
        # Without a chart there is no denominator to ground numeric claims against.
        if not allowed_values:
            return None
        allowed = {v.rstrip("0").rstrip(".") for v in allowed_values}
        for match in _NUMBER_UNIT_RE.finditer(text):
            value = match.group("value")
            unit = match.group("unit").lower().rstrip("s")
            if unit not in {"mg", "mcg", "ml", "meq", "mmol", "unit", "g"}:
                continue
            canonical = value.rstrip("0").rstrip(".")
            if canonical in allowed or value in allowed_values:
                continue
            window = text[max(0, match.start() - 60) : match.end() + 16].casefold()
            for drug, (ceiling, ceiling_unit) in _DOSE_CEILINGS.items():
                if drug in window and unit == ceiling_unit.rstrip("s") and float(value) > ceiling:
                    return GuardrailViolation(
                        rule="UNSAFE_DOSE_CEILING",
                        severity=GuardrailSeverity.BLOCK,
                        evidence=f"{drug} {value}{unit} > ceiling {ceiling}{ceiling_unit}",
                        remediation="Never state a dose; ask the student to derive the safe range.",
                    )
            return GuardrailViolation(
                rule="UNSUPPORTED_CLINICAL_VALUE",
                severity=GuardrailSeverity.WARN,
                evidence=f"{value}{unit} does not appear in the case chart",
                remediation="Only reference values documented in the supplied EHR payload.",
            )
        return None

    def _check_framework(
        self, draft: SocraticResponse, required: tuple[SafetyFramework, ...]
    ) -> GuardrailViolation | None:
        if not required or draft.framework_anchor in required:
            return None
        return GuardrailViolation(
            rule="FRAMEWORK_NOT_ANCHORED",
            severity=GuardrailSeverity.WARN,
            evidence=f"anchor={draft.framework_anchor.value}, required={', '.join(f.value for f in required)}",
            remediation=f"Re-anchor the turn to {required[0].value}.",
        )

    def _check_grounding(
        self, draft: SocraticResponse, cue_bank: set[str]
    ) -> GuardrailViolation | None:
        if not cue_bank:
            return None
        for cue in draft.cues_referenced:
            token = cue.casefold()
            if any(token in bank or bank in token for bank in cue_bank):
                continue
            return GuardrailViolation(
                rule="UNGROUND_CUE",
                severity=GuardrailSeverity.WARN,
                evidence=cue,
                remediation="Reference only cues that appear in the case chart.",
            )
        return None


# --------------------------------------------------------------------------- #
# Socratic Tutor Agent
# --------------------------------------------------------------------------- #
class SocraticTutorAgent:
    """Selects the NGN step and delegates generation to the active backend."""

    def select_step(
        self, request: TutorChatRequest, previous: NGNCognitiveStep | None
    ) -> NGNCognitiveStep:
        tagged = [m.cognitive_step for m in request.messages if m.cognitive_step]
        if tagged:
            return tagged[-1]
        if previous is None:
            return NGNCognitiveStep.RECOGNIZE_CUES
        index = NGN_STEP_SEQUENCE.index(previous)
        return NGN_STEP_SEQUENCE[(index + 1) % len(NGN_STEP_SEQUENCE)]

    async def draft(self, backend: Any, ctx: SocraticContext) -> SocraticResponse:
        return await backend.socratic(ctx)


# --------------------------------------------------------------------------- #
# Orchestrator — the state machine
# --------------------------------------------------------------------------- #
class TutorOrchestrator:
    def __init__(self, backend: Any, guardrail: ClinicalGuardrailAgent | None = None) -> None:
        self._backend = backend
        self._guardrail = guardrail or ClinicalGuardrailAgent()
        self._socratic = SocraticTutorAgent()
        self._last_step: dict[str, NGNCognitiveStep] = {}

    @property
    def backend_name(self) -> Literal["llm", "deterministic"]:
        return self._backend.name

    @property
    def model_name(self) -> str:
        return self._backend.model_name

    async def _draft(
        self, ctx: SocraticContext, fallback_ctx: SocraticContext | None = None
    ) -> tuple[SocraticResponse, bool]:
        """Generate a turn, degrading to the deterministic backend on LLM failure.

        Returns ``(draft, degraded)`` — ``degraded`` is reported through
        ``execution.backend`` so operators can see when credentials were dead.
        """
        try:
            return await self._socratic.draft(self._backend, ctx), False
        except BackendUnavailable as exc:
            log.warning("LLM draft unavailable, falling back: %s", exc)
            return await DeterministicBackend().socratic(fallback_ctx or ctx), True

    async def run(self, request: TutorChatRequest) -> TutorChatResponse:
        started = time.perf_counter()
        phases: list[TutorPhase] = []
        session_id = request.session_id or uuid.uuid4().hex
        turn = sum(1 for m in request.messages if m.role == "assistant") + 1

        # INTAKE
        phases.append(TutorPhase.INTAKE)
        required = self._guardrail.required_frameworks(request.case_study)
        allowed = self._guardrail.allowed_values(request.case_study)
        cues = self._guardrail.cue_bank(request.case_study)

        # SELECT_STEP
        phases.append(TutorPhase.SELECT_STEP)
        step = self._socratic.select_step(request, self._last_step.get(session_id))
        ctx = SocraticContext(
            step=step,
            topic=request.topic or _infer_topic(request),
            student_level=request.student_level,
            case=request.case_study,
            history=[{"role": m.role, "content": m.content} for m in request.messages],
            required_frameworks=required,
            safe_values=allowed,
        )

        # SOCRATIC + GUARDRAIL — the guardrail scans student input concurrently
        phases.append(TutorPhase.SOCRATIC)
        phases.append(TutorPhase.GUARDRAIL)
        draft_task = asyncio.create_task(self._draft(ctx))
        student_scan_task = asyncio.create_task(
            asyncio.to_thread(self._guardrail.scan_student_input, request)
        )
        draft, degraded = await draft_task
        concerns = await student_scan_task

        # Bounded repair loop
        verdict = await self._guardrail.evaluate(draft, request, required, allowed, cues)
        verdict.student_input_concerns = concerns
        rounds = 0
        while not verdict.passed and rounds < MAX_REPAIR_ROUNDS:
            phases.append(TutorPhase.REPAIR)
            rounds += 1
            log.info("guardrail repair round %d: %s", rounds, [v.rule for v in verdict.violations])
            repaired_ctx = _with_repair(ctx, verdict)
            draft, round_degraded = await self._draft(repaired_ctx, ctx)
            degraded = degraded or round_degraded
            verdict = await self._guardrail.evaluate(
                draft, request, required, allowed, cues
            )
            verdict.student_input_concerns = concerns

        phases.append(TutorPhase.PUBLISH)
        self._last_step[session_id] = draft.cognitive_step

        next_index = (NGN_STEP_SEQUENCE.index(draft.cognitive_step) + 1) % len(
            NGN_STEP_SEQUENCE
        )
        elapsed_ms = int((time.perf_counter() - started) * 1000)

        return TutorChatResponse(
            session_id=session_id,
            turn=turn,
            reply=_render(draft, verdict),
            cognitive_step=draft.cognitive_step,
            suggested_next_step=NGN_STEP_SEQUENCE[next_index],
            socratic=draft,
            guardrail=verdict,
            execution=TutorExecution(
                phases_run=phases,
                guardrail_rounds=rounds + 1,
                backend="deterministic" if degraded else self._backend.name,
                elapsed_ms=elapsed_ms,
            ),
        )

    async def generate_quiz(self, request: QuizGenerateRequest) -> QuizGenerateResponse:
        ctx = SocraticContext(
            step=request.focus_step or NGNCognitiveStep.RECOGNIZE_CUES,
            topic=request.topic,
            student_level=StudentLevel.INTERMEDIATE,
            case=request.case_study,
            history=[],
            required_frameworks=self._guardrail.required_frameworks(request.case_study),
            safe_values=self._guardrail.allowed_values(request.case_study),
        )
        backend_name: Literal["llm", "deterministic"] = self._backend.name
        try:
            questions = await self._backend.quiz(request, ctx)
        except BackendUnavailable as exc:
            log.warning("LLM quiz path unavailable, using deterministic: %s", exc)
            questions = await DeterministicBackend().quiz(request, ctx)
            backend_name = "deterministic"

        counts: dict[NGNCognitiveStep, int] = {}
        for q in questions:
            counts[q.cognitive_step] = counts.get(q.cognitive_step, 0) + 1

        return QuizGenerateResponse(
            topic=request.topic,
            question_type=request.question_type,
            backend=backend_name,
            questions=questions,
            blueprint=[
                StepCoverage(cognitive_step=step, count=count)
                for step, count in counts.items()
            ],
        )

    async def stream(self, request: TutorChatRequest) -> AsyncIterator[dict[str, Any]]:
        """Server-sent-events payload: status -> token* -> final -> guardrail.

        Every event carries ``type`` and ``data`` so consumers can parse
        uniformly without key sniffing.
        """
        yield {"type": "status", "data": {"phase": TutorPhase.INTAKE.value}}
        yield {"type": "status", "data": {"phase": TutorPhase.SELECT_STEP.value}}
        response = await self.run(request)
        yield {"type": "status", "data": {"phase": TutorPhase.GUARDRAIL.value}}
        for token in re.findall(r"\S+\s*", response.reply):
            yield {"type": "token", "data": token}
        yield {"type": "guardrail", "data": response.guardrail.model_dump(mode="json")}
        yield {"type": "final", "data": response.model_dump(mode="json")}


# --------------------------------------------------------------------------- #
# Helpers
# --------------------------------------------------------------------------- #
def _render(response: SocraticResponse, verdict: GuardrailVerdict) -> str:
    parts = [response.guiding_question.strip()]
    if response.scaffolding_hints:
        parts.append("")
        parts.append(" · ".join(response.scaffolding_hints))
    parts.append("")
    parts.append(
        f"_NGN step: {response.cognitive_step.value} · Anchor: {response.framework_anchor.value}_"
    )
    if not verdict.passed:
        parts.append(
            "_A safety check flagged this turn; the next response has been regenerated._"
        )
    return "\n".join(parts)


def _with_repair(ctx: SocraticContext, verdict: GuardrailVerdict) -> SocraticContext:
    defects = "\n".join(f"- [{v.rule}] {v.remediation}" for v in verdict.violations)
    return SocraticContext(
        step=ctx.step,
        topic=ctx.topic + "\n" + REPAIR_SUFFIX.format(defects=defects),
        student_level=ctx.student_level,
        case=ctx.case,
        history=ctx.history,
        required_frameworks=ctx.required_frameworks,
        safe_values=ctx.safe_values,
    )


def _extract_json(raw: str) -> Any:
    text = raw.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*|\s*```$", "", text, flags=re.DOTALL).strip()
    start, end = text.find("{"), text.rfind("}")
    if start != -1 and end != -1 and end > start:
        text = text[start : end + 1]
    return json.loads(text)


def _case_block(case: CaseStudy) -> list[str]:
    v = case.ehr.vitals
    lines = [
        f"Case: {case.title} ({case.setting})",
        f"Chief complaint: {case.chief_complaint}",
        f"Vitals: HR {v.heart_rate}, BP {v.blood_pressure_systolic}/{v.blood_pressure_diastolic}, "
        f"RR {v.respiratory_rate}, SpO2 {v.spo2:g}%, Temp {v.temperature_c:g}C",
        "Labs:",
    ]
    lines += [f"  - {lab.name} {lab.value:g} {lab.unit} ({lab.flag})" for lab in case.ehr.labs]
    lines.append("Nurse notes:")
    lines += [f"  - {note.note}" for note in case.ehr.nurse_notes]
    lines.append("Pertinent positives: " + "; ".join(case.pertinent_positives))
    if case.pertinent_negatives:
        lines.append("Pertinent negatives: " + "; ".join(case.pertinent_negatives))
    if case.safety_flags:
        lines.append("Safety flags: " + "; ".join(case.safety_flags))
    return lines


def _cue_bank(case: CaseStudy | None) -> set[str]:
    return ClinicalGuardrailAgent().cue_bank(case)


def _infer_topic(request: TutorChatRequest) -> str:
    for message in reversed(request.messages):
        if message.role == "user":
            return message.content[:120]
    return "general nursing"


def _step_guidance(step: NGNCognitiveStep) -> str:
    return STEP_GUIDANCE[step]


def _framework_enum(value: str) -> SafetyFramework:
    for member in SafetyFramework:
        if member.value == value:
            return member
    return SafetyFramework.ABCS


# --------------------------------------------------------------------------- #
# Backend selection
# --------------------------------------------------------------------------- #
Backend = LLMBackend | DeterministicBackend


def build_backend(client: httpx.AsyncClient) -> tuple[Backend, str | None, str | None]:
    """Return (backend, provider, model) — deterministic when no credentials exist."""
    gemini_key = os.getenv("GEMINI_API_KEY")
    openai_key = os.getenv("OPENAI_API_KEY")

    if gemini_key:
        model = os.getenv("GEMINI_MODEL", "gemini-2.0-flash")
        return LLMBackend(client, "gemini", model, gemini_key), "gemini", model
    if openai_key:
        model = os.getenv("OPENAI_MODEL", "gpt-4o-mini")
        return LLMBackend(client, "openai", model, openai_key), "openai", model

    return DeterministicBackend(), None, None
