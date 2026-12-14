"""
Read-only access to stored DailyMed label sections (reference data: every logged-in role may read).
Nothing here calls DailyMed or RxNav, and nothing is written.
"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.drug import Drug, DrugSynonym
from app.models.drug_label import DrugLabel
from app.models.medication import Medication
from app.schemas.drug_label_view import IngredientLabel, LabelInfo, LabelSection, MedicationLabels
from app.services.safety import split_drug_text

router = APIRouter(prefix="/drug-labels", tags=["drug labels"])

DISCLAIMER = (
    "Retrieved label text, shown for reference. Verification by a pharmacist is recommended. "
    "A label describes one product containing the ingredient, which may differ from the patient's product. "
    "A missing label does not mean there are no warnings."
)
NOT_INGREDIENTS = {"", "string", "inert ingredients"}


def _ingredient_names(medication: Medication) -> list[str]:
    stored = [p.strip().lower() for p in (medication.normalized_name or "").split(" / ")]
    names = [p for p in stored if p not in NOT_INGREDIENTS]
    return names or [p.lower() for p in split_drug_text(medication.name)]


def _find_drugs(db: Session, name: str) -> list[tuple[Drug, bool]]:
    """(drug, approximate?) using only links already stored."""
    exact = db.query(Drug).filter(func.lower(Drug.name) == name).all()
    if exact:
        return [(drug, False) for drug in exact]
    rows = db.query(DrugSynonym).filter(DrugSynonym.term == name).all()
    return [(row.drug, row.match_type != "exact") for row in rows]


def _label_of(db: Session, drug_id: int) -> LabelInfo | None:
    rows = db.query(DrugLabel).filter(DrugLabel.drug_id == drug_id).order_by(DrugLabel.position).all()
    if not rows:
        return None
    first = rows[0]
    return LabelInfo(
        title=first.label_title,
        label_type=first.label_type,
        match_method=first.match_method,
        version=first.version,
        effective_date=first.effective_time,
        retrieved_at=first.retrieved_at,
        source=first.source,
        url=f"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid={first.set_id}",
        sections=[
            LabelSection(code=r.section_code, title=r.section_title or r.section_code, text=r.text) for r in rows
        ],
    )


@router.get("/medication/{medication_id}", response_model=MedicationLabels)
def labels_of_medication(medication_id: int, db: Session = Depends(get_db)):
    medication = db.get(Medication, medication_id)
    if medication is None:
        raise HTTPException(status_code=404, detail="Medication not found")

    names = _ingredient_names(medication)
    ingredients: list[IngredientLabel] = []
    for name in names:
        matches = _find_drugs(db, name)
        if not matches:
            ingredients.append(IngredientLabel(name=name, drug_id=None, approximate_name_match=False, label=None))
        for drug, approximate in matches:
            ingredients.append(
                IngredientLabel(
                    name=drug.name, drug_id=drug.id, approximate_name_match=approximate, label=_label_of(db, drug.id)
                )
            )
    return MedicationLabels(
        medication_id=medication.id,
        medication_name=medication.name,
        is_combination=len(ingredients) > 1,
        disclaimer=DISCLAIMER,
        ingredients=ingredients,
    )
