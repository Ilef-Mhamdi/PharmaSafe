"""
Similar-case search (cahier section 6.8). Read-only: nothing is written and nothing is called outside the database.

A similar medication profile is a retrieval aid. It is not a diagnosis, a prediction or a recommendation.
Under /patients so that every read is audit-logged; pharmacists and administrators only (set in main.py).
"""
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.patient import Patient
from app.schemas.similar_cases import SimilarCasesView
from app.services.similar_cases import search_similar

router = APIRouter(prefix="/patients", tags=["similar cases"])

STATEMENT = (
    "Patients whose recorded medication profile resembles this one. A similar profile is not a diagnosis, "
    "not a prediction and not a recommendation. Pharmacist verification is recommended."
)
LIMITS = [
    "Similarity compares only which ingredients (and, for one variant, which drug classes) were ever recorded. "
    "Doses, dates, diagnoses and outcomes are not compared.",
    "The score is a cosine similarity between 0 and 1. It is not a probability or a confidence.",
    "Cases are synthetic patients (Synthea) and patients entered in this system, not a clinical cohort.",
    "Medications without a stored RxNorm link are not part of any profile.",
    "Stored case vectors reflect the data at the time they were computed (see computed_at).",
]
METHOD = "bag of ingredients (0/1 slots), cosine similarity with pgvector; not a neural embedding"


@router.get("/{patient_id}/similar-cases", response_model=SimilarCasesView)
def similar_cases(
    patient_id: int,
    variant: Literal["ingredients", "ingredients_classes"] = "ingredients",
    k: int = Query(5, ge=1, le=20),
    db: Session = Depends(get_db),
):
    if db.get(Patient, patient_id) is None:
        raise HTTPException(status_code=404, detail="Patient not found")
    found = search_similar(db, patient_id, variant=variant, k=k)
    return SimilarCasesView(statement=STATEMENT, limits=LIMITS, method=METHOD, patient_id=patient_id, **found)
