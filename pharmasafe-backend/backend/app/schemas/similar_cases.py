from datetime import datetime
from typing import Literal

from pydantic import BaseModel


class SimilarCase(BaseModel):
    case_patient_id: int
    sex: str | None
    age_years: int | None
    similarity: float  # cosine similarity in [0, 1]; NOT a probability and NOT a confidence
    shared_ingredients: list[str]
    only_in_case: list[str]
    only_in_patient: list[str]
    shared_classes: list[str]  # empty for the "ingredients" variant
    computed_at: datetime  # when the case's stored vector was computed


class SimilarCasesView(BaseModel):
    statement: str
    limits: list[str]
    evidence_type: str = "vector_similarity"
    method: str
    patient_id: int
    variant: Literal["ingredients", "ingredients_classes"]
    vocabulary_version: int | None
    status: Literal["ok", "no_case_base", "empty_profile"]
    query_ingredients: list[str]
    not_in_vocabulary: list[str]
    ingredients_without_rxnorm_link: int
    matches: list[SimilarCase]
