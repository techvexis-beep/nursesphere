"""NurseSphere AI Study Tutor — Pydantic v2 schemas.

Structured outputs for NGN case studies (with EHR payloads), NextGen NCLEX
question types (SATA / Matrix / Bowtie), Socratic tutor turns, and
safety-verified evaluation rationales.

Design rules enforced *structurally* rather than by prompt hope:
  * A ``SocraticResponse`` has no answer field at all and its question must be
    interrogative, >= 8 words, and free of answer-revealing phrasing.
  * An ``EvaluationRationale`` cannot exist without >= 1 citation.
  * ``GuardrailVerdict.passed`` is derived, never trusted from the caller.
"""

from __future__ import annotations

import enum
import re
import uuid
from datetime import date, datetime, timezone
from typing import Annotated, Literal

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StringConstraints,
    field_validator,
    model_validator,
)

NonEmpty = Annotated[str, StringConstraints(min_length=1, strip_whitespace=True)]


# --------------------------------------------------------------------------- #
# Enumerations
# --------------------------------------------------------------------------- #
class NGNCognitiveStep(str, enum.Enum):
    """The 6 cognitive steps of the NCSBN Clinical Judgment Measurement Model."""

    RECOGNIZE_CUES = "recognize_cues"
    ANALYZE_CUES = "analyze_cues"
    PRIORITIZE_HYPOTHESES = "prioritize_hypotheses"
    GENERATE_SOLUTIONS = "generate_solutions"
    TAKE_ACTION = "take_action"
    EVALUATE_OUTCOMES = "evaluate_outcomes"


# Canonical progression — used for step cycling and "next step" hints.
NGN_STEP_SEQUENCE: tuple[NGNCognitiveStep, ...] = (
    NGNCognitiveStep.RECOGNIZE_CUES,
    NGNCognitiveStep.ANALYZE_CUES,
    NGNCognitiveStep.PRIORITIZE_HYPOTHESES,
    NGNCognitiveStep.GENERATE_SOLUTIONS,
    NGNCognitiveStep.TAKE_ACTION,
    NGNCognitiveStep.EVALUATE_OUTCOMES,
)

STEP_GUIDANCE: dict[NGNCognitiveStep, str] = {
    NGNCognitiveStep.RECOGNIZE_CUES: (
        "Identify salient, relevant cues from the chart. Distinguish relevant from "
        "irrelevant data. Do not interpret yet — only notice."
    ),
    NGNCognitiveStep.ANALYZE_CUES: (
        "Group related cues and infer relationships. Link pathophysiology to findings. "
        "State what each cluster suggests, not what to do."
    ),
    NGNCognitiveStep.PRIORITIZE_HYPOTHESES: (
        "Rank candidate explanations by immediacy and probability using ABCs first. "
        "Ask the student which hypothesis to rule in/out first and why."
    ),
    NGNCognitiveStep.GENERATE_SOLUTIONS: (
        "Elicit candidate interventions and their trade-offs. Ask which solution targets "
        "the mechanism rather than the symptom."
    ),
    NGNCognitiveStep.TAKE_ACTION: (
        "Establish sequencing and safety checks. Ask what is done first, who is notified, "
        "and what is verified before acting."
    ),
    NGNCognitiveStep.EVALUATE_OUTCOMES: (
        "Ask for the measurable indicator that the intervention worked and the finding "
        "that would signal deterioration."
    ),
}


class QuestionType(str, enum.Enum):
    SATA = "SATA"
    MATRIX = "MATRIX"
    BOWTIE = "BOWTIE"
    SINGLE = "SINGLE"


class SafetyFramework(str, enum.Enum):
    """Frameworks the guardrail requires to be anchored in the response."""

    ABCS = "ABCs"                      # Airway, Breathing, Circulation
    MASLOW = "Maslow's Hierarchy"
    SBAR = "SBAR"
    ADPIE = "ADPIE"
    NURSING_PROCESS = "Nursing Process"
    PRIORITY_SETTING = "Priority Setting"


class Difficulty(str, enum.Enum):
    NOVICE = "novice"
    INTERMEDIATE = "intermediate"
    ADVANCED = "advanced"


