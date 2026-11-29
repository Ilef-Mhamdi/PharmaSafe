from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class SafetyCheckRequest(BaseModel):
    patient_id: int


class CheckedDrug(BaseModel):
    rxcui: str
    name: str


class CheckedMedication(BaseModel):
    medication_id: int
    name: str  # as entered
    match_type: str  # exact | approximate
    needs_review: bool
    drugs: list[CheckedDrug]


class UnresolvedItem(BaseModel):
    id: int
    name: str
    reason: str  # none | unavailable | empty


class InteractionAlert(BaseModel):
    severity: Literal["major", "moderate", "minor", "unknown"]
    drug_a: CheckedDrug
    drug_b: CheckedDrug
    medication_ids: list[int]
    source: str


class AllergyAlert(BaseModel):
    allergy_id: int
    substance: str  # as entered
    allergy_severity: str
    drug: CheckedDrug
    medication_ids: list[int]
    needs_review: bool


class SafetyCheckResult(BaseModel):
    patient_id: int
    checked_at: datetime
    medications: list[CheckedMedication]
    unresolved_medications: list[UnresolvedItem]
    unresolved_allergies: list[UnresolvedItem]
    interactions: list[InteractionAlert]
    allergy_alerts: list[AllergyAlert]
    limitations: list[str] = Field(default_factory=list)