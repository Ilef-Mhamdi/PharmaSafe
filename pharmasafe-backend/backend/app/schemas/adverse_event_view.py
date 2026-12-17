from datetime import datetime

from pydantic import BaseModel


class ReactionCount(BaseModel):
    term: str
    report_count: int | None


class IngredientReactions(BaseModel):
    name: str
    drug_id: int | None
    approximate_name_match: bool
    # Provenance of the imported rows; all None when nothing is stored for this ingredient.
    source: str | None = None
    retrieved_at: datetime | None = None
    query_note: str | None = None
    reactions: list[ReactionCount] = []


class MedicationReactions(BaseModel):
    medication_id: int
    medication_name: str
    ingredients: list[IngredientReactions]


class ReportedNotice(BaseModel):
    """Sent with every answer so that no screen can show counts without their limits."""

    statement: str
    limits: list[str]
    evidence_type: str = "retrieved_evidence"


class DrugReactionsView(ReportedNotice):
    ingredient: IngredientReactions


class MedicationReactionsView(ReportedNotice):
    medication: MedicationReactions


class PatientReactionsView(ReportedNotice):
    patient_id: int
    medications: list[MedicationReactions]
