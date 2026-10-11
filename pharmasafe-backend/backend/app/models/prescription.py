import enum

from sqlalchemy import Column, Date, Enum, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship

from app.database import Base
from app.models.mixins import ProvenanceMixin, TimestampMixin


class PrescriptionStatus(str, enum.Enum):
    draft = "draft"          # freshly OCR-extracted, awaiting pharmacist review
    confirmed = "confirmed"  # reviewed/corrected and validated by a pharmacist


class Prescription(Base, TimestampMixin, ProvenanceMixin):
    __tablename__ = "prescriptions"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id"), nullable=False, index=True)
    prescriber_name = Column(String(150), nullable=True)
    issued_date = Column(Date, nullable=True)
    status = Column(Enum(PrescriptionStatus), nullable=False, default=PrescriptionStatus.draft)

    patient = relationship("Patient", back_populates="prescriptions")
    items = relationship("PrescriptionItem", back_populates="prescription", cascade="all, delete-orphan")


class PrescriptionItem(Base, TimestampMixin):
    """
    One medication line within a prescription. `raw_text` preserves what
    OCR/extraction originally produced so a pharmacist's correction is
    always traceable back to the source text.
    """

    __tablename__ = "prescription_items"

    id = Column(Integer, primary_key=True, index=True)
    prescription_id = Column(Integer, ForeignKey("prescriptions.id"), nullable=False, index=True)
    medication_id = Column(Integer, ForeignKey("medications.id"), nullable=False, index=True)

    dose = Column(String(64), nullable=True)
    frequency = Column(String(100), nullable=True)
    duration = Column(String(100), nullable=True)
    route = Column(String(64), nullable=True)

    raw_text = Column(Text, nullable=True)
    confidence = Column(Float, nullable=True)

    prescription = relationship("Prescription", back_populates="items")
    medication = relationship("Medication", back_populates="prescription_items")
