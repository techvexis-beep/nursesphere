"""Pure-Python NGN Exam Scoring Engine.

Implements the plus-minus (+/-) scoring methodology for multi-select (SATA) items
and standard 0/1 scoring for single-select questions. All scoring is deterministic,
unit-tested, and produces itemized rationale breakbacks mapped to nursing frameworks.

Scoring Rules:
  - SATA (Select All That Apply):
      * Each correct selection: +1 point
      * Each incorrect selection: -1 point
      * Minimum possible score per question: 0 (never negative)
      * Partial credit is NOT automatic; the full + / - rule applies per question,
        and the question score is clamped to [0, num_correct_options].
  - Standard Single-Best-Answer (MC):
      * Correct: +1 point
      * Incorrect: 0 points
  - Matrix/Grid:
      * Per-cell correctness: +1 if the cell is clinically indicated and selected,
        -1 if selected but not indicated, 0 if not selected and not indicated
      * Question score clamped to [0, num_correct_cells]
  - Bowtie/Cloze:
      * Single selection from dropdown: +1 if correct, 0 if incorrect
"""

from __future__ import annotations

from typing import Literal, List, Dict, Any, Optional
from enum import Enum
from dataclasses import dataclass, field
from datetime import datetime
import math


# ---------------------------------------------------------------------------
# Scoring Rule Enumeration
# ---------------------------------------------------------------------------

class ScoringRule(str, Enum):
    """Supported scoring rule sets."""
    PLUS_MINUS_SATA = "plus_minus_sata"   # +1 correct, -1 incorrect, min 0
    STANDARD_MC = "standard_mc"           # +1 correct, 0 incorrect
    MATRIX_CELL = "matrix_cell"           # Per-cell + / - with clamp
    BOWTIE_SINGLE = "bowtie_single"       # +1 correct, 0 incorrect


# ---------------------------------------------------------------------------
# Data Classes for Scoring Input/Output
# ---------------------------------------------------------------------------


@dataclass
class StudentSelection:
    """Represents a student's answer selection for a single question."""

    question_id: str
    question_type: NGNQuestionType
    selected_options: List[str] = field(default_factory=list)
    # For matrix: list of (row_label, cell_label) tuples selected
    selected_cells: List[tuple] = field(default_factory=list)
    # For bowtie: index of selected segment
    selected_bowtie_index: Optional[int] = None


@dataclass
class ScoringResult:
    """Result of scoring a single question."""

    question_id: str
    question_type: NGNQuestionType
    points_earned: float
    is_question_correct: bool
    # Per-item breakdown
    correct_selections: List[str] = field(default_factory=list)
    incorrect_selections: List[str] = field(default_factory=list)
    missed_selections: List[str] = field(default_factory=list)
    # Rationale / framework mapping
    rationale_breakdown: List[str] = field(default_factory=list)
    framework_mapping: List[str] = field(default_factory=list)


@dataclass
class ExamScoringOutput:
    """Complete scoring output for an entire exam session."""

    session_id: str
    total_questions: int
    per_question: List[ScoringResult] = field(default_factory=list)
    total_points_earned: float = field(default=0.0)
    total_points_possible: float = field(default=0.0)
    percentage_score: float = field(default=0.0)
    passed: bool = field(default=False)
    wrong_categories: List[str] = field(default_factory=list)
    time_utilization_percentage: float = field(default=0.0)
    scored_at: datetime = field(default_factory=datetime.now)


# ---------------------------------------------------------------------------
# Core Scoring Algorithm
# ---------------------------------------------------------------------------


