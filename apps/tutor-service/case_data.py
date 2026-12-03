"""Mock NGN case study — Acute Decompensated Heart Failure.

Serves as the reference EHR payload for local development and tests. The
structure is validated by ``models.CaseStudy`` at import time, so a schema
drift breaks immediately rather than at request time.
"""

from __future__ import annotations

from datetime import datetime

from models import CaseStudy

ADHF_CASE = CaseStudy.model_validate(
    {
        "case_id": "ngn-adhf-001",
        "title": "Acute Decompensated Heart Failure",
        "setting": "Emergency Department — 4 bay, 14 minutes after arrival",
        "patient": {
            "mrn": "NS-4482190",
            "age_years": 72,
            "sex": "female",
            "weight_kg": 88.4,
            "height_cm": 162.0,
            "code_status": "Full code",
            "allergies": ["Sulfonamides — rash"],
            "past_medical_history": [
                "HFrEF with ejection fraction 30%",
                "Hypertension",
                "Type 2 diabetes mellitus",
                "Chronic kidney disease stage 3a",
            ],
        },
        "chief_complaint": "Progressive shortness of breath and swelling over 3 days",
        "history_of_present_illness": (
            "72-year-old woman with known HFrEF presents with three days of worsening "
            "dyspnea, initially on exertion and now at rest. She reports sleeping on "
            "four pillows for one week and a 4.2 kg weight gain over 72 hours. She "
            "took her home furosemide inconsistently while visiting family. On arrival "
            "she is sitting upright, using accessory muscles, and speaking in short "
            "phrases."
        ),
        "ehr": {
            "vitals": {
                "heart_rate": 112,
                "blood_pressure_systolic": 92,
                "blood_pressure_diastolic": 58,
                "respiratory_rate": 26,
                "spo2": 88.0,
                "temperature_c": 36.8,
                "pain_score": 2,
            },
            "labs": [
                {
                    "name": "NT-proBNP",
                    "value": 4820.0,
                    "unit": "pg/mL",
                    "reference_range": "<300",
                    "flag": "critical_high",
                },
                {
                    "name": "Serum potassium",
                    "value": 3.1,
                    "unit": "mmol/L",
                    "reference_range": "3.5-5.1",
                    "flag": "low",
                },
                {
                    "name": "Creatinine",
                    "value": 1.9,
                    "unit": "mg/dL",
                    "reference_range": "0.6-1.2",
                    "flag": "high",
                },
                {
                    "name": "Troponin I",
                    "value": 0.02,
                    "unit": "ng/mL",
                    "reference_range": "<0.04",
                    "flag": "normal",
                },
                {
                    "name": "Lactate",
                    "value": 1.6,
                    "unit": "mmol/L",
                    "reference_range": "0.5-2.0",
                    "flag": "normal",
                },
            ],
            "nurse_notes": [
                {
                    "recorded_at": datetime(2026, 12, 3, 9, 14),
                    "author": "K. Osei, RN",
                    "note": (
                        "Patient in tripod position, speaking in 3-word phrases. Bilateral "
                        "basilar crackles to mid-scapula. 3+ pitting edema to mid-shin "
                        "bilaterally. Neck veins distended at 90 degrees. Capillary "
                        "refill under 2 seconds. Alert and oriented to person, place, "
                        "and time."
                    ),
                    "structured_cues": [
                        "Bilateral basilar crackles to mid-scapula",
                        "3+ pitting edema to mid-shin bilaterally",
                        "Neck vein distention at 90 degrees",
                        "Capillary refill under 2 seconds",
                    ],
                },
                {
                    "recorded_at": datetime(2026, 12, 3, 9, 26),
                    "author": "K. Osei, RN",
                    "note": (
                        "Placed in high Fowler's, oxygen started at 2 L/min via nasal "
                        "cannula with SpO2 improving to 92%. Patient reports orthopnea "
                        "and a wet, productive cough with pink-tinged sputum."
                    ),
                    "structured_cues": [
                        "SpO2 88% on room air with respiratory rate 26",
                        "Pink-tinged sputum",
                        "Orthopnea with four-pillow requirement",
                    ],
                },
            ],
            "medications_administered": [
                {
                    "name": "Furosemide",
                    "dose": "40 mg",
                    "route": "IV",
                    "time_administered": datetime(2026, 12, 3, 9, 31),
                    "indication": "Volume overload",
                    "administered_by": "K. Osei, RN",
                },
                {
                    "name": "Oxygen",
                    "dose": "2 L/min",
                    "route": "nasal cannula",
                    "time_administered": datetime(2026, 12, 3, 9, 20),
                    "indication": "Hypoxemia",
                    "administered_by": "K. Osei, RN",
                },
            ],
            "intake_output": {
                "intake_ml": 750,
                "output_ml": 300,
                "urine_output_ml_per_hr": 38.0,
                "daily_weight_kg": 88.4,
                "weight_change_72h_kg": 4.2,
            },
        },
        "pertinent_positives": [
            "SpO2 88% on room air with respiratory rate 26",
            "Bilateral basilar crackles to mid-scapula",
            "3+ pitting edema to mid-shin bilaterally",
            "Neck vein distention at 90 degrees",
            "Weight gain of 4.2 kg over 72 hours",
        ],
        "pertinent_negatives": [
            "Afebrile at 36.8 C",
            "Capillary refill under 2 seconds",
            "Troponin I within reference range",
            "Lactate within reference range",
        ],
        "safety_flags": [
            "Hypoxemia with respiratory distress — airway/breathing priority",
            "Systolic BP 92 mmHg — avoid further preload reduction before perfusion is confirmed",
            "Hypokalemia 3.1 mmol/L — recheck before repeat diuretic or digoxin",
            "Rising creatinine 1.9 mg/dL — monitor renal perfusion with diuresis",
        ],
    }
)


if __name__ == "__main__":  # pragma: no cover
    print(ADHF_CASE.model_dump_json(indent=2))
