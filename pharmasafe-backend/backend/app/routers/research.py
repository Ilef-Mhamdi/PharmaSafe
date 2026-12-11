import csv
import hashlib
import hmac
import io
from datetime import date

from fastapi import APIRouter, Depends
from fastapi.responses import Response
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.config import settings
from app.database import get_db
from app.models.allergy import Allergy
from app.models.medication import Medication
from app.models.medication_event import MedicationEvent
from app.models.patient import Patient
from app.models.prescription import Prescription

router = APIRouter(prefix="/research", tags=["research"])


def pseudonym(patient_id: int) -> str:
    """One-way keyed hash: the same patient always gets the same code, but the code cannot be reversed to an id."""
    digest = hmac.new(settings.secret_key.encode(), f"patient:{patient_id}".encode(), hashlib.sha256).hexdigest()
    return "P-" + digest[:12]


def age_band(dob: date | None) -> str:
    if dob is None:
        return "unknown"
    today = date.today()
    age = today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))
    if age >= 90:
        return "90+"
    low = max(age, 0) // 10 * 10
    return f"{low}-{low + 9}"


def safe_cell(value) -> str:
    """Stops spreadsheet programs from running a cell that starts with = + - @ as a formula."""
    text = "" if value is None else str(value)
    return "'" + text if text[:1] in ("=", "+", "-", "@") else text


def csv_response(header: list[str], rows: list[list], filename: str) -> Response:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(header)
    for row in rows:
        writer.writerow([safe_cell(c) for c in row])
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/summary")
def summary(db: Session = Depends(get_db)):
    """Aggregate numbers only. No names, no ids, no dates of birth."""
    synthea = db.query(Medication).filter(Medication.source == "import:synthea")
    total = synthea.count()
    single = synthea.filter(Medication.rxnorm_code.isnot(None)).count()
    multi = synthea.filter(Medication.rxnorm_code.is_(None), Medication.normalized_name.isnot(None)).count()
    return {
        "counts": {
            "patients": db.query(func.count(Patient.id)).scalar(),
            "prescriptions": db.query(func.count(Prescription.id)).scalar(),
            "medication_events": db.query(func.count(MedicationEvent.id)).scalar(),
            "allergies": db.query(func.count(Allergy.id)).scalar(),
        },
        "normalization_coverage": {
            "source": "import:synthea",
            "total": total,
            "single_ingredient_code": single,
            "multi_ingredient_name_only": multi,
            "unresolved": total - single - multi,
        },
    }


@router.get("/export/patients.csv")
def export_patients(db: Session = Depends(get_db)):
    allergy_counts = dict(db.query(Allergy.patient_id, func.count(Allergy.id)).group_by(Allergy.patient_id).all())
    event_counts = dict(
        db.query(MedicationEvent.patient_id, func.count(MedicationEvent.id)).group_by(MedicationEvent.patient_id).all()
    )
    rows = [
        [pseudonym(p.id), p.sex, age_band(p.date_of_birth), allergy_counts.get(p.id, 0), event_counts.get(p.id, 0)]
        for p in db.query(Patient).order_by(Patient.id).all()
    ]
    return csv_response(
        ["patient_code", "sex", "age_band", "allergy_count", "medication_event_count"],
        rows,
        "pharmasafe_patients_anonymized.csv",
    )


@router.get("/export/medication-events.csv")
def export_events(db: Session = Depends(get_db)):
    query = (
        db.query(MedicationEvent, Medication)
        .join(Medication, MedicationEvent.medication_id == Medication.id)
        .order_by(MedicationEvent.id)
    )
    rows = []
    for event, med in query.all():
        d = event.event_date
        rows.append([
            pseudonym(event.patient_id),
            event.event_type.value,
            f"{d.year}-{d.month:02d}",  # month only: exact dates can identify a person
            med.normalized_name or med.name,
            med.rxnorm_code,
            event.dose,
            event.source,
        ])
    return csv_response(
        ["patient_code", "event_type", "event_year_month", "medication", "rxnorm_code", "dose", "source"],
        rows,
        "pharmasafe_medication_events_anonymized.csv",
    )