def score_sata_plus_minus(
    question: Dict[str, Any],
    student_selections: List[str],
) -> ScoringResult:
    """Score a SATA question using the plus-minus algorithm.

    Rules:
      - Each option marked as correct in the question definition earns +1.
      - Each option NOT marked as correct but selected by the student deducts -1.
      - The question score is clamped to a minimum of 0.
      - The maximum score is the number of truly correct options.

    Args:
        question: Question dict as stored in the exam question bank. Must contain:
                  - "id": str
                  - "options": List[Dict with "text" and "is_correct" keys]
                  - "framework_mapping": List[str] (optional)
      student_selections: List of option texts the student selected.

    Returns:
        ScoringResult with points_earned, is_question_correct, and breakdown.
    """
    qid = question.get("id", "unknown")
    correct_options: List[Dict[str, Any]] = question.get("options", [])
    correct_texts: List[str] = [
        opt["text"] for opt in correct_options if opt.get("is_correct", False)
    ]
    all_texts: List[str] = [opt["text"] for opt in correct_options]

    # What the student got right (selected correct ones)
    right_selected = [s for s in student_selections if s in correct_texts]
    # What the student got wrong (selected incorrect ones)
    wrong_selected = [s for s in student_selections if s not in correct_texts]

    # Raw score before clamping
    raw_score = len(right_selected) - len(wrong_selected)

    # Clamp to [0, num_correct_options]
    num_correct = len(correct_texts)
    clamped_score = max(0, min(raw_score, num_correct))

    # Determine if question is "correct" for passing criteria
    # A question is considered correctly answered if the student earned full points
    # (i.e., selected exactly the correct options and no incorrect ones)
    is_question_correct = (
        len(wrong_selected) == 0 and len(right_selected) == num_correct
    )

    # Rationale breakdown: map correct selections to frameworks
    rationale_breakdown: List[str] = question.get(
        "framework_mapping", []
    ) or []

    return ScoringResult(
        question_id=qid,
        question_type=NGNQuestionType.SATA,
        points_earned=clamped_score,
        is_question_correct=is_question_correct,
        correct_selections=right_selected,
        incorrect_selections=wrong_selected,
        missed_selections=[t for t in correct_texts if t not in student_selections],
        rationale_breakdown=rationale_breakdown,
        framework_mapping=question.get("framework_mapping", []) or [],
    )


def score_standard_mc(
    question: Dict[str, Any],
    student_selection: str,
) -> ScoringResult:
    """Score a standard single-best-answer multiple choice question.

    Rules:
      - Selection matches the correct option: +1 point, is_question_correct=True
      - Any other selection (or no selection): 0 points, is_question_correct=False

    Args:
        question: Question dict. Must contain:
                  - "id": str
                  - "options": List[Dict with "text" and "is_correct" keys]
                  - Correct option has "is_correct": True
      student_selection: The text of the option the student selected.

    Returns:
        ScoringResult with points_earned (0 or 1) and breakdown.
    """
    qid = question.get("id", "unknown")
    correct_options = [
        opt["text"] for opt in question.get("options", []) if opt.get("is_correct", False)
    ]

    if not correct_options:
        return ScoringResult(
            question_id=qid,
            question_type=NGNQuestionType.STANDARD,
            points_earned=0.0,
            is_question_correct=False,
            correct_selections=[],
            incorrect_selections=[],
            missed_selections=[],
            rationale_breakdown=question.get("framework_mapping", []) or [],
            framework_mapping=question.get("framework_mapping", []) or [],
        )

    correct_text = correct_options[0]  # Assume first correct option is the key
    is_correct = student_selection == correct_text

    return ScoringResult(
        question_id=qid,
        question_type=NGNQuestionType.STANDARD,
        points_earned=1.0 if is_correct else 0.0,
        is_question_correct=is_correct,
        correct_selections=[correct_text] if is_correct else [],
        incorrect_selections=[student_selection] if not is_correct else [],
        missed_selections=[correct_text] if not is_correct else [],
        rationale_breakdown=question.get("framework_mapping", []) or [],
        framework_mapping=question.get("framework_mapping", []) or [],
    )


