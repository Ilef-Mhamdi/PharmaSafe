from sqlalchemy import Column, Date, Integer, String
from sqlalchemy.orm import relationship

from app.database import Base
from app.models.mixins import TimestampMixin


class Patient(Base, TimestampMixin):
    __tablename__ = "patients"

    id = Column(Integer, primary_key=True, index=True)
    first_name = Column(String(100), nullable=False)
    last_name = Column(String(100), nullable=False)
    date_of_birth = Column(Date, nullable=True)
    sex = Column(String(20), nullable=True)  # free text for MVP (e.g. "F", "M", "other")
    source = Column(String(64), nullable=False, default="manual_entry", server_default="manual_entry")
    prescriptions = relationship("Prescription", back_populates="patient", cascade="all, delete-orphan")
    medication_events = relationship("MedicationEvent", back_populates="patient", cascade="all, delete-orphan")
    allergies = relationship("Allergy", back_populates="patient", cascade="all, delete-orphan")
