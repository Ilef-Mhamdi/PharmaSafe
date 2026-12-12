import re
from datetime import date, datetime, timezone

from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.models.allergy import Allergy
from app.models.drug import Drug
from app.models.drug_interaction import DrugInteraction
from app.models.medication import Medication
from app.models.medication_event import MedicationEvent, MedicationEventType
from app.models.prescription import Prescription, PrescriptionItem
from app.schemas.safety import (
    AllergyAlert,
    CheckedDrug,
    CheckedMedication,
    InteractionAlert,
    SafetyCheckResult,
    UnresolvedItem,
)
from app.services import rxnav
from app.services.drug_normalizer import normalize_term

SEVERITY_ORDER = {"major": 0, "moderate": 1, "minor": 2, "unknown": 3}

LIMITATIONS = [
    "Decision support only: the pharmacist's judgement decides. No alert does NOT mean the combination is safe.",
    "Interactions come from the DDInter dataset (drug pairs only); doses, patient conditions, age and kidney/liver function are not considered.",
    "Allergy checks match the same ingredient only; cross-reactions between drug classes (e.g. penicillins) are not covered yet.",
    "Drugs that could not be identified are listed separately and were NOT checked.",
    "Combination products written with ' / ' are split and each ingredient is checked; if one part could not be identified, the line is marked for review.",
]
NON_DRUG_ALLERGENS = {
    "animal dander", "grass pollen", "mold", "house dust mite", "tree pollen",
    "bee venom", "latex", "peanut", "shellfish", "soya bean", "fish",
    "tree nut", "eggs (edible)",
}

def _active_medication_ids(db: Session, patient_id: int) -> list[int]:
    """
    A medication counts as current if it appears on one of the patient's prescriptions or in a
    'started'/'dose_changed' event, unless a 'stopped' event is dated on/after its latest start.
    When a date is missing we assume it is recent, so the drug stays on the list (safer).
    """
    starts: dict[int, date] = {}
    stops: dict[int, date] = {}

    rows = (
        db.query(PrescriptionItem.medication_id, Prescription.issued_date)
        .join(Prescription, PrescriptionItem.prescription_id == Prescription.id)
        .filter(Prescription.patient_id == patient_id)
        .all()
    )
    for medication_id, issued in rows:
        starts[medication_id] = max(starts.get(medication_id, date.min), issued or date.max)

    events = db.query(MedicationEvent).filter(MedicationEvent.patient_id == patient_id).all()
    for event in events:
        if event.event_type in (MedicationEventType.started, MedicationEventType.dose_changed):
            starts[event.medication_id] = max(starts.get(event.medication_id, date.min), event.event_date)
        elif event.event_type == MedicationEventType.stopped:
            stops[event.medication_id] = max(stops.get(event.medication_id, date.min), event.event_date)

    return [mid for mid, start in starts.items() if mid not in stops or stops[mid] < start]


# "Amoxicillin 500 mg tablets" -> "Amoxicillin": strength and everything after it is dropped,
# because the dose is stored separately and would only confuse the name lookup.
_STRENGTH = re.compile(r"\s*\b\d+([.,]\d+)?\s*(mg|mcg|µg|g|ml|iu|ui|%)(?![a-z]).*$", re.IGNORECASE)


_LEADING_QTY = re.compile(
    r"^\s*(?:NDA\d+\s+)?(?:\d+(?:[.,]\d+)?\s*(?:ml|actuat|hr|mg|mcg|g|unt|iu)\b\s*)+",
    re.IGNORECASE,
)

# Combination drugs are written "Ingredient A 325 MG / Ingredient B 5 MG". Only a slash with spaces
# on both sides separates ingredients: "150 MG/ML" (no spaces) is a concentration and stays whole.
_COMBO_SPLIT = re.compile(r"\s+/\s+")


def clean_drug_text(text: str) -> str:
    """Cleans ONE drug name. For a combination, only the first ingredient is kept (see split_drug_text)."""
    text = _LEADING_QTY.sub("", text or "")
    return _STRENGTH.sub("", text).strip()


def split_drug_text(text: str) -> list[str]:
    """
    'Acetaminophen 325 MG / Oxycodone Hydrochloride 10 MG Oral Tablet'
    -> ['Acetaminophen', 'Oxycodone Hydrochloride']. A single drug gives a list of one name.
    """
    cleaned = [clean_drug_text(part) for part in _COMBO_SPLIT.split(text or "")]
    return [name for name in cleaned if len(name) >= 2]


def _resolve(db: Session, text: str) -> tuple[str, list[Drug]]:
    """
    Resolves a line of text to ingredient drugs, one lookup per ingredient of a combination.
    Returns (match_type, drugs). match_type is "partial" when some ingredients were identified and
    others were not: the line must then be reviewed, it is never silently reduced.
    """
    parts = split_drug_text(text)
    if not parts:
        return "empty", []

    drugs: list[Drug] = []
    types: set[str] = set()
    first_failure: str | None = None
    for part in parts:
        try:
            match_type, found = normalize_term(db, part)
        except rxnav.RxNavError:
            match_type, found = "unavailable", []
        if not found:
            first_failure = first_failure or match_type
            continue
        types.add(match_type)
        for drug in found:
            if all(drug.id != known.id for known in drugs):
                drugs.append(drug)

    if not drugs:
        return first_failure or "none", []
    if first_failure:
        return "partial", drugs
    return (types.pop() if len(types) == 1 else "approximate"), drugs