class GuardrailSeverity(str, enum.Enum):
    INFO = "info"
    WARN = "warn"
    BLOCK = "block"


class HallucinationRisk(str, enum.Enum):
    NONE = "none"
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


class StudentLevel(str, enum.Enum):
    NOVICE = "novice"
    INTERMEDIATE = "intermediate"
    ADVANCED = "advanced"


class TutorPhase(str, enum.Enum):
    """Explicit phases of the dual-agent state machine."""

    INTAKE = "intake"
    SELECT_STEP = "select_step"
    SOCRATIC = "socratic"
    GUARDRAIL = "guardrail"
    REPAIR = "repair"
    PUBLISH = "publish"


# --------------------------------------------------------------------------- #
# EHR payload
# --------------------------------------------------------------------------- #
class PatientDemographics(BaseModel):
    model_config = ConfigDict(extra="forbid")

    mrn: NonEmpty
    age_years: int = Field(ge=0, le=120)
    sex: Literal["female", "male", "intersex", "other", "undisclosed"]
    weight_kg: float = Field(gt=0, le=400)
    height_cm: float | None = Field(default=None, gt=0, le=260)
    code_status: NonEmpty = "Full code"
    allergies: list[NonEmpty] = Field(default_factory=list)
    past_medical_history: list[NonEmpty] = Field(default_factory=list)


class Vitals(BaseModel):
    model_config = ConfigDict(extra="forbid")

    heart_rate: int = Field(ge=0, le=300, description="beats per minute")
    blood_pressure_systolic: int = Field(ge=40, le=300, description="mmHg")
    blood_pressure_diastolic: int = Field(ge=20, le=200, description="mmHg")
    respiratory_rate: int = Field(ge=0, le=80, description="breaths per minute")
    spo2: float = Field(ge=0, le=100, description="percent")
    temperature_c: float = Field(ge=25, le=45, description="Celsius")
    pain_score: int | None = Field(default=None, ge=0, le=10, description="0-10 scale")

    @model_validator(mode="after")
    def _systolic_exceeds_diastolic(self) -> "Vitals":
        if self.blood_pressure_systolic <= self.blood_pressure_diastolic:
            raise ValueError("systolic BP must exceed diastolic BP")
        return self

    @property
    def map_score(self) -> float:
        return (self.blood_pressure_systolic + 2 * self.blood_pressure_diastolic) / 3


LabFlag = Literal["low", "normal", "high", "critical_low", "critical_high", "abnormal"]


