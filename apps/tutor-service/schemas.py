"""Pydantic v2 schemas for the NurseSphere Exam Engine.

Defines robust models for Exam Sessions, Question Units (supporting all NGN
formats: SATA, Matrix, Bowtie/Cloze), EHR Payloads, and Scoring Results.
All models include type hints, validation, and comprehensive docstrings.
"""

from __future__ import annotations

from typing import Literal, Optional, List, Dict, Any, Union
from enum import Enum
from pydantic import BaseModel, Field, validator, root_validator
from datetime import datetime


# ---------------------------------------------------------------------------
# NGN Question Type Enumeration
# ---------------------------------------------------------------------------

class NGNQuestionType(str, Enum):
    """Supported Next-Generation NCLEX question types."""
    SATA = "sata"                     # Select All That Apply
    MATRIX = "matrix"                 # Rows/columns grid (symptoms/findings)
    BOWTIE = "bowtie"                 # Cloze/text with inline dropdowns
    STANDARD = "standard"             # Single-best-answer MC


# ---------------------------------------------------------------------------
# Answer Format Enumerations
# ---------------------------------------------------------------------------

class SATAAnswerFormat(str, Enum):
    CHECKBOX = "checkbox"   # Multiple independent check boxes
    DROPDOWN = "dropdown"   # Multiple selections from dropdown


class MatrixCellFormat(str, Enum):
    CHECKBOX = "checkbox"   # Check box per cell
    RADIO = "radio"         # Radio button per cell (single select per row)


# ---------------------------------------------------------------------------
# Question Unit – the core data model for a single NGN question
# ---------------------------------------------------------------------------


class SATAOptions(BaseModel):
    """Options for a Select-All-That-Apply question."""
    text: str = Field(..., description="Option display text")
    is_correct: bool = Field(
        False, description="Whether this option is a correct selection"
    )

    @validator("is_correct", pre=True)
    def ensure_bool(cls, v):
        return bool(v)


class SATAQuestion(BaseModel):
    """A Select-All-That-Apply question unit.

    Uses plus-minus scoring: correct +1, incorrect -1 (min 0).
    """

    id: str = Field(..., description="Unique question identifier")
    question: str = Field(..., description="The question stem")
    type: NGNQuestionType = Field(
        NGNQuestionType.SATA, description="NGN question type"
    )
    options: List[SATAOptions] = Field(
        ..., min_items=2, max_items=10,
        description="Answer options (2-10 for SATA)"
    )
    answer_format: SATAAnswerFormat = Field(
        SATAAnswerFormat.CHECKBOX,
        description="UI rendering format for options"
    )
    rationales: List[str] = Field(
        default_factory=list,
        description="Itemized clinical rationales"
    )
    framework_mapping: List[str] = Field(
        default_factory=list,
        description="Nursing framework codes (ABCs, Maslow, NCJMA)"
    )
    difficulty: Literal["easy", "medium", "hard"] = Field(
        "medium", description="Question difficulty level"
    )
    time_estimate_seconds: int = Field(
        90, ge=30, le=120,
        description="Estimated time to answer"
    )

    @validator("options")
    def options_must_have_text(cls, v):
        if not v:
            raise ValueError("SATA question must have at least 2 options")
        for opt in v:
            if not opt.text.strip():
                raise ValueError("Option text cannot be empty")
        return v


class MatrixRow(BaseModel):
    """A single row in a Matrix/Grid question (e.g., symptoms × findings)."""

    label: str = Field(..., description="Row label (e.g., symptom name)")
    cells: List[MatrixCellOptions] = Field(
        default_factory=list,
        description="Cell options for each finding column"
    )

    @validator("cells")
    def cells_must_have_label(cls, v):
        if not v:
            raise ValueError("Matrix row must have at least 1 cell")
        for cell in v:
            if not cell.label.strip():
                raise ValueError("Cell label cannot be empty")
        return v


