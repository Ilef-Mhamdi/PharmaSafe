from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.core.audit import write_audit
from app.core.deps import get_current_user
from app.database import get_db
from app.models.patient import Patient
from app.models.user import User
from app.schemas.safety import SafetyCheckRequest, SafetyCheckResult
from app.services.alerts import safety_issues, save_analysis
from app.services.safety import check_patient

router = APIRouter(prefix="/safety", tags=["safety"])


@router.post("/check", response_model=SafetyCheckResult)
def safety_check(
    payload: SafetyCheckRequest,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """
    Checks a patient's current medications and allergies:
    drug-drug interactions (DDInter) and allergy-vs-medication conflicts.
    Decision support only.
    """
    if not db.query(Patient).filter(Patient.id == payload.patient_id).first():
        raise HTTPException(status_code=404, detail="Patient not found")
    result = check_patient(db, payload.patient_id)
    save_analysis(
        db,
        patient_id=payload.patient_id,
        analysis_type="safety_check",
        user_id=user.id,
        result=result,
        issues=safety_issues(result),
    )
    # Patient id only: never names or the request body.
    write_audit(
        f"safety_check patient={payload.patient_id}",
        user_id=user.id,
        role=user.role,
        path=request.url.path,
        status_code=200,
        ip=request.client.host if request.client else None,
    )
    return result
