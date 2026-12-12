from sqlalchemy import JSON, Column, DateTime, ForeignKey, Integer, String, Text

from app.database import Base
from app.models.mixins import TimestampMixin


class AnalysisResult(Base, TimestampMixin):
    """A saved run of an analysis (safety check, reconciliation) so it can be listed and audited."""

    __tablename__ = "analysis_results"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True)
    analysis_type = Column(String(40), nullable=False, index=True)  # safety_check | reconciliation
    created_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    result = Column(JSON, nullable=False)
    alert_count = Column(Integer, nullable=False, default=0)


class Alert(Base, TimestampMixin):
    """One potential issue flagged for pharmacist review. Wording stays cautious; the pharmacist decides."""

    __tablename__ = "alerts"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True)
    analysis_result_id = Column(Integer, ForeignKey("analysis_results.id", ondelete="SET NULL"), nullable=True, index=True)
    alert_type = Column(String(40), nullable=False)  # interaction | allergy | duplicate | omission
    severity = Column(String(20), nullable=False, default="unknown")
    message = Column(Text, nullable=False)
    origin = Column(String(40), nullable=False, default="deterministic_rule")  # never mixed with model output
    status = Column(String(20), nullable=False, default="open", index=True)  # open | reviewed | dismissed
    reviewed_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reviewed_at = Column(DateTime(timezone=True), nullable=True)