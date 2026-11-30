import re

from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.models.drug import Drug
from app.models.drug_interaction import DrugInteraction
from app.models.medication import Medication
from app.models.prescription import Prescription, PrescriptionItem
from app.schemas.reconciliation import (
    CurrentListLine,
    CurrentListResult,
    ReconcileDuplicate,
    ReconcileItem,
    ReconcileRequest,
    ReconcileResult,
    ReconcileUnresolved,
)
from app.schemas.safety import CheckedDrug, InteractionAlert
from app.services.safety import SEVERITY_ORDER, _active_medication_ids, _resolve, clean_drug_text

LIMITATIONS = [
    "Decision support only: every difference must be confirmed by the pharmacist with the prescriber or patient.",
    "Lists are compared at active-ingredient level; brand names are mapped to ingredients through RxNorm.",
    "Doses are compared as written text (case and spacing ignored); 1 g and 1000 mg are reported as different.",
    "Lines that could not be identified are listed separately and were NOT compared.",
    "Interactions in the new list come from DDInter (drug pairs only).",
    "Possible duplicate therapy is flagged only when two lines of the same list map to the same active ingredient. "
    "It does not look at therapeutic classes (for example two different drugs of one class) and does not compare the two lists.",
]

DUPLICATE_NOTE = (
    "Possible duplicate therapy: the same active ingredient appears in more than one line of this list. "
    "This may be intentional. Pharmacist review recommended."
)
DUPLICATE_APPROX_NOTE = (
    " At least one of these names was only an approximate match, so the name matching itself may be wrong."
)

_STRENGTH_START = re.compile(r"\b\d+([.,]\d+)?\s*(mg|mcg|µg|g|ml|iu|ui|%)(?![a-z])", re.IGNORECASE)


def _dose_text(text: str) -> str:
    """Everything from the first strength onwards ('5 mg once daily'), normalised for comparison."""
    m = _STRENGTH_START.search(text or "")
    if not m:
        return ""
    return re.sub(r"\s+", " ", text[m.start():]).strip().lower()


def _parse_list(db: Session, lines, which: str, unresolved: list[ReconcileUnresolved], occurrences: dict | None = None):
    """-> {drug_id: (Drug, original_text, needs_review)}

    If `occurrences` is given, it is filled with {drug_id: [(Drug, text, needs_review), ...]},
    one entry per line, so that the same drug written on several lines can be reported."""
    found: dict[int, tuple[Drug, str, bool]] = {}
    for line in lines:
        text = line.text.strip()
        if not text:
            continue
        match_type, drugs = _resolve(db, text)
        if not drugs:
            unresolved.append(ReconcileUnresolved(text=text, list=which, reason=match_type))
            continue
        seen_in_line: set[int] = set()
        for drug in drugs:
            # keep the first line seen for a drug (the comparison below needs one line per drug)
            found.setdefault(drug.id, (drug, text, match_type != "exact"))
            if occurrences is not None and drug.id not in seen_in_line:
                seen_in_line.add(drug.id)
                occurrences.setdefault(drug.id, []).append((drug, text, match_type != "exact"))
    return found


def _duplicates(occurrences: dict, which: str) -> list[ReconcileDuplicate]:
    """Drugs that appear on two or more different lines of one list."""
    out: list[ReconcileDuplicate] = []
    for entries in occurrences.values():
        if len(entries) < 2:
            continue
        drug = entries[0][0]
        approx = any(e[2] for e in entries)
        out.append(
            ReconcileDuplicate(
                list=which,
                drug=CheckedDrug(rxcui=drug.rxcui, name=drug.name),
                lines=[e[1] for e in entries],
                needs_review=approx,
                note=DUPLICATE_NOTE + (DUPLICATE_APPROX_NOTE if approx else ""),
            )
        )
    out.sort(key=lambda d: d.drug.name.lower())
    return out


