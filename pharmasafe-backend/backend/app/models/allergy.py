import enum

from sqlalchemy import Column, Enum, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.database import Base
from app.models.mixins import ProvenanceMixin, TimestampMixin


class AllergySeverity(str, enum.Enum):
    mild = "mild"
    moderate = "moderate"
    severe = "severe"
    unknown = "unknown"


class Allergy(Base, TimestampMixin, ProvenanceMixin):
    __tablename__ = "allergies"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id"), nullable=False, index=True)

    substance = Column(String(255), nullable=False)  # free text for MVP; linked to RxNorm ingredient later
    reaction_description = Column(Text, nullable=True)
    severity = Column(Enum(AllergySeverity), nullable=False, default=AllergySeverity.unknown)

    patient = relationship("Patient", back_populates="allergies")