class MatrixCellOptions(BaseModel):
    """Options for a single cell in a Matrix question."""

    label: str = Field(..., description="Finding/label for this cell")
    is_correct: bool = Field(
        False, description="Whether selecting this cell is clinically indicated"
    )
    rationale: Optional[str] = Field(
        None, description="Clinical rationale if this cell is selected"
    )

    @validator("is_correct", pre=True)
    def ensure_bool(cls, v):
        return bool(v)


class MatrixQuestion(BaseModel):
    """A Matrix/Grid question unit.

    Maps rows (e.g., patient symptoms) to columns (e.g., clinical findings).
    Partial credit possible via cell-level correctness.
    """

    id: str = Field(..., description="Unique question identifier")
    question: str = Field(
        ..., description="The question stem describing the grid"
    )
    type: NGNQuestionType = Field(
        NGNQuestionType.MATRIX, description="NGN question type"
    )
    rows: List[MatrixRow] = Field(
        ..., min_items=1, max_items=10,
        description="Matrix rows (symptoms/findings)"
    )
    column_headers: List[str] = Field(
        ..., description="Column labels (findings/assessments)"
    )
    answer_format: Literal["checkbox", "radio"] = Field(
        "checkbox",
        description="Per-cell selection format"
    )
    rationales: List[str] = Field(
        default_factory=list,
        description="Itemized clinical rationales"
    )
    framework_mapping: List[str] = Field(
        default_factory=list,
        description="Nursing framework codes"
    )
    difficulty: Literal["easy", "medium", "hard"] = Field(
        "medium", description="Question difficulty level"
    )
    time_estimate_seconds: int = Field(
        90, ge=30, le=120,
        description="Estimated time to answer"
    )

    @validator("rows")
    def rows_must_have_cells(cls, v):
        if not v:
            raise ValueError("Matrix question must have at least 1 row")
        for row in v:
            if not row.cells:
                raise ValueError(
                    f"Matrix row '{row.label}' must have at least 1 cell"
                )
        return v

    @validator("column_headers")
    def columns_must_match_cells(cls, v, values):
        # Ensure column count is consistent across rows
        if values and "rows" in values:
            row_cell_counts = [len(row.cells) for row in values["rows"]]
            if len(set(row_cell_counts)) > 1:
                raise ValueError(
                    "All matrix rows must have the same number of cells"
                )
        return v


class BowtieOption(BaseModel):
    """A single inline drop-down option in a Bowtie/Cloze question."""

    value: str = Field(..., description="The option value")
    label: str = Field(..., description="Display label for the dropdown")
    is_correct: bool = Field(
        False, description="Whether this is the correct choice"
    )

    @validator("is_correct", pre=True)
    def ensure_bool(cls, v):
        return bool(v)


class BowtieClozeSegment(BaseModel):
    """A segment of cloze text with an inline dropdown."""

    text_before: str = Field(
        ..., description="Text preceding the dropdown"
    )
    option: BowtieOption = Field(..., description="The selectable option")
    text_after: str = Field(
        ..., description="Text following the dropdown"
    )

    # Computed field: the full displayed sentence
    @property
    def full_sentence(self) -> str:
        return f"{self.text_before} {self.option.label} {self.text_after}".strip()


class BowtieQuestion(BaseModel):
    """A Bowtie/Cloze question unit with inline dropdown selections.

    Features a sentence with a replaceable segment rendered as a dropdown.
    """

    id: str = Field(..., description="Unique question identifier")
    question: str = Field(
        ..., description="The cloze stem with {option} placeholder markers"
    )
    type: NGNQuestionType = Field(
        NGNQuestionType.BOWTIE, description="NGN question type"
    )
    segments: List[BowtieClozeSegment] = Field(
        ..., min_items=1, max_items=5,
        description="Cloze segments with inline dropdowns"
    )
    correct_answer_index: int = Field(
        ..., ge=0, description(
            "Index of the correct segment (0-based)"
        ),
        alias="correctAnswerIndex"
    )
    rationales: List[str] = Field(
        default_factory=list,
        description="Clinical rationales grounded in nursing frameworks"
    )
    framework_mapping: List[str] = Field(
        default_factory=list,
        description="ABCs, Maslow, NCJMA, etc."
    )
    difficulty: Literal["easy", "medium", "hard"] = Field(
        "medium", description="Question difficulty level"
    )
    time_estimate_seconds: int = Field(
        90, ge=30, le=120,
        description="Estimated time to answer"
    )

    @validator("segments")
    def segments_must_have_options(cls, v):
        if not v:
            raise ValueError("Bowtie question must have at least 1 segment")
        for seg in v:
            if not seg.option.value.strip():
                raise ValueError("Bowtie option value cannot be empty")
        return v


