import enum

from sqlalchemy import Column, Date, Enum, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.database import Base
from app.models.mixins import ProvenanceMixin, TimestampMixin


class MedicationEventType(str, enum.Enum):
    started = "started"
    stopped = "stopped"
    dose_changed = "dose_changed"
    adverse_reaction = "adverse_reaction"


class MedicationEvent(Base, TimestampMixin, ProvenanceMixin):
    """
    One entry in a patient's longitudinal medication timeline
    (cahier des charges, section 6.5).
    """

    __tablename__ = "medication_events"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id"), nullable=False, index=True)
    medication_id = Column(Integer, ForeignKey("medications.id"), nullable=False, index=True)

    event_type = Column(Enum(MedicationEventType), nullable=False)
    event_date = Column(Date, nullable=False)
    dose = Column(String(64), nullable=True)
    notes = Column(Text, nullable=True)

    patient = relationship("Patient", back_populates="medication_events")
    medication = relationship("Medication", back_populates="medication_events")
