from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas.extraction import ExtractRequest, ExtractResult, ImageExtractResult
from app.services.extraction import LLMError, LLMNotConfigured, extract_medications
from app.services.image_extraction import extract_from_image
from app.services.vision import ImageInvalid, VisionRejected

router = APIRouter(prefix="/extraction", tags=["extraction"])

MAX_IMAGE_BYTES = 8 * 1024 * 1024  # 8 MB
ALLOWED_TYPES = ("image/jpeg", "image/png")


@router.post("/medications", response_model=ExtractResult)
def extract(payload: ExtractRequest, db: Session = Depends(get_db)):
    """Turns free-text prescription/discharge text into a draft medication list. Needs human review."""
    try:
        return extract_medications(db, payload.text)
    except LLMNotConfigured as exc:
        raise HTTPException(status_code=503, detail="AI extraction is not configured: set LLM_API_KEY in .env") from exc
    except LLMError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc


@router.post("/image", response_model=ImageExtractResult)
def extract_from_photo(file: UploadFile = File(...), db: Session = Depends(get_db)):
    """Reads a prescription photo (JPEG/PNG). Draft only: every line is low confidence and must be
    checked against the photo. The image and the transcript are not stored."""
    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(status_code=415, detail="Only JPEG or PNG images are accepted.")
    raw = file.file.read(MAX_IMAGE_BYTES + 1)
    if len(raw) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Image is larger than 8 MB.")
    if not raw:
        raise HTTPException(status_code=400, detail="The uploaded file is empty.")
    try:
        return extract_from_image(db, raw)
    except ImageInvalid as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except VisionRejected as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except LLMNotConfigured as exc:
        raise HTTPException(status_code=503, detail="AI extraction is not configured: set LLM_API_KEY in .env") from exc
    except LLMError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc