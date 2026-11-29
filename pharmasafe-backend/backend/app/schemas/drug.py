from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class DrugRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    rxcui: str
    name: str
    tty: str


class NormalizeRequest(BaseModel):
    term: str = Field(min_length=2, max_length=255)


class NormalizeResult(BaseModel):
    query: str
    match_type: Literal["exact", "approximate", "none"]
    # True whenever a human should double-check the match (anything but "exact").
    needs_review: bool
    drugs: list[DrugRead]