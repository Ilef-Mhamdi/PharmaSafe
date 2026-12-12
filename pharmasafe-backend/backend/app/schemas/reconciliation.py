from typing import Literal, Optional

from pydantic import BaseModel, Field

from app.schemas.safety import CheckedDrug, InteractionAlert


class ReconcileLine(BaseModel):
    # Free text exactly as written, e.g. "Warfarin 5 mg once daily".
    text: str = Field(min_length=1, max_length=255)


class ReconcileRequest(BaseModel):
    list_a: list[ReconcileLine]  # earlier list (e.g. home medications)
    list_b: list[ReconcileLine]  # later list (e.g. discharge / new prescription)
    label_a: str = "List A"
    label_b: str = "List B"
    patient_id: Optional[int] = None  # when given, the result is saved and can raise alerts


Status = Literal["continued", "dose_changed", "omitted", "added"]


class ReconcileItem(BaseModel):
    status: Status
    drug: CheckedDrug
    text_a: Optional[str] = None
    text_b: Optional[str] = None
    needs_review: bool = False  # a name was only an approximate match
    note: Optional[str] = None


class ReconcileUnresolved(BaseModel):
    text: str
    list: Literal["A", "B"]
    reason: str


class ReconcileDuplicate(BaseModel):
    # Two or more lines of the SAME list that map to the same active ingredient.
    list: Literal["A", "B"]
    drug: CheckedDrug
    lines: list[str]
    needs_review: bool = False  # at least one of the names was only an approximate match
    note: Optional[str] = None


class ReconcileResult(BaseModel):
    label_a: str
    label_b: str
    items: list[ReconcileItem]
    unresolved: list[ReconcileUnresolved]
    duplicates: list[ReconcileDuplicate] = []
    interactions_in_b: list[InteractionAlert]
    summary: dict[str, int]
    limitations: list[str]


class CurrentListLine(BaseModel):
    medication_id: int
    text: str


class CurrentListResult(BaseModel):
    patient_id: int
    lines: list[CurrentListLine]
