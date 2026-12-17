"""
Read-only access to the stored openFDA reaction counts (cahier section 6.7).
Nothing here calls openFDA or RxNav, and nothing is written.

A count is a REPORTED association, never a confirmed cause, a risk or a frequency.
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.adverse_event import AdverseEvent
from app.models.drug import Drug
from app.models.medication import Medication
from app.models.patient import Patient
from app.routers.drug_labels import _find_drugs, _ingredient_names
from app.schemas.adverse_event_view import (
    DrugReactionsView,
    IngredientReactions,
    MedicationReactions,
    MedicationReactionsView,
    PatientReactionsView,
    ReactionCount,
)
from app.services.safety import _active_medication_ids

# Reference data: every logged-in role may read it.
router = APIRouter(prefix="/adverse-events", tags=["adverse events"])
# Patient-level data: pharmacists and administrators only. Under /patients so that reads are audit-logged.
patient_router = APIRouter(prefix="/patients", tags=["adverse events"])

STATEMENT = "Reported association, not confirmed causality. Pharmacist verification is recommended."
LIMITS = [
    "Reports to the FDA are voluntary; under-reporting and duplicate reports are possible.",
    "There is no denominator (number of people exposed), so a count is not a risk or a frequency.",
    "Counts must not be compared between drugs as if they were risks.",
    "A report can list several drugs: a reaction counted here may relate to another one, or to the illness treated.",
    "Reports are matched by the words of the substance name: some may be missed and some may belong to a related substance.",
    "Only the most frequently reported terms are stored. No data shown does not mean no reactions.",
]
NOTICE = {"statement": STATEMENT, "limits": LIMITS}


def _reactions_of(db: Session, drug: Drug, approximate: bool) -> IngredientReactions:
    rows = (
        db.query(AdverseEvent)
        .filter(AdverseEvent.drug_id == drug.id)
        .order_by(AdverseEvent.report_count.desc(), AdverseEvent.reaction_term)
        .all()
    )
    first = rows[0] if rows else None
    return IngredientReactions(
        name=drug.name,
        drug_id=drug.id,
        approximate_name_match=approximate,
        source=first.source if first else None,
        retrieved_at=first.retrieved_at if first else None,
        query_note=first.notes if first else None,
        reactions=[ReactionCount(term=r.reaction_term, report_count=r.report_count) for r in rows],
    )


def _of_medication(db: Session, medication: Medication) -> MedicationReactions:
    ingredients: list[IngredientReactions] = []
    for name in _ingredient_names(medication):
        matches = _find_drugs(db, name)
        if not matches:
            ingredients.append(IngredientReactions(name=name, drug_id=None, approximate_name_match=False))
        ingredients.extend(_reactions_of(db, drug, approximate) for drug, approximate in matches)
    return MedicationReactions(
        medication_id=medication.id, medication_name=medication.name, ingredients=ingredients
    )


@router.get("/drug/{drug_id}", response_model=DrugReactionsView)
def reactions_of_drug(drug_id: int, db: Session = Depends(get_db)):
    drug = db.get(Drug, drug_id)
    if drug is None:
        raise HTTPException(status_code=404, detail="Drug not found")
    return DrugReactionsView(**NOTICE, ingredient=_reactions_of(db, drug, False))


@router.get("/medication/{medication_id}", response_model=MedicationReactionsView)
def reactions_of_medication(medication_id: int, db: Session = Depends(get_db)):
    medication = db.get(Medication, medication_id)
    if medication is None:
        raise HTTPException(status_code=404, detail="Medication not found")
    return MedicationReactionsView(**NOTICE, medication=_of_medication(db, medication))


@patient_router.get("/{patient_id}/adverse-events", response_model=PatientReactionsView)
def reactions_of_patient(patient_id: int, db: Session = Depends(get_db)):
    if db.get(Patient, patient_id) is None:
        raise HTTPException(status_code=404, detail="Patient not found")
    ids = _active_medication_ids(db, patient_id)
    medications = (
        db.query(Medication).filter(Medication.id.in_(ids)).order_by(Medication.name).all() if ids else []
    )
    return PatientReactionsView(
        **NOTICE, patient_id=patient_id, medications=[_of_medication(db, m) for m in medications]
    )