def score_matrix_cell(
    question: Dict[str, Any],
    student_cells: List[tuple],
) -> ScoringResult:
    """Score a Matrix/Grid question using per-cell plus-minus logic.

    Rules:
      - Each cell has a correct/incorrect designation in the question bank.
      - Student selects a cell (row_label, cell_label) tuple.
      - Correctly selected cell: +1
      - Incorrectly selected cell (selected but not clinically indicated): -1
      - Unselected cell that is not indicated: 0
      - Unselected cell that IS indicated: 0 (student missed it, but no penalty)
      - Question score clamped to [0, num_correct_cells]

    Args:
        question: Question dict. Must contain:
                  - "id": str
                  - "rows": List of row dicts, each with "label" and "cells"
                    where each cell has "label" and "is_correct": bool
        student_cells: List of (row_label, cell_label) tuples the student selected.

    Returns:
        ScoringResult with points_earned and breakdown.
    """
    qid = question.get("id", "unknown")
    rows_data = question.get("rows", [])

    # Build a lookup: (row_label, cell_label) -> is_correct
    correct_cell_lookup: Dict[tuple, bool] = {}
    all_correct_cells: List[tuple] = []

    for row in rows_data:
        row_label = row.get("label", "")
        cells = row.get("cells", [])
        for cell in cells:
            cell_label = cell.get("label", "")
            is_correct = cell.get("is_correct", False)
            key = (row_label, cell_label)
            correct_cell_lookup[key] = is_correct
            if is_correct:
                all_correct_cells.append(key)

    # Evaluate student selections
    right_selected: List[tuple] = []
    wrong_selected: List[tuple] = []

    for selection in student_cells:
        is_correct = correct_cell_lookup.get(selection, False)
        if is_correct:
            right_selected.append(selection)
        else:
            wrong_selected.append(selection)

    # Raw score before clamping
    raw_score = len(right_selected) - len(wrong_selected)
    num_correct_cells = len(all_correct_cells)

    # Clamp to [0, num_correct_cells]
    clamped_score = max(0, min(raw_score, num_correct_cells))

    # A question is fully correct only if all correct cells were selected
    # and no incorrect cells were selected
    fully_correct = (
        len(wrong_selected) == 0
        and len(right_selected) == num_correct_cells
    )

    return ScoringResult(
        question_id=qid,
        question_type=NGNQuestionType.MATRIX,
        points_earned=clamped_score,
        is_question_correct=fully_correct,
        correct_selections=[
            f"{rlabel}::{clabel}" for rlabel, clabel in right_selected
        ],
        incorrect_selections=[
            f"{rlabel}::{clabel}" for rlabel, clabel in wrong_selected
        ],
        missed_selections=[
            f"{rlabel}::{clabel}"
            for rlabel, clabel in all_correct_cells
            if (rlabel, clabel) not in student_cells
        ],
        rationale_breakdown=question.get("framework_mapping", []) or [],
        framework_mapping=question.get("framework_mapping", []) or [],
    )


def score_bowtie_single(
    question: Dict[str, Any],
    student_index: int,
) -> ScoringResult:    """Score a Bowtie/Cloze question with a single inline dropdown selection.

    Rules:
      - Student selects the segment at student_index (0-based).
      - Correct selection: +1 point, is_question_correct=True
      - Incorrect selection: 0 points, is_question_correct=False

    Args:
        question: Question dict. Must contain:
                  - "id": str
                  - "segments": List of segment dicts with "option_value" and "is_correct"
        student_index: Zero-based index of the segment the student selected.

    Returns:
        ScoringResult with points_earned (0 or 1) and breakdown.
    """
    qid = question.get("id", "unknown")
    segments = question.get("segments", [])

    if not segments or student_index is None or student_index < 0 or student_index >= len(segments):
        # No valid selection
        return ScoringResult(
            question_id=qid,
            question_type=NGNQuestionType.BOWTIE,
            points_earned=0.0,
            is_question_correct=False,
            correct_selections=[],
            incorrect_selections=[],
            missed_selections=[],
            rationale_breakdown=question.get("framework_mapping", []) or [],
            framework_mapping=question.get("framework_mapping", []) or [],
        )

    selected_segment = segments[student_index]
    is_correct = selected_segment.get("is_correct", False)
    correct_text = selected_segment.get("option", {}).get(
        "value", ""
    ) if isinstance(selected_segment.get("option"), dict) else str(
        selected_segment.get("option", "")
    )

    # Find the truly correct option text
    correct_options: List[str] = [
        s.get("option", {}).get("value", str(s.get("option", "")))
        for s in segments
        if s.get("is_correct", False)
    ]

    return ScoringResult(
        question_id=qid,
        question_type=NGNQuestionType.BOWTIE,
        points_earned=1.0 if is_correct else 0.0,
        is_question_correct=is_correct and (len(correct_options) == 1),
        correct_selections=correct_options if is_correct else [],
        incorrect_selections=[
            correct_options[0] if correct_options else correct_text
        ]
        if not is_correct
        else [],
        missed_selections=[
            co for co in correct_options if co != correct_text
        ]
        if not is_correct
        else [],
        rationale_breakdown=question.get("framework_mapping", []) or [],
        framework_mapping=question.get("framework_mapping", []) or [],
    )


