"""
Pill image recognition (cahier 6.1): image -> vector -> closest reference images.

The vector comes from a PRETRAINED vision model (DINOv2 small, Meta AI, Apache-2.0), used as it is: no
training on C3PI. The answer is a list of POSSIBLE matches ranked by cosine similarity. It is never an
identification: the imprint, colour and shape must be checked by the pharmacist against the reference image.

The model is loaded on first use (about 90 MB, downloaded once into the Hugging Face cache) and kept in memory.
"""
import io
import threading
from dataclasses import dataclass

from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.pill_image import PillReferenceImage

MODEL_NAME = "facebook/dinov2-small"
MAX_PIXELS = 40_000_000  # same limit as the prescription photos


class PillImageInvalid(Exception):
    """The uploaded bytes are not a usable JPEG/PNG image."""


class ModelUnavailable(Exception):
    """torch/transformers are not installed or the model could not be loaded."""


@dataclass
class Embedder:
    name: str
    processor: object
    model: object


_embedder: Embedder | None = None
_lock = threading.Lock()


def get_embedder() -> Embedder:
    global _embedder
    if _embedder is None:
        with _lock:
            if _embedder is None:
                try:
                    from transformers import AutoImageProcessor, AutoModel

                    processor = AutoImageProcessor.from_pretrained(MODEL_NAME)
                    model = AutoModel.from_pretrained(MODEL_NAME).eval()
                except Exception as exc:  # missing package, no network on first run, corrupt cache...
                    raise ModelUnavailable(f"The image model could not be loaded: {type(exc).__name__}") from exc
                _embedder = Embedder(MODEL_NAME, processor, model)
    return _embedder


def embed(images: list[Image.Image]) -> list[list[float]]:
    """One L2-normalised vector per image (the model's CLS output)."""
    embedder = get_embedder()  # raises ModelUnavailable when torch/transformers are missing
    import torch

    inputs = embedder.processor(images=[im.convert("RGB") for im in images], return_tensors="pt")
    with torch.inference_mode():
        output = embedder.model(**inputs)
    vectors = torch.nn.functional.normalize(output.pooler_output, dim=1)
    return vectors.tolist()


def read_image(raw: bytes) -> Image.Image:
    """Checks the real file content (not the filename) and returns an upright RGB image."""
    try:
        with Image.open(io.BytesIO(raw)) as img:
            if img.format not in ("JPEG", "PNG"):
                raise PillImageInvalid("Only JPEG or PNG images are accepted.")
            if img.width * img.height > MAX_PIXELS:
                raise PillImageInvalid("Image is too large (too many pixels).")
            return ImageOps.exif_transpose(img).convert("RGB")
    except PillImageInvalid:
        raise
    except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError) as exc:
        raise PillImageInvalid("The file is not a readable image.") from exc


def reference_count(db: Session, model: str = MODEL_NAME) -> int:
    return db.query(func.count(PillReferenceImage.id)).filter(PillReferenceImage.model == model).scalar()


def nearest(db: Session, vector: list[float], k: int, model: str = MODEL_NAME) -> list[tuple[PillReferenceImage, float]]:
    """The k closest reference images (cosine similarity, pgvector `<=>`), best first."""
    distance = PillReferenceImage.embedding.cosine_distance(vector)
    rows = (
        db.query(PillReferenceImage, distance.label("distance"))
        .filter(PillReferenceImage.model == model)
        .order_by(distance, PillReferenceImage.id)
        .limit(k)
        .all()
    )
    return [(row, round(1.0 - float(dist), 4)) for row, dist in rows]


def search(db: Session, raw: bytes, k: int = 5) -> dict:
    """
    Runs the whole pipeline on an uploaded photo. Returns the localisation result and the possible matches.
    Nothing is stored: neither the photo nor the vector.
    """
    try:
        # Imported here, not at the top: without OpenCV/numpy the rest of the API must still start.
        from app.services.pill_preprocess import prepare_query
    except ImportError as exc:
        raise ModelUnavailable("Image processing libraries (OpenCV, numpy) are not installed.") from exc
    image = read_image(raw)
    prepared = prepare_query(image)
    if reference_count(db) == 0:
        return {"status": "no_reference_base", "localized": prepared.localized, "model": MODEL_NAME, "matches": []}
    vector = embed([prepared.image])[0]
    return {
        "status": "ok",
        "localized": prepared.localized,
        "model": MODEL_NAME,
        "matches": nearest(db, vector, k),
    }
