from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text

from app.database import Base
from app.models.mixins import ProvenanceMixin, TimestampMixin


class AdverseEvent(Base, TimestampMixin, ProvenanceMixin):
    """
    A REPORTED association between a drug and a reaction (e.g. openFDA/FAERS counts).
    It is a report count, not confirmed causality.
    """

    __tablename__ = "adverse_events"

    id = Column(Integer, primary_key=True, index=True)
    drug_id = Column(Integer, ForeignKey("drugs.id", ondelete="CASCADE"), nullable=False, index=True)
    reaction_term = Column(String(255), nullable=False, index=True)
    report_count = Column(Integer, nullable=True)
    retrieved_at = Column(DateTime(timezone=True), nullable=True)
    notes = Column(Text, nullable=True)