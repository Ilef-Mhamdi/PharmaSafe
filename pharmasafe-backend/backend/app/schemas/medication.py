from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict


class MedicationBase(BaseModel):
    name: str
    strength: Optional[str] = None
    form: Optional[str] = None


class MedicationCreate(MedicationBase):
    source: str = "manual_entry"


class MedicationUpdate(BaseModel):
    name: Optional[str] = None
    strength: Optional[str] = None
    form: Optional[str] = None
    normalized_name: Optional[str] = None
    rxnorm_code: Optional[str] = None


class MedicationRead(MedicationBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    normalized_name: Optional[str] = None
    rxnorm_code: Optional[str] = None
    source: str
    confidence: Optional[float] = None
    created_at: datetime
    updated_at: datetime
