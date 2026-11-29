from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.patient import Patient
from app.schemas.reconciliation import CurrentListResult, ReconcileRequest, ReconcileResult
from app.services.reconciliation import current_list, reconcile

router = APIRouter(prefix="/reconciliation", tags=["reconciliation"])


@router.post("/compare", response_model=ReconcileResult)
def compare_lists(payload: ReconcileRequest, db: Session = Depends(get_db)):
    """Compares two medication lists at ingredient level. Decision support only."""
    if not payload.list_a and not payload.list_b:
        raise HTTPException(status_code=422, detail="Provide at least one medication line.")
    return reconcile(db, payload)


@router.get("/patients/{patient_id}/current-list", response_model=CurrentListResult)
def patient_current_list(patient_id: int, db: Session = Depends(get_db)):
    if not db.query(Patient).filter(Patient.id == patient_id).first():
        raise HTTPException(status_code=404, detail="Patient not found")
    return current_list(db, patient_id)