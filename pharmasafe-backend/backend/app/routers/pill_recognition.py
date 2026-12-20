"""
Pill image recognition (cahier 6.1). The photo and its vector are never stored. Uploads are audit-logged by the
middleware (every non-GET request is). Pharmacists and administrators only (set in main.py).
"""
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.pill_image import PillReferenceImage
from app.schemas.pill_recognition import PillMatch, PillRecognitionStatus, PillSearchView
from app.services.pill_recognition import (
    MODEL_NAME,
    ModelUnavailable,
    PillImageInvalid,
    reference_count,
    search,
)

router = APIRouter(prefix="/pill-recognition", tags=["pill recognition"])

IMAGE_ROOT = Path("data/c3pi")
MAX_IMAGE_BYTES = 8 * 1024 * 1024  # 8 MB, as for prescription photos
ALLOWED_TYPES = ("image/jpeg", "image/png")

STATEMENT = (
    "Possible matches only, ranked by visual similarity. This is not an identification. "
    "Check the imprint, colour, shape and size against the reference image; pharmacist verification is required."
)
LIMITS = [
    "The score is a cosine similarity between image vectors. It is not a probability or a confidence.",
    "Only pills in the reference base can be proposed. A pill that is not in it will still get (wrong) matches.",
    "Different products can look the same (same tablet sold under several NDCs, generic look-alikes).",
    "Reference images come from the NLM C3PI archive (US products, up to 2018).",
    "Lighting, blur, background and the side of the pill photographed change the result.",
]
METHOD = (
    "Pill located by colour and edge contrast against the background, then a pretrained DINOv2 model "
    "(no training on these pills) computes an image vector, compared by cosine similarity with pgvector."
)
NOT_LOCALIZED = "The pill could not be located in the photo: the whole image was compared. A closer photo may help."


@router.get("/status", response_model=PillRecognitionStatus)
def status(db: Session = Depends(get_db)):
    return PillRecognitionStatus(model=MODEL_NAME, reference_count=reference_count(db), source="import:c3pi")


@router.post("/search", response_model=PillSearchView)
def search_photo(
    file: UploadFile = File(...),
    k: int = Query(5, ge=1, le=10),
    db: Session = Depends(get_db),
):
    if file.content_type not in ALLOWED_TYPES:
        raise HTTPException(status_code=415, detail="Only JPEG or PNG images are accepted.")
    raw = file.file.read(MAX_IMAGE_BYTES + 1)
    if len(raw) > MAX_IMAGE_BYTES:
        raise HTTPException(status_code=413, detail="Image is larger than 8 MB.")
    if not raw:
        raise HTTPException(status_code=400, detail="The uploaded file is empty.")
    try:
        found = search(db, raw, k=k)
    except PillImageInvalid as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except ModelUnavailable as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc

    matches = [
        PillMatch(
            reference_id=row.id, ndc11=row.ndc11, part=row.part, product_code=row.product_code, name=row.name,
            rxcui=row.rxcui, rxnorm_name=row.rxnorm_name, similarity=similarity,
            image_url=f"/pill-recognition/references/{row.id}/image",
        )
        for row, similarity in found["matches"]
    ]
    return PillSearchView(
        statement=STATEMENT, limits=LIMITS, method=METHOD, model=found["model"], status=found["status"],
        localized=found["localized"], localization_note=None if found["localized"] else NOT_LOCALIZED,
        reference_count=reference_count(db), matches=matches,
    )


@router.get("/references/{reference_id}/image")
def reference_image(reference_id: int, db: Session = Depends(get_db)):
    row = db.get(PillReferenceImage, reference_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Reference image not found")
    root = IMAGE_ROOT.resolve()
    path = (root / row.image_path).resolve()
    # The path comes from the database, but it is still checked to stay inside data/c3pi/.
    if not path.is_relative_to(root) or not path.is_file():
        raise HTTPException(status_code=404, detail="Reference image file is missing")
    return FileResponse(path, media_type="image/jpeg", headers={"Cache-Control": "private, max-age=86400"})
