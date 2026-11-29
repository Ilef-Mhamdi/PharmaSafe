from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class BrandCreate(BaseModel):
    display_name: str = Field(min_length=2, max_length=255)
    # Ingredients RxNorm knows, separated by ";"  e.g. "amoxicillin;clavulanate"
    ingredients: str = Field(min_length=2, max_length=500)
    notes: Optional[str] = None


class BrandRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    brand: str
    display_name: str
    ingredients: str
    source: str
    notes: Optional[str] = None


class BrandCheck(BaseModel):
    """Result of checking that every ingredient of a brand is known to RxNorm."""
    ok: bool
    resolved: list[str]
    unresolved: list[str]