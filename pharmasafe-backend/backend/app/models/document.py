from sqlalchemy import Column, ForeignKey, Integer, String

from app.database import Base
from app.models.mixins import ProvenanceMixin, TimestampMixin


class Document(Base, TimestampMixin, ProvenanceMixin):
    """Metadata of an uploaded file (prescription or medication image). The file itself lives in object storage."""

    __tablename__ = "documents"

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id", ondelete="SET NULL"), nullable=True, index=True)
    uploaded_by = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    kind = Column(String(40), nullable=False)  # prescription_image | medication_image | label
    filename = Column(String(255), nullable=True)
    content_type = Column(String(100), nullable=True)
    storage_path = Column(String(500), nullable=True)
    sha256 = Column(String(64), nullable=True, index=True)
    size_bytes = Column(Integer, nullable=True)