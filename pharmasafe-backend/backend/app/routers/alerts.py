from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import case
from sqlalchemy.orm import Session

from app.core.audit import write_audit
from app.core.deps import get_current_user
from app.database import get_db
from app.models.analysis import Alert, AnalysisResult
from app.models.user import User
from app.schemas.alerts import AlertRead, AlertUpdate, AnalysisSummary

# Pharmacists and administrators only (enforced in main.py).
router = APIRouter(tags=["alerts"])

# Allergy conflicts first, then from the most to the least severe; unclassified last.
_TYPE_ORDER = case((Alert.alert_type == "allergy", 0), else_=1)
_SEVERITY_ORDER = case(
    (Alert.severity.in_(["major", "severe"]), 0),
    (Alert.severity == "moderate", 1),
    (Alert.severity.in_(["minor", "mild"]), 2),
    else_=3,
)


def _audit(action: str, request: Request, user: User) -> None:
    write_audit(
        action,
        user_id=user.id,
        role=user.role,
        path=request.url.path,
        status_code=200,
        ip=request.client.host if request.client else None,
    )


@router.get("/alerts", response_model=list[AlertRead])
def list_alerts(
    request: Request,
    status: Literal["open", "reviewed", "dismissed"] | None = None,
    patient_id: int | None = None,
    limit: int = Query(500, ge=1, le=1000),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    query = db.query(Alert)
    if status:
        query = query.filter(Alert.status == status)
    if patient_id is not None:
        query = query.filter(Alert.patient_id == patient_id)
    rows = query.order_by(_TYPE_ORDER, _SEVERITY_ORDER, Alert.id.desc()).limit(limit).all()
    _audit("alerts_list" if patient_id is None else f"alerts_list patient={patient_id}", request, user)
    return rows


@router.patch("/alerts/{alert_id}", response_model=AlertRead)
def update_alert(
    alert_id: int,
    payload: AlertUpdate,
    request: Request,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    """Marks an open alert as reviewed or dismissed and records who did it and when."""
    alert = db.query(Alert).filter(Alert.id == alert_id).first()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    if alert.status != "open":
        raise HTTPException(status_code=409, detail="This alert has already been reviewed or dismissed.")
    alert.status = payload.status
    alert.reviewed_by = user.id
    alert.reviewed_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(alert)
    _audit(f"alert_{alert.status} patient={alert.patient_id}", request, user)
    return alert


@router.get("/analyses/recent", response_model=list[AnalysisSummary])
def recent_analyses(
    request: Request,
    limit: int = Query(10, ge=1, le=100),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    rows = db.query(AnalysisResult).order_by(AnalysisResult.id.desc()).limit(limit).all()
    _audit("analyses_recent", request, user)
    return rows
