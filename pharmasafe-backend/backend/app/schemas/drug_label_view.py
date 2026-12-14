from datetime import date, datetime

from pydantic import BaseModel


class LabelSection(BaseModel):
    code: str  # LOINC
    title: str
    text: str


class LabelInfo(BaseModel):
    title: str
    label_type: str
    match_method: str
    version: int
    effective_date: date | None
    retrieved_at: datetime
    source: str
    url: str
    sections: list[LabelSection]


class IngredientLabel(BaseModel):
    name: str
    drug_id: int | None
    approximate_name_match: bool
    label: LabelInfo | None


class MedicationLabels(BaseModel):
    medication_id: int
    medication_name: str
    is_combination: bool
    disclaimer: str
    ingredients: list[IngredientLabel]
