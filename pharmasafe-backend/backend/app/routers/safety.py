from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.patient import Patient
from app.schemas.safety import SafetyCheckRequest, SafetyCheckResult
from app.services.safety import check_patient

router = APIRouter(prefix="/safety", tags=["safety"])


@router.post("/check", response_model=SafetyCheckResult)
def safety_check(payload: SafetyCheckRequest, db: Session = Depends(get_db)):
    """
    Checks a patient's current medications and allergies:
    drug-drug interactions (DDInter) and allergy-vs-medication conflicts.
    Decision support only.
    """
    if not db.query(Patient).filter(Patient.id == payload.patient_id).first():
        raise HTTPException(status_code=404, detail="Patient not found")
    return check_patient(db, payload.patient_id)