# ---------------------------------------------------------------------------
# EHR Payload Model
# ---------------------------------------------------------------------------


class VitalSignsPayload(BaseModel):
    """EHR vital signs segment."""

    temperature: Optional[float] = Field(
        None, ge=35.0, le=42.0, description="Temperature in °C"
    )
    heart_rate: Optional[int] = Field(
        None, ge=20, le=250, description="Beats per minute"
    )
    blood_pressure: Optional[str] = Field(
        None, description="Systolic/Diastolic (e.g., '120/80')"
    )
    oxygen_saturation: Optional[float] = Field(
        None, ge=70.0, le=100.0, description="SpO2 %"
    )
    respiratory_rate: Optional[int] = Field(
        None, ge=6, le=40, description="Breaths per minute"
    )
    pain_scale: Optional[int] = Field(
        None, ge=0, le=10, description="0-10 pain rating"
    )

    @validator("temperature")
    def temp_must_be_realistic(cls, v):
        if v is not None and (v < 35.0 or v > 41.0):
            raise ValueError("Temperature must be between 35.0 and 41.0°C")
        return v


class NursesNotesPayload(BaseModel):
    """EHR nurses' notes segment."""

    notes: str = Field(
        ..., min_length=1, description="Free-text nursing notes"
    )
    authored_by: str = Field(
        ..., description="Nurse ID or name who authored the notes"
    )
    timestamp: datetime = Field(
        default_factory=datetime.now,
        description="When the notes were authored"
    )


class LabsPayload(BaseModel):
    """EHR laboratory results segment."""

    hb: Optional[float] = Field(
        None, ge=1.0, le=20.0, description="Hemoglobin g/dL"
    )
    wbc: Optional[float] = Field(
        None, ge.0, le=50.0, description="White blood cell count"
    )
    plt: Optional[float] = Field(
        None, ge=10_000, le=1_000_000, description="Platelet count"
    )
    creatinine: Optional[float] = Field(
        None, ge=0.1, le=20.0, description="Serum creatinine mg/dL"
    )
    bun: Optional[float] = Field(
        None, ge=1.0, le=200.0, description="Blood urea nitrogen mg/dL"
    )
    icu_lab_flag: Optional[bool] = Field(
        False, description="Whether labs are ICU-level"
    )


class OrdersPayload(BaseModel):
    """EHR orders segment."""

    orders: List[str] = Field(
        default_factory=list,
        description="Active provider orders"
    )
    nurse_notes_pending: bool = Field(
        False, description="Whether nurse notes are pending review"
    )
    pending_reason: Optional[str] = Field(
        None, description="Reason orders are pending"
    )


class EHRPayload(BaseModel):
    """Complete Electronic Health Record payload for the split-screen exam view."""

    vital_signs: VitalSignsPayload = Field(
        default_factory=VitalSignsPayload,
        description="Current patient vitals"
    )
    nurses_notes: NursesNotesPayload = Field(
        default_factory=NursesNotesPayload,
        description="Nursing notes section"
    )
    labs: LabsPayload = Field(
        default_factory=LabsPayload,
        description="Laboratory results"
    )
    orders: OrdersPayload = Field(
        default_factory=OrdersPayload,
        description="Active provider orders"
    )

    # Dynamic/snapshot fields that change per question
    patient_id: str = Field(..., description="Unique patient identifier")
    mrn: str = Field(..., description="Medical Record Number")
    diagnosis_code: str = Field(
        ..., description="ICD-10 or equivalent diagnosis code"
    )
    care_plan_snapshot: Optional[str] = Field(
        None, description="Snapshot of care plan at this point"
    )


