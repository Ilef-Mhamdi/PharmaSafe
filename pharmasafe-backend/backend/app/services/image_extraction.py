"""Prescription photo -> transcript -> the SAME extraction pipeline as text.

Everything that comes from a photo is forced to low confidence and needs_review=True.
Reason (measured): the vision model can invent plausible, real drug names and doses on
unreadable handwriting, and grounding / RxNorm checks cannot catch that.
"""
from sqlalchemy.orm import Session

from app.core.config import settings
from app.schemas.extraction import ExtractResult, ImageExtractResult
from app.services.extraction import extract_medications
from app.services.vision import transcribe_image

IMAGE_LINE_WARNING = (
    "Read from a photo by an AI model, which may misread or invent words. "
    "Check this line against the photo before using it."
)
IMAGE_BATCH_WARNING = (
    "These lines come from a photo, not from typed text. Compare every line with the photo; "
    "nothing here is confirmed."
)
IMAGE_LIMITATION = (
    "Photo reading is a draft: the vision model can miss lines, repeat parts of the page, or "
    "replace unreadable words with plausible drug names and doses without saying so."
)


def extract_from_image(db: Session, raw: bytes) -> ImageExtractResult:
    transcript = transcribe_image(raw)
    # extract_medications is not changed; validate its result whatever form it returns.
    base = ExtractResult.model_validate(extract_medications(db, transcript))

    medications = []
    for med in base.medications:
        data = med.model_dump()
        data["confidence"] = "low"
        data["needs_review"] = True
        previous = data.get("warning")
        data["warning"] = IMAGE_LINE_WARNING if not previous else f"{previous} | {IMAGE_LINE_WARNING}"
        medications.append(data)

    return ImageExtractResult(
        medications=medications,
        model=f"{settings.llm_vision_model} (photo) + {base.model} (extraction)",
        warnings=[IMAGE_BATCH_WARNING, *base.warnings],
        limitations=[*base.limitations, IMAGE_LIMITATION],
        transcript=transcript,
    )