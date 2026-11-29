from typing import Literal, Optional

from pydantic import BaseModel, Field


class ExtractRequest(BaseModel):
    text: str = Field(min_length=3, max_length=4000)


class ExtractedMedication(BaseModel):
    source_text: str  # the exact words in the input the model relied on
    name: str
    strength: Optional[str] = None
    dose: Optional[str] = None
    frequency: Optional[str] = None
    duration: Optional[str] = None
    route: Optional[str] = None
    # Verification done by OUR code, not by the model:
    grounded: bool  # the drug name really appears in the input text
    match_type: Literal["exact", "approximate", "none", "unavailable", "empty"]  # RxNorm lookup ofthe name
    recognised_as: list[str]  # ingredient names found in RxNorm
    confidence: Literal["high", "medium", "low"]
    needs_review: bool
    line: str  # ready-to-use text line for the reconciliation lists
    warning: Optional[str] = None  # why this line was downgraded (e.g. it sits in a suspicious sentence)


class ExtractResult(BaseModel):
    medications: list[ExtractedMedication]
    model: str
    warnings: list[str] = []  # whole-text warnings, e.g. a possible injected instruction
    limitations: list[str]


class ImageExtractResult(ExtractResult):
    """Result of reading a prescription photo. The transcript is a draft made by a vision model."""

    transcript: str  # raw transcript, to be compared by the pharmacist with the photo
    source: Literal["image"] = "image"