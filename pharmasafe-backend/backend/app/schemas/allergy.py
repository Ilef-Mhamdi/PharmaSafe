from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict

from app.models.allergy import AllergySeverity


class AllergyBase(BaseModel):
    patient_id: int
    substance: str
    reaction_description: Optional[str] = None
    severity: AllergySeverity = AllergySeverity.unknown


class AllergyCreate(AllergyBase):
    source: str = "manual_entry"


class AllergyRead(AllergyBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    source: str
    created_at: datetime