class LabValue(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: NonEmpty
    value: float
    unit: NonEmpty
    reference_range: NonEmpty
    flag: LabFlag = "normal"


class NurseNote(BaseModel):
    model_config = ConfigDict(extra="forbid")

    recorded_at: datetime
    author: NonEmpty
    note: NonEmpty
    structured_cues: list[NonEmpty] = Field(default_factory=list)


class MedicationAdministration(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: NonEmpty
    dose: NonEmpty
    route: NonEmpty
    time_administered: datetime
    indication: NonEmpty | None = None
    administered_by: NonEmpty | None = None


class IntakeOutput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    intake_ml: int = Field(ge=0)
    output_ml: int = Field(ge=0)
    urine_output_ml_per_hr: float | None = Field(default=None, ge=0)
    daily_weight_kg: float | None = Field(default=None, gt=0)
    weight_change_72h_kg: float | None = None


class EHRPayload(BaseModel):
    """The client-chart JSON block carried by every NGN case study."""

    model_config = ConfigDict(extra="forbid")

    vitals: Vitals
    labs: list[LabValue] = Field(min_length=1)
    nurse_notes: list[NurseNote] = Field(min_length=1)
    medications_administered: list[MedicationAdministration] = Field(default_factory=list)
    intake_output: IntakeOutput | None = None


class CaseStudy(BaseModel):
    model_config = ConfigDict(extra="forbid")

    case_id: NonEmpty
    title: NonEmpty
    setting: NonEmpty
    patient: PatientDemographics
    chief_complaint: NonEmpty
    history_of_present_illness: NonEmpty
    ehr: EHRPayload
    pertinent_positives: list[NonEmpty] = Field(min_length=1)
    pertinent_negatives: list[NonEmpty] = Field(default_factory=list)
    safety_flags: list[NonEmpty] = Field(default_factory=list)


# --------------------------------------------------------------------------- #
# Question structures
# --------------------------------------------------------------------------- #
class AnswerOption(BaseModel):
    model_config = ConfigDict(extra="forbid")

    option_id: NonEmpty = Field(description="Stable id, e.g. 'A', 'B', 'row_1'")
    text: NonEmpty
    rationale: NonEmpty | None = None


class CorrectPair(BaseModel):
    model_config = ConfigDict(extra="forbid")

    left_id: NonEmpty
    right_id: NonEmpty


class CorrectCell(BaseModel):
    model_config = ConfigDict(extra="forbid")

    row_id: NonEmpty
    column_id: NonEmpty


class SATAQuestion(BaseModel):
    """Select All That Apply — all-or-nothing scoring, >= 2 correct options."""

    model_config = ConfigDict(extra="forbid")

    question_type: Literal["SATA"] = "SATA"
    stem: NonEmpty
    options: list[AnswerOption] = Field(min_length=4, max_length=8)
    correct_option_ids: list[NonEmpty] = Field(min_length=2)

    @model_validator(mode="after")
    def _correct_ids_resolve(self) -> "SATAQuestion":
        available = {o.option_id for o in self.options}
        if len(set(self.correct_option_ids)) != len(self.correct_option_ids):
            raise ValueError("correct_option_ids must be unique")
        unknown = set(self.correct_option_ids) - available
        if unknown:
            raise ValueError(f"correct_option_ids not present in options: {sorted(unknown)}")
        return self


class MatrixQuestion(BaseModel):
    """Matrix/Grid — every row x column cell is scored independently."""

    model_config = ConfigDict(extra="forbid")

    question_type: Literal["MATRIX"] = "MATRIX"
    stem: NonEmpty
    rows: list[AnswerOption] = Field(min_length=2, max_length=8)
    columns: list[AnswerOption] = Field(min_length=2, max_length=6)
    correct_cells: list[CorrectCell] = Field(min_length=1)

    @model_validator(mode="after")
    def _cells_resolve(self) -> "MatrixQuestion":
        row_ids = {r.option_id for r in self.rows}
        col_ids = {c.option_id for c in self.columns}
        seen: set[tuple[str, str]] = set()
        for cell in self.correct_cells:
            if cell.row_id not in row_ids:
                raise ValueError(f"unknown row_id {cell.row_id!r}")
            if cell.column_id not in col_ids:
                raise ValueError(f"unknown column_id {cell.column_id!r}")
            key = (cell.row_id, cell.column_id)
            if key in seen:
                raise ValueError(f"duplicate correct cell {key}")
            seen.add(key)
        return self


class BowtieQuestion(BaseModel):
    """Bowtie — center concept flanked by cues (left) and interventions (right)."""

    model_config = ConfigDict(extra="forbid")

    question_type: Literal["BOWTIE"] = "BOWTIE"
    stem: NonEmpty
    center_label: NonEmpty
    left_options: list[AnswerOption] = Field(min_length=3, max_length=6)
    right_options: list[AnswerOption] = Field(min_length=3, max_length=6)
    correct_pairs: list[CorrectPair] = Field(min_length=1)

    @model_validator(mode="after")
    def _pairs_resolve(self) -> "BowtieQuestion":
        left_ids = {o.option_id for o in self.left_options}
        right_ids = {o.option_id for o in self.right_options}
        used_left: set[str] = set()
        for pair in self.correct_pairs:
            if pair.left_id not in left_ids:
                raise ValueError(f"unknown left_id {pair.left_id!r}")
            if pair.right_id not in right_ids:
                raise ValueError(f"unknown right_id {pair.right_id!r}")
            if pair.left_id in used_left:
                raise ValueError(f"left_id {pair.left_id!r} paired more than once")
            used_left.add(pair.left_id)
        if used_left != left_ids:
            missing = sorted(left_ids - used_left)
            raise ValueError(f"every left option must be paired; unpaired: {missing}")
        return self


class SingleChoiceQuestion(BaseModel):
    model_config = ConfigDict(extra="forbid")

    question_type: Literal["SINGLE"] = "SINGLE"
    stem: NonEmpty
    options: list[AnswerOption] = Field(min_length=3, max_length=6)
    correct_option_id: NonEmpty

    @model_validator(mode="after")
    def _correct_id_resolves(self) -> "SingleChoiceQuestion":
        available = {o.option_id for o in self.options}
        if self.correct_option_id not in available:
            raise ValueError(f"correct_option_id {self.correct_option_id!r} not in options")
        return self


NGNQuestion = Annotated[
    SATAQuestion
    | MatrixQuestion
    | BowtieQuestion
    | SingleChoiceQuestion,
    Field(discriminator="question_type"),
]


# --------------------------------------------------------------------------- #
# Citations & evaluation rationale
# --------------------------------------------------------------------------- #
class Citation(BaseModel):
    """Every rationale claim must be traceable to a locatable source."""

    model_config = ConfigDict(extra="forbid")

    source: NonEmpty = Field(description="Publisher or body, e.g. 'NCSBN'")
    document: NonEmpty = Field(description="Title of the source document")
    page: int | None = Field(default=None, ge=1)
    section: NonEmpty | None = None
    guideline: NonEmpty | None = Field(default=None, description="Named guideline, if any")
    accessed: date


class EvaluationRationale(BaseModel):
    model_config = ConfigDict(extra="forbid")

    cognitive_step: NGNCognitiveStep
    correct_answers: list[NonEmpty] = Field(min_length=1)
    explanation: NonEmpty
    citations: Annotated[list[Citation], Field(min_length=1)]
    safety_frameworks_applied: list[SafetyFramework] = Field(min_length=1)


# --------------------------------------------------------------------------- #
# Guardrail & Socratic turn models
# --------------------------------------------------------------------------- #
class GuardrailViolation(BaseModel):
    model_config = ConfigDict(extra="forbid")

    rule: NonEmpty = Field(description="Machine-readable rule id, e.g. 'DIRECT_ANSWER'")
    severity: GuardrailSeverity
    evidence: NonEmpty = Field(description="Exact offending span from the response")
    remediation: NonEmpty = Field(description="How the next generation must change")


class GuardrailVerdict(BaseModel):
    model_config = ConfigDict(extra="forbid")

    passed: bool
    direct_answer_detected: bool = False
    hallucination_risk: HallucinationRisk = HallucinationRisk.NONE
    frameworks_checked: list[SafetyFramework] = Field(default_factory=list)
    violations: list[GuardrailViolation] = Field(default_factory=list)
    student_input_concerns: list[GuardrailViolation] = Field(default_factory=list)
    checked_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

    @model_validator(mode="after")
    def _derive_passed(self) -> "GuardrailVerdict":
        # `passed` is computed so callers cannot assert a clean bill of health.
        self.passed = not self.violations and not self.direct_answer_detected
        if self.direct_answer_detected and not any(
            v.rule == "DIRECT_ANSWER" for v in self.violations
        ):
            self.violations.append(
                GuardrailViolation(
                    rule="DIRECT_ANSWER",
                    severity=GuardrailSeverity.BLOCK,
                    evidence="Response asserted a resolved clinical conclusion.",
                    remediation="Rewrite as an interrogative that makes the student derive the conclusion.",
                )
            )
        if self.violations and self.hallucination_risk == HallucinationRisk.NONE:
            self.hallucination_risk = HallucinationRisk.MEDIUM
        return self


# Phrases that, if present in a tutor turn, mean the agent answered the question.
ANSWER_LEAK_PATTERNS: tuple[str, ...] = (
    r"\bthe answer is\b",
    r"\bthe correct answer\b",
    r"\banswer:\s*\w",
    r"\byou should (administer|give|provide|start|select|choose|perform|apply)\b",
    r"\byou must (administer|give|provide|start|select|choose|perform)\b",
    r"\bthe (priority|first action|best intervention) is\b",
    r"\bthe nurse (should|must) (administer|give|provide|start|select|perform)\b",
    r"\bfirst, (administer|give|provide|start|perform|call)\b",
    r"\boption [a-e] is correct\b",
)


class SocraticResponse(BaseModel):
    """A tutor turn that structurally cannot contain an answer.

    Deliberately has **no** ``answer``, ``rationale`` or ``solution`` field.
    """

    model_config = ConfigDict(extra="forbid")

    cognitive_step: NGNCognitiveStep
    framework_anchor: SafetyFramework
    guiding_question: NonEmpty
    cues_referenced: list[NonEmpty] = Field(min_length=1)
    scaffolding_hints: list[NonEmpty] = Field(default_factory=list)
    avoid_revealing: bool = True

    @field_validator("guiding_question")
    @classmethod
    def _must_be_socratic(cls, value: str) -> str:
        if not value.rstrip().endswith("?"):
            raise ValueError(
                "guiding_question must be interrogative and end with '?'; "
                "declarative statements are rejected as direct answers"
            )
        if len(value.split()) < 8:
            raise ValueError(
                "guiding_question must be at least 8 words so it carries clinical context"
            )
        lowered = value.lower()
        for pattern in ANSWER_LEAK_PATTERNS:
            if re.search(pattern, lowered):
                raise ValueError(
                    f"guiding_question leaks an answer (matched {pattern!r}); "
                    "rephrase so the student derives the conclusion"
                )
        return value

    @field_validator("cues_referenced")
    @classmethod
    def _dedupe_cues(cls, values: list[str]) -> list[str]:
        seen: set[str] = set()
        unique: list[str] = []
        for cue in values:
            key = cue.casefold()
            if key not in seen:
                seen.add(key)
                unique.append(cue)
        return unique


# --------------------------------------------------------------------------- #
# API contracts
# --------------------------------------------------------------------------- #
class ChatMessage(BaseModel):
    model_config = ConfigDict(extra="forbid")

    role: Literal["user", "assistant", "system"]
    content: NonEmpty
    cognitive_step: NGNCognitiveStep | None = None


class TutorChatRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    messages: list[ChatMessage] = Field(min_length=1, max_length=40)
    session_id: str | None = None
    topic: NonEmpty | None = None
    student_level: StudentLevel = StudentLevel.INTERMEDIATE
    case_study: CaseStudy | None = None


class TutorExecution(BaseModel):
    """Observability record proving both agents and every phase executed."""

    model_config = ConfigDict(extra="forbid")

    phases_run: list[TutorPhase]
    guardrail_rounds: int
    backend: Literal["llm", "deterministic"]
    elapsed_ms: int


class TutorChatResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    session_id: str
    turn: int
    reply: str
    cognitive_step: NGNCognitiveStep
    suggested_next_step: NGNCognitiveStep
    socratic: SocraticResponse
    guardrail: GuardrailVerdict
    execution: TutorExecution


class QuizGenerateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    topic: NonEmpty
    question_type: QuestionType
    count: int = Field(default=5, ge=1, le=25)
    difficulty: Difficulty = Difficulty.INTERMEDIATE
    focus_step: NGNCognitiveStep | None = None
    case_study: CaseStudy | None = None


class GeneratedQuestion(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(default_factory=lambda: uuid.uuid4().hex)
    question_type: QuestionType
    cognitive_step: NGNCognitiveStep
    difficulty: Difficulty
    prompt: NGNQuestion
    rationale: EvaluationRationale
    safety_frameworks: list[SafetyFramework] = Field(min_length=1)

    @model_validator(mode="after")
    def _type_agreement(self) -> "GeneratedQuestion":
        if self.prompt.question_type != self.question_type.value:
            raise ValueError(
                "prompt discriminator does not match declared question_type: "
                f"{self.prompt.question_type} != {self.question_type.value}"
            )
        return self


class StepCoverage(BaseModel):
    model_config = ConfigDict(extra="forbid")

    cognitive_step: NGNCognitiveStep
    count: int = Field(ge=0)


class QuizGenerateResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    topic: str
    question_type: QuestionType
    backend: Literal["llm", "deterministic"] = "deterministic"
    questions: list[GeneratedQuestion]
    blueprint: list[StepCoverage]
    generated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class SampleCaseResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    case_study: CaseStudy
    schema_version: str


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    backend: Literal["llm", "deterministic"]
    model: str | None
    schema_validated: bool
