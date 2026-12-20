from typing import Literal

from pydantic import BaseModel


class PillMatch(BaseModel):
    reference_id: int
    ndc11: str
    part: int
    product_code: str
    name: str  # description given by C3PI
    rxcui: str | None  # RxNorm concept of the NDC (RxNav); None when RxNav does not know the NDC
    rxnorm_name: str | None
    similarity: float  # cosine similarity of the image vectors; NOT a probability and NOT a confidence
    image_url: str


class PillSearchView(BaseModel):
    statement: str
    limits: list[str]
    evidence_type: str = "model_prediction"
    method: str
    model: str
    status: Literal["ok", "no_reference_base"]
    localized: bool
    localization_note: str | None
    reference_count: int
    matches: list[PillMatch]


class PillRecognitionStatus(BaseModel):
    model: str
    reference_count: int
    source: str
