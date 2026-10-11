from datetime import date, datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict

from app.models.medication_event import MedicationEventType


class MedicationEventBase(BaseModel):
    patient_id: int
    medication_id: int
    event_type: MedicationEventType
    event_date: date
    dose: Optional[str] = None
    notes: Optional[str] = None


class MedicationEventCreate(MedicationEventBase):
    source: str = "manual_entry"
    confidence: Optional[float] = None


class MedicationEventRead(MedicationEventBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    source: str
    confidence: Optional[float] = None
    created_at: datetime
