from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.core.audit import write_audit
from app.core.deps import get_current_user
from app.database import get_db
from app.models.patient import Patient
from app.models.user import User
from app.schemas.reconciliation import CurrentListResult, ReconcileRequest, ReconcileResult
from app.services.alerts import reconciliation_issues, save_analysis
from app.services.reconciliation import current_list, reconcile

router = APIRouter(prefix="/reconciliation", tags=["reconciliation"])


@router.post("/compare", response_model=ReconcileResult)
def compare_lists(
    payload: ReconcileRequest,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Compares two medication lists at ingredient level. Decision support only."""
    if not payload.list_a and not payload.list_b:
        raise HTTPException(status_code=422, detail="Provide at least one medication line.")
    patient_id = payload.patient_id
    if patient_id is not None and not db.query(Patient).filter(Patient.id == patient_id).first():
        raise HTTPException(status_code=404, detail="Patient not found")
    result = reconcile(db, payload)
    # Without a patient there is nothing to attach the result or the alerts to.
    if patient_id is not None:
        save_analysis(
            db,
            patient_id=patient_id,
            analysis_type="reconciliation",
            user_id=user.id,
            result=result,
            issues=reconciliation_issues(result),
        )
        write_audit(
            f"reconciliation patient={patient_id}",
            user_id=user.id,
            role=user.role,
            path=request.url.path,
            status_code=200,
            ip=request.client.host if request.client else None,
        )
    return result


@router.get("/patients/{patient_id}/current-list", response_model=CurrentListResult)
def patient_current_list(patient_id: int, db: Session = Depends(get_db)):
    if not db.query(Patient).filter(Patient.id == patient_id).first():
        raise HTTPException(status_code=404, detail="Patient not found")
    return current_list(db, patient_id)