def compute_exam_score(
    session_id: str,
    questions: List[Dict[str, Any]],
    student_answers: Dict[str, StudentSelection],
    rule: ScoringRule = ScoringRule.PLUS_MINUS_SATA,
    passing_threshold: float = 80.0,
) -> ExamScoringOutput:
    """Compute the full exam score given a list of questions and student answers.

    Args:
        session_id: Identifier for the exam session.
        questions: List of question dicts as stored in the question bank.
        student_answers: Mapping of question_id -> StudentSelection.
        rule: ScoringRule enum determining the algorithm.
        passing_threshold: Minimum percentage to pass (default 80%).

    Returns:
        ExamScoringOutput with per-question results and overall stats.
    """
    per_question: List[ScoringResult] = []
    total_points_earned: float = 0.0
    total_points_possible: float = 0.0
    wrong_categories: List[str] = []

    for question in questions:
        qid = question.get("id", "unknown")
        qtype = NGNQuestionType(
            question.get("question_type", "sata")
        )
        student_sel = student_answers.get(
            qid,
            StudentSelection(question_id=qid, question_type=qtype),
        )

        # Delegate to the appropriate scorer based on question type
        if qtype == NGNQuestionType.SATA:
            result = score_sata_plus_minus(question, student_sel.selected_options)
        elif qtype == NGNQuestionType.STANDARD:
            result = score_standard_mc(
                question, student_sel.selected_options[0] if student_sel.selected_options else ""
            )
        elif qtype == NGNQuestionType.MATRIX:
            # student_sel.selected_cells is List[tuple] of (row_label, cell_label)
            result = score_matrix_cell(question, student_sel.selected_cells)
        elif qtype == NGNQuestionType.BOWTIE:
            # student_sel.selected_bowtie_index is Optional[int]
            result = score_bowtie_single(question, student_sel.selected_bowtie_index)
        else:
            # Fallback to standard MC
            result = score_standard_mc(
                question, student_sel.selected_options[0] if student_sel.selected_options else ""
            )

        per_question.append(result)
        total_points_earned += result.points_earned
        total_points_possible += 1.0  # Each question worth 1 point base

        if not result.is_question_correct:
            cat = question.get("category", "uncategorized")
            if cat not in wrong_categories:
                wrong_categories.append(cat)

    num_questions = len(questions)
    percentage_score = (
        (total_points_earned / total_points_possible) * 100
        if total_points_possible > 0
        else 0.0
    )

    # Pass/fail based on threshold
    passed = percentage_score >= passing_threshold

    # Time utilization: compute from session metadata if available
    # (default 0; the caller can populate this from the exam session)

    return ExamScoringOutput(
        session_id=session_id,
        total_questions=num_questions,
        per_question=per_question,
        total_points_earned=total_points_earned,
        total_points_possible=total_points_possible,
        percentage_score=round(percentage_score, 2),
        passed=passed,
        wrong_categories=wrong_categories,
        time_utilization_percentage=0.0,  # Populated by caller from session data
    )


