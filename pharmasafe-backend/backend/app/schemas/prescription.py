from datetime import date, datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict

from app.models.prescription import PrescriptionStatus


class PrescriptionItemBase(BaseModel):
    medication_id: int
    dose: Optional[str] = None
    frequency: Optional[str] = None
    duration: Optional[str] = None
    route: Optional[str] = None


class PrescriptionItemCreate(PrescriptionItemBase):
    raw_text: Optional[str] = None
    confidence: Optional[float] = None


class PrescriptionItemUpdate(BaseModel):
    dose: Optional[str] = None
    frequency: Optional[str] = None
    duration: Optional[str] = None
    route: Optional[str] = None
    medication_id: Optional[int] = None


class PrescriptionItemRead(PrescriptionItemBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    prescription_id: int
    raw_text: Optional[str] = None
    confidence: Optional[float] = None


class PrescriptionBase(BaseModel):
    patient_id: int
    prescriber_name: Optional[str] = None
    issued_date: Optional[date] = None


class PrescriptionCreate(PrescriptionBase):
    source: str = "manual_entry"
    status: PrescriptionStatus = PrescriptionStatus.draft


class PrescriptionUpdate(BaseModel):
    prescriber_name: Optional[str] = None
    issued_date: Optional[date] = None
    status: Optional[PrescriptionStatus] = None


class PrescriptionRead(PrescriptionBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    status: PrescriptionStatus
    source: str
    created_at: datetime
    updated_at: datetime
    items: list[PrescriptionItemRead] = []
