from sqlalchemy import Column, Integer, String
from sqlalchemy.orm import relationship

from app.database import Base
from app.models.mixins import ProvenanceMixin, TimestampMixin


class Medication(Base, TimestampMixin, ProvenanceMixin):
    """
    A medication as known to the system. `name` is always the original
    text as entered/extracted; `normalized_name` and `rxnorm_code` are
    filled in later by the normalization pipeline (Phase 2) and must
    never overwrite `name`.
    """

    __tablename__ = "medications"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False, index=True)
    normalized_name = Column(String(255), nullable=True)
    rxnorm_code = Column(String(32), nullable=True, index=True)
    strength = Column(String(64), nullable=True)  # e.g. "500 mg"
    form = Column(String(64), nullable=True)      # e.g. "tablet", "syrup"

    prescription_items = relationship("PrescriptionItem", back_populates="medication")
    medication_events = relationship("MedicationEvent", back_populates="medication")