# ---------------------------------------------------------------------------
# Exam Session Model
# ---------------------------------------------------------------------------


class ExamSessionStatus(str, Enum):
    """States an exam session can be in."""
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    TIMED_OUT = "timed_out"
    FLAGGED = "flagged"


class ExamSession(BaseModel):
    """An active exam session for a single user."""

    id: str = Field(..., description="Unique exam session identifier")
    user_id: str = Field(..., description="User/ nurse identifier")
    patient_id: str = Field(
        ..., description="Associated patient case ID"
    )
    title: str = Field(
        ..., description="Exam title (e.g., 'Post-Op Internal Bleeding')"
    )
    description: str = Field(
        ..., description="Case description"
    )
    question_type: NGNQuestionType = Field(
        NGNQuestionType.SATA,
        description="Default question type for this exam"
    )
    total_questions: int = Field(
        ..., ge=1, le=50,
        description "Total number of questions in the exam"
    )
    passing_score: float = Field(
        80.0, ge=50.0, le=100.0,
        description="Minimum score percent to pass"
    )
    time_limit_minutes: int = Field(
        60, ge=10, le=180,
        description="Maximum exam duration in minutes"
    )
    status: ExamSessionStatus = Field(
        ExamSessionStatus.IN_PROGRESS,
        description="Current session state"
    )
    started_at: datetime = Field(
        default_factory=datetime.now,
        description="When the exam session began"
    )
    completed_at: Optional[datetime] = Field(
        None, description="When the exam was submitted"
    )
    time_spent_total_seconds: int = Field(
        0, ge=0,
        description="Cumulative time across all questions"
    )
    current_question_index: int = Field(
        0, ge=0,
        description="Zero-based index of the question being answered"
    )
    answers_snapshot: Dict[str, Any] = Field(
        default_factory=dict,
        description="Snapshot of all student answers per question"
    )
    metrics: Dict[str, Any] = Field(
        default_factory=dict,
        description="Interaction metrics (time per question, hint usage, etc.)"
    )
    framework_stats: Dict[str, int] = Field(
        default_factory=dict,
        description="Count of framework rationale selections per question"
    )


# ---------------------------------------------------------------------------
# Scoring Results Model
# ---------------------------------------------------------------------------


class ScoringResult(BaseModel):
    """Per-question scoring result with plus-minus logic."""

    question_id: str = Field(..., description="Question identifier")
    question_type: NGNQuestionType
    student_selections: List[str] = Field(
        ..., description="Option texts or cell labels selected by student"
    )
    points_earned: float = Field(
        ..., ge=-100, le=100,
        description="Points earned (plus-minus: +1 correct, -1 incorrect, min 0)"
    )
    is_correct: bool = Field(
        ..., description="Whether the selection met the passing criteria"
    )
    rationale_breakdown: Optional[List[str]] = Field(
        None, description="Mapped clinical rationales"
    )
    framework_mapping: Optional[List[str]] = Field(
        None, description="Nursing framework codes applied"
    )


class ExamScoring(BaseModel):
    """Overall exam scoring results."""

    session_id: str = Field(..., description="Exam session ID")
    total_points_possible: float = Field(
        ..., ge=0, description="Maximum points available"
    )
    total_points_earned: float = Field(
        ..., ge=0, description="Points student actually earned"
    )
    percentage_score: float = Field(
        ..., ge=0, le=100,
        description="Percentage score (0-100)"
    )
    passed: bool = Field(
        ..., description="Whether the student passed the exam"
    )
    per_question: List[ScoringResult] = Field(
        ..., description="Per-question scoring detail"
    )
    wrong_categories: List[str] = Field(
        default_factory=list,
        description "Categories of questions answered incorrectly"
    )
    time_spent_percentage: float = Field(
        ..., ge=0, le=100,
        description="Percentage of time limit used"
    )
    completed_at: datetime = Field(
        default_factory=datetime.now,
        description="When the exam was graded"
    )