def _as_checked(drug: Drug) -> CheckedDrug:
    return CheckedDrug(rxcui=drug.rxcui, name=drug.name)


def check_patient(db: Session, patient_id: int) -> SafetyCheckResult:
    # --- 1. current medications -> ingredient drugs --------------------------------------
    med_ids = _active_medication_ids(db, patient_id)
    medications = (
        db.query(Medication).filter(Medication.id.in_(med_ids)).order_by(Medication.name).all() if med_ids else []
    )

    checked_meds: list[CheckedMedication] = []
    unresolved_meds: list[UnresolvedItem] = []
    drugs_by_id: dict[int, Drug] = {}
    meds_of_drug: dict[int, set[int]] = {}

    for med in medications:
        drugs: list[Drug] = []
        match_type = "exact"
        # A stored code holds ONE ingredient: never trust it for a combination written with " / ".
        is_combination = len(split_drug_text(med.name)) > 1
        if med.rxnorm_code and not is_combination:  # already normalized earlier: trust it
            known = db.query(Drug).filter(Drug.rxcui == med.rxnorm_code).first()
            if known:
                drugs = [known]
        if not drugs:
            match_type, drugs = _resolve(db, med.name)
        if not drugs:
            unresolved_meds.append(UnresolvedItem(id=med.id, name=med.name, reason=match_type))
            continue
        for drug in drugs:
            drugs_by_id[drug.id] = drug
            meds_of_drug.setdefault(drug.id, set()).add(med.id)
        checked_meds.append(
            CheckedMedication(
                medication_id=med.id,
                name=med.name,
                match_type=match_type,
                needs_review=match_type != "exact",
                drugs=[_as_checked(d) for d in drugs],
            )
        )

    # --- 2. interactions between the patient's drugs --------------------------------------
    interactions: list[InteractionAlert] = []
    if len(drugs_by_id) >= 2:
        ids = list(drugs_by_id)
        names = {d.name.lower(): d for d in drugs_by_id.values()}
        rows = (
            db.query(DrugInteraction)
            .filter(
                or_(DrugInteraction.drug_a_id.in_(ids), DrugInteraction.drug_a_name.in_(list(names))),
                or_(DrugInteraction.drug_b_id.in_(ids), DrugInteraction.drug_b_name.in_(list(names))),
            )
            .all()
        )

        def side(drug_id: int | None, name: str) -> Drug | None:
            if drug_id in drugs_by_id:
                return drugs_by_id[drug_id]
            return names.get(name)

        for row in rows:
            a, b = side(row.drug_a_id, row.drug_a_name), side(row.drug_b_id, row.drug_b_name)
            if a is None or b is None or a.id == b.id:
                continue
            interactions.append(
                InteractionAlert(
                    severity=row.severity,
                    drug_a=_as_checked(a),
                    drug_b=_as_checked(b),
                    medication_ids=sorted(meds_of_drug[a.id] | meds_of_drug[b.id]),
                    source=row.source,
                )
            )
        interactions.sort(key=lambda i: (SEVERITY_ORDER.get(i.severity, 9), i.drug_a.name, i.drug_b.name))

    # --- 3. allergies vs. current medications ---------------------------------------------
    allergy_alerts: list[AllergyAlert] = []
    unresolved_allergies: list[UnresolvedItem] = []
    for allergy in db.query(Allergy).filter(Allergy.patient_id == patient_id).all():
        if allergy.substance.strip().lower() in NON_DRUG_ALLERGENS:
            unresolved_allergies.append(UnresolvedItem(id=allergy.id, name=allergy.substance, reason="not_a_drug"))
            continue
        match_type, drugs = _resolve(db, allergy.substance)
        if not drugs:
            unresolved_allergies.append(UnresolvedItem(id=allergy.id, name=allergy.substance, reason=match_type))
            continue
        for drug in drugs:
            if drug.id in meds_of_drug:
                allergy_alerts.append(
                    AllergyAlert(
                        allergy_id=allergy.id,
                        substance=allergy.substance,
                        allergy_severity=allergy.severity.value if allergy.severity else "unknown",
                        drug=_as_checked(drug),
                        medication_ids=sorted(meds_of_drug[drug.id]),
                        needs_review=match_type != "exact",
                    )
                )

    return SafetyCheckResult(
        patient_id=patient_id,
        checked_at=datetime.now(timezone.utc),
        medications=checked_meds,
        unresolved_medications=unresolved_meds,
        unresolved_allergies=unresolved_allergies,
        interactions=interactions,
        allergy_alerts=allergy_alerts,
        limitations=LIMITATIONS,
    )