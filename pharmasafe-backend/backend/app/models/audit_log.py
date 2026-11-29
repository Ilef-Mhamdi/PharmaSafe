from sqlalchemy import Column, DateTime, Integer, String

from app.database import Base
from app.models.mixins import utcnow


class AuditLog(Base):
    """
    Who did what, when. Append-only: the API offers no update or delete.
    Request bodies are NOT stored (they contain patient data); only the action, the path and the outcome.
    """

    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)
    user_id = Column(Integer, nullable=True, index=True)  # null when the caller is not identified (e.g. failed login)
    user_role = Column(String(30), nullable=True)
    action = Column(String(60), nullable=False, index=True)  # e.g. "POST /patients/", "login", "login_failed"
    path = Column(String(300), nullable=True)
    status_code = Column(Integer, nullable=True)
    ip = Column(String(64), nullable=True)