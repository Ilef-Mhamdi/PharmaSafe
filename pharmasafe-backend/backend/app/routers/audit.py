from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.audit_log import AuditLog
from app.schemas.audit import AuditLogRead

# Administrator only (enforced in main.py). Read-only on purpose: there is no way to edit or delete entries.
router = APIRouter(prefix="/audit", tags=["audit"])


@router.get("/", response_model=list[AuditLogRead])
def list_audit(user_id: int | None = None, action: str | None = None, skip: int = 0, limit: int = 100, db: Session = Depends(get_db)):
    q = db.query(AuditLog)
    if user_id is not None:
        q = q.filter(AuditLog.user_id == user_id)
    if action:
        q = q.filter(AuditLog.action.ilike(f"%{action}%"))
    return q.order_by(AuditLog.id.desc()).offset(skip).limit(min(limit, 500)).all()