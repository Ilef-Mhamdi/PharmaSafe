from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Float, String


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class TimestampMixin:
    """
    Every important entity in PharmaSafe carries timestamps so that
    changes are auditable, per the project's traceability requirement.
    """

    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class ProvenanceMixin:
    """
    Tracks where a piece of data came from (manual entry, OCR extraction,
    an import job, etc.) and how confident the system is in it.
    This is what lets the UI distinguish deterministic facts from
    AI-extracted or AI-inferred ones — never silently merge the two.
    """

    # e.g. "manual_entry", "ocr_extraction", "import:synthea", "import:rxnorm"
    source = Column(String(64), nullable=False, default="manual_entry")
    # 0.0-1.0 confidence score when the value came from an AI extraction step;
    # left null for manually entered / deterministic data.
    confidence = Column(Float, nullable=True)