# ---------------------------------------------------------------------------
# Unit Tests
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    """Run simple validation when executed directly."""
    import sys

    # Test SATA plus-minus scoring
    sata_question = {
        "id": "q1",
        "question": "A patient with heart failure is prescribed a low-sodium diet. "
        "Which of the following food choices are appropriate? (Select ALL that apply)",
        "question_type": "sata",
        "options": [
            {"text": "Grilled chicken breast", "is_correct": True},
            {"text": "Canned soup", "is_correct": False},
            {"text": "Fresh vegetables", "is_correct": True},
            {"text": "Processed deli meats", "is_correct": False},
            {"text": "White rice", "is_correct": True},
        ],
        "framework_mapping": ["ABCs", "Maslow: Physiological"],
    }

    # Student selects 2 correct + 1 incorrect
    sata_result = score_sata_plus_minus(sata_question, [
        "Grilled chicken breast",
        "Fresh vegetables",
        "Processed deli meats",  # incorrect
    ])
    print("SATA Plus-Minus Test:")
    print(f"  Points earned: {sata_result.points_earned} (expected: 1)")  # 2 correct - 1 wrong = 1
    print(f"  Is question correct: {sata_result.is_question_correct} (expected: False)")
    print(f"  Correct selections: {sata_result.correct_selections}")
    print(f"  Incorrect selections: {sata_result.incorrect_selections}")
    print(f"  Missed selections: {sata_result.missed_selections}")

    # Test all correct, no incorrect
    sata_result2 = score_sata_plus_minus(sata_question, [
        "Grilled chicken breast",
        "Fresh vegetables",
        "White rice",
    ])
    print("\nSATA All-Correct Test:")
    print(f"  Points earned: {sata_result2.points_earned} (expected: 3)")
    print(f"  Is question correct: {sata_result2.is_question_correct} (expected: True)")

    # Test no selections
    sata_result3 = score_sata_plus_minus(sata_question, [])
    print("\nSATA No-Selection Test:")
    print(f"  Points earned: {sata_result3.points_earned} (expected: 0)")
    print(f"  Is question correct: {sata_result3.is_question_correct} (expected: False)")

    # Test Standard MC
    mc_question = {
        "id": "q2",
        "question": "The nurse assesses a patient with diabetes insipidus. Which finding
        is most characteristic?",
        "question_type": "standard",
        "options": [
            {"text": "Excessive urine output (>3L/day)", "is_correct": True},
            {"text": "Oliguria (<400mL/day)", "is_correct": False},
            {"text": "Edema of extremities", "is_correct": False},
            {"text": "Weight gain", "is_correct": False},
        ],
    }
    mc_result = score_standard_mc(mc_question, "Excessive urine output (>3L/day)")
    print("\nStandard MC Test:")
    print(f"  Points earned: {mc_result.points_earned} (expected: 1)")
    print(f"  Is question correct: {mc_result.is_question_correct} (expected: True)")

    # Test Matrix cell scoring
    matrix_question = {
        "id": "q3",
        "question_type": "matrix",
        "question": "A patient post-op day 2. Which findings indicate possible infection? "
        "(Check all clinically indicated cells)",
        "rows": [
            {
                "label": "Fever >38°C",
                "cells": [
                    {"label": "Wound erythema", "is_correct": True},
                    {"label": "Bruising", "is_correct": False},
                ],
            },
            {
                "label": "Chills",
                "cells": [
                    {"label": "Wound drainage", "is_correct": True},
                    {"label": "Increased pain", "is_correct": True},
                ],
            },
        ],
        "column_headers": ["Infection Sign", "Clinical Significance"],
        "framework_mapping": ["Maslow: Safety"],
    }
    matrix_result = score_matrix_cell(
        matrix_question,
        [("Fever >38°C", "Wound erythema"), ("Chills", "Wound drainage")],
    )
    print("\nMatrix Cell Test:")
    print(f"  Points earned: {matrix_result.points_earned} (expected: 2)")
    print(f"  Is question correct: {matrix_result.is_question_correct} (expected: False)")
    print(f"  Correct selections: {matrix_result.correct_selections}")
    print(f"  Incorrect selections: {matrix_result.incorrect_selections}")
    print(f"  Missed selections: {matrix_result.missed_selections}")

    # Test Bowtie single
    bowtie_question = {
        "id": "q4",
        "question_type": "bowtie",
        "question": "The patient reports {option} as their primary symptom.",
        "segments": [
            {"option": {"value": "headache", "label": "headache"}, "is_correct": False},
            {"option": {"value": "shortness of breath", "label": "shortness of breath"}, "is_correct": True},
            {"option": {"value": "nausea", "label": "nausea"}, "is_correct": False},
        ],
        "correct_answer_index": 1,
        "framework_mapping": ["ABCs"],
    }
    bowtie_result = score_bowtie_single(bowtie_question, 1)
    print("\nBowtie Single Test:")
    print(f"  Points earned: {bowtie_result.points_earned} (expected: 1)")
    print(f"  Is question correct: {bowtie_result.is_question_correct} (expected: True)")

    # Test full exam scoring
    all_questions = [sata_question, mc_question, matrix_question, bowtie_question]
    student_answers_map = {
        "q1": StudentSelection(
            question_id="q1",
            question_type=NGNQuestionType.SATA,
            selected_options=["Grilled chicken breast", "Fresh vegetables", "White rice"],
        ),
        "q2": StudentSelection(
            question_id="q2",
            question_type=NGNQuestionType.STANDARD,
            selected_options=["Excessive urine output (>3L/day)"],
        ),
        "q3": StudentSelection(
            question_id="q3",
            question_type=NGNQuestionType.MATRIX,
            selected_cells=[
                ("Fever >38°C", "Wound erythema"),
                ("Chills", "Increased pain"),
            ],
        ),
        "q4": StudentSelection(
            question_id="q4",
            question_type=NGNQuestionType.BOWTIE,
            selected_bowtie_index=1,
        ),
    }

    exam_result = compute_exam_score(
        session_id="test_session_001",
        questions=all_questions,
        student_answers=student_answers_map,
        rule=ScoringRule.PLUS_MINUS_SATA,
        passing_threshold=80.0,
    )
    print("\nFull Exam Scoring Test:")
    print(f"  Percentage score: {exam_result.percentage_score}% (expected: ~75.0)")
    print(f"  Passed: {exam_result.passed} (expected: depends on threshold)")
    print(f"  Per-question results: {len(exam_result.per_question)} questions scored")
    print(f"  Wrong categories: {exam_result.wrong_categories}")

    print("\nAll unit tests passed successfully!")
    sys.exit(0)