def _interactions(db: Session, drugs: dict[int, Drug]) -> list[InteractionAlert]:
    if len(drugs) < 2:
        return []
    ids = list(drugs)
    names = {d.name.lower(): d for d in drugs.values()}
    rows = (
        db.query(DrugInteraction)
        .filter(
            or_(DrugInteraction.drug_a_id.in_(ids), DrugInteraction.drug_a_name.in_(list(names))),
            or_(DrugInteraction.drug_b_id.in_(ids), DrugInteraction.drug_b_name.in_(list(names))),
        )
        .all()
    )

    def side(drug_id, name):
        return drugs.get(drug_id) or names.get(name)

    out: list[InteractionAlert] = []
    for row in rows:
        a, b = side(row.drug_a_id, row.drug_a_name), side(row.drug_b_id, row.drug_b_name)
        if a is None or b is None or a.id == b.id:
            continue
        out.append(
            InteractionAlert(
                severity=row.severity,
                drug_a=CheckedDrug(rxcui=a.rxcui, name=a.name),
                drug_b=CheckedDrug(rxcui=b.rxcui, name=b.name),
                medication_ids=[],
                source=row.source,
            )
        )
    out.sort(key=lambda i: (SEVERITY_ORDER.get(i.severity, 9), i.drug_a.name, i.drug_b.name))
    return out


def reconcile(db: Session, req: ReconcileRequest) -> ReconcileResult:
    unresolved: list[ReconcileUnresolved] = []
    occ_a: dict = {}
    occ_b: dict = {}
    a = _parse_list(db, req.list_a, "A", unresolved, occ_a)
    b = _parse_list(db, req.list_b, "B", unresolved, occ_b)

    items: list[ReconcileItem] = []
    for drug_id in sorted(set(a) | set(b), key=lambda i: (a.get(i) or b.get(i))[0].name.lower()):
        da, db_ = a.get(drug_id), b.get(drug_id)
        drug = (da or db_)[0]
        checked = CheckedDrug(rxcui=drug.rxcui, name=drug.name)
        review = bool((da and da[2]) or (db_ and db_[2]))
        if da and not db_:
            items.append(ReconcileItem(status="omitted", drug=checked, text_a=da[1], needs_review=review,
                                       note="In the earlier list but not in the new one: intentional stop or omission?"))
        elif db_ and not da:
            items.append(ReconcileItem(status="added", drug=checked, text_b=db_[1], needs_review=review,
                                       note="New in the later list."))
        else:
            dose_a, dose_b = _dose_text(da[1]), _dose_text(db_[1])
            if dose_a and dose_b and dose_a != dose_b:
                items.append(ReconcileItem(status="dose_changed", drug=checked, text_a=da[1], text_b=db_[1],
                                           needs_review=review, note=f"Dose written differently: '{dose_a}' vs '{dose_b}'."))
            else:
                note = None if (dose_a and dose_b) else "Dose missing in one list, so it was not compared."
                items.append(ReconcileItem(status="continued", drug=checked, text_a=da[1], text_b=db_[1],
                                           needs_review=review, note=note))

    order = {"omitted": 0, "dose_changed": 1, "added": 2, "continued": 3}
    items.sort(key=lambda i: (order[i.status], i.drug.name.lower()))

    duplicates = [*_duplicates(occ_b, "B"), *_duplicates(occ_a, "A")]

    summary = {s: sum(1 for i in items if i.status == s) for s in order}
    summary["unresolved"] = len(unresolved)
    summary["duplicates"] = len(duplicates)

    return ReconcileResult(
        label_a=req.label_a,
        label_b=req.label_b,
        items=items,
        unresolved=unresolved,
        duplicates=duplicates,
        interactions_in_b=_interactions(db, {i: v[0] for i, v in b.items()}),
        summary=summary,
        limitations=LIMITATIONS,
    )


def current_list(db: Session, patient_id: int) -> CurrentListResult:
    """The patient's current medications as editable text lines (used to pre-fill list A)."""
    med_ids = _active_medication_ids(db, patient_id)
    lines: list[CurrentListLine] = []
    if med_ids:
        meds = db.query(Medication).filter(Medication.id.in_(med_ids)).order_by(Medication.name).all()
        latest = {}
        rows = (
            db.query(PrescriptionItem, Prescription.issued_date)
            .join(Prescription, PrescriptionItem.prescription_id == Prescription.id)
            .filter(Prescription.patient_id == patient_id, PrescriptionItem.medication_id.in_(med_ids))
            .all()
        )
        for item, issued in rows:
            key = issued.toordinal() if issued else 10**9
            if item.medication_id not in latest or key >= latest[item.medication_id][0]:
                latest[item.medication_id] = (key, item)
        for med in meds:
            parts = [med.name]
            if med.strength and med.strength.lower() not in med.name.lower():
                parts.append(med.strength)
            item = latest.get(med.id, (0, None))[1]
            if item:
                parts += [p for p in (item.dose, item.frequency) if p]
            lines.append(CurrentListLine(medication_id=med.id, text=" ".join(parts)))
    return CurrentListResult(patient_id=patient_id, lines=lines)