# ---------------------------------------------------------------------------
# Root Export Schema
# ---------------------------------------------------------------------------


class ExamUnit(BaseModel):
    """Union-like model representing any NGN question type.

    Acts as a discriminated union so the frontend can render the correct
    interactive component based on `question_type`.
    """

    id: str
    question: str
    question_type: NGNQuestionType

    model_config = {"protected_namespaces": {}}

    # Discriminated union discriminator
    type_config = {
        "SATA": "sata_options",
        "MATRIX": "matrix_question",
        "BOWTIE": "bowtie_question",
        "STANDARD": "standard_options",
    }

    # Inline discriminator field
    discriminator: str = Field(
        NGNQuestionType.SATA,
        description="Which NGN question type this unit represents"
    )

    # SATA-specific
    sata_options: Optional[SATAQuestion] = Field(
        None, description="SATA options (included when type=SATA)"
    )
    # Matrix-specific
    matrix_question: Optional[MatrixQuestion] = Field(
        None, description="Matrix question (included when type=MATRIX)"
    )
    # Bowtie-specific
    bowtie_question: Optional[BowtieQuestion] = Field(
        None, description="Bowtie cloze question (included when type=BOWTIE)"
    )
    # Standard MC options (placeholder for future)
    standard_options: Optional[Any] = Field(
        None, description="Standard MC options"
    )

    @root_validator
    def validate_discriminator_consistency(cls, values):
        """Ensure the discriminator matches the actual present field."""
        q_type: NGNQuestionType = values.get("question_type")
        discriminator: str = values.get("discriminator", str(q_type))

        sata_opt = values.get("sata_options")
        matrix_q = values.get("matrix_question")
        bowtie_q = values.get("bowtie_question")

        # Validate that the discriminator matches which field is present
        if q_type == NGNQuestionType.SATA:
            if not sata_opt:
                raise ValueError(
                    "SATA question type requires sata_options to be present"
                )
        elif q_type == NGNQuestionType.MATRIX:
            if not matrix_q:
                raise ValueError(
                    "Matrix question type requires matrix_question to be present"
                )
        elif q_type == NGNQuestionType.BOWTIE:
            if not bowtie_q:
                raise ValueError(
                    "Bowtie question type requires bowtie_question to be present"
                )

        # Ensure discriminator matches
        if discriminator != str(q_type):
            raise ValueError(
                f"Discriminator '{discriminator}' does not match question_type '{q_type}'"
            )

        return values


def build_exam_unit_from_question(q: Any) -> ExamUnit:
    """Construct an ExamUnit from any NGN question type.

    This is the factory function the backend uses to normalize question data
    for frontend rendering.
    """
    qtype = q.get("question_type", NGNQuestionType.SATA)

    if qtype == NGNQuestionType.SATA:
        options = [SATAOptions(text=opt["text"], is_correct=opt.get("is_correct", False)) for opt in q.get("options", [])]
        return ExamUnit(
            id=q["id"],
            question=q["question"],
            question_type=NGNQuestionType.SATA,
            discriminator=NGNQuestionType.SATA.value,
            sata_options=SATAQuestion(
                id=q["id"],
                question=q["question"],
                type=NGNQuestionType.SATA,
                options=options,
                answer_format=SATAAnswerFormat.CHECKBOX,
                rationales=q.get("rationales", []),
                framework_mapping=q.get("framework_mapping", []),
                difficulty=q.get("difficulty", "medium"),
                time_estimate_seconds=q.get("time_estimate_seconds", 90),
            ),
        )
    elif qtype == NGNQuestionType.MATRIX:
        # Build matrix rows
        rows_data = q.get("matrix_data", q.get("rows", []))
        rows = []
        for row_data in (rows_data if isinstance(rows_data, list) else [rows_data]):
            cells = [
                MatrixCellOptions(
                    label=cell.get("label", ""),
                    is_correct=cell.get("is_correct", False),
                    rationale=cell.get("rationale"),
                )
                for cell in row_data.get("cells", [])
            ]
            rows.append(
                MatrixRow(
                    label=row_data.get("label", ""),
                    cells=cells,
                )
            ]

        # Column headers
        column_headers = q.get("column_headers", [])
        if not column_headers and rows:
            # Derive from first row cell labels
            column_headers = [cell.label for cell in rows[0].cells]

        return ExamUnit(
            id=q["id"],
            question=q["question"],
            question_type=NGNQuestionType.MATRIX,
            discriminator=NGNQuestionType.MATRIX.value,
            matrix_question=MatrixQuestion(
                id=q["id"],
                question=q["question"],
                type=NGNQuestionType.MATRIX,
                rows=rows,
                column_headers=column_headers,
                answer_format=(
                    MatrixCellFormat.CHECKBOX
                    if q.get("answer_format", "checkbox") == "checkbox"
                    else MatrixCellFormat.RADIO
                ),
                rationales=q.get("rationales", []),
                framework_mapping=q.get("framework_mapping", []),
                difficulty=q.get("difficulty", "medium"),
                time_estimate_seconds=q.get("time_estimate_seconds", 90),
            ),
        )
    elif qtype == NGNQuestionType.BOWTIE:
        segments_data = q.get("bowtie_segments", q.get("segments", []))
        segments = []
        for seg_data in (segments_data if isinstance(segments_data, list) else [segments_data]):
            opt = BowtieOption(
                value=seg_data.get("option_value", ""),
                label=seg_data.get("option_label", seg_data.get("option", "")),
                is_correct=seg_data.get("is_correct", False),
            )
            segments.append(
                BowtieClozeSegment(
                    text_before=seg_data.get("text_before", ""),
                    option=opt,
                    text_after=seg_data.get("text_after", ""),
                )
            )

        correct_index = q.get("correct_answer_index", 0)
        if isinstance(correct_index, str):
            try:
                correct_index = int(correct_index)
            except ValueError:
                correct_index = 0

        return ExamUnit(
            id=q["id"],
            question=q["question"],
            question_type=NGNQuestionType.BOWTIE,
            discriminator=NGNQuestionType.BOWTIE.value,
            bowtie_question=BowtieQuestion(
                id=q["id"],
                question=q["question"],
                type=NGNQuestionType.BOWTIE,
                segments=segments,
                correct_answer_index=correct_index,
                rationales=q.get("rationales", []),
                framework_mapping=q.get("framework_mapping", []),
                difficulty=q.get("difficulty", "medium"),
                time_estimate_seconds=q.get("time_estimate_seconds", 90),
            ),
        )
    else:
        # Default to SATA
        options = [SATAOptions(text=opt["text"], is_correct=opt.get("is_correct", False)) for opt in q.get("options", [])]
        return ExamUnit(
            id=q["id"],
            question=q["question"],
            question_type=NGNQuestionType.SATA,
            discriminator=NGNQuestionType.SATA.value,
            sata_options=SATAQuestion(
                id=q["id"],
                question=q["question"],
                type=NGNQuestionType.SATA,
                options=options,
                answer_format=SATAAnswerFormat.CHECKBOX,
                rationales=q.get("rationales", []),
                framework_mapping=q.get("framework_mapping", []),
                difficulty=q.get("difficulty", "medium"),
                time_estimate_seconds=q.get("time_estimate_seconds", 90),
            ),
        )


# ---------------------------------------------------------------------------
# Module-level exports for convenience
# ---------------------------------------------------------------------------

__all__ = [
    "NGNQuestionType",
    "SATAOptions",
    "SATAQuestion",
    "MatrixRow",
    "MatrixCellOptions",
    "MatrixQuestion",
    "BowtieOption",
    "BowtieClozeSegment",
    "BowtieQuestion",
    "VitalSignsPayload",
    "NursesNotesPayload",
    "LabsPayload",
    "OrdersPayload",
    "EHRPayload",
    "ExamSessionStatus",
    "ExamSession",
    "ScoringResult",
    "ExamScoring",
    "ExamUnit",
    "build_exam_unit_from_question",
]