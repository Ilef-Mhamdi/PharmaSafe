"""
Pill image recognition (cahier 6.1): the reference image base.

One row per reference image and embedding model. The image comes from the C3PI archive (NLM); the vector is
computed by a pretrained vision model (a MODEL PREDICTION input, not a fact). `rxcui` is filled only when
RxNav links the NDC to a concept; it is never guessed.
"""
from pgvector.sqlalchemy import Vector
from sqlalchemy import Column, Integer, String, UniqueConstraint

from app.database import Base
from app.models.mixins import ProvenanceMixin, TimestampMixin


class PillReferenceImage(Base, TimestampMixin, ProvenanceMixin):
    __tablename__ = "pill_reference_images"
    __table_args__ = (UniqueConstraint("c3pi_path", "model", name="uq_pill_reference_path_model"),)

    id = Column(Integer, primary_key=True, index=True)
    ndc11 = Column(String(11), nullable=False, index=True)  # National Drug Code, 11-digit normalised
    part = Column(Integer, nullable=False, default=1)  # part number in multi-part products (kits)
    product_code = Column(String(9), nullable=False, index=True)  # NDC labeler + product (package removed)
    name = Column(String(255), nullable=False)  # description given by C3PI
    rxcui = Column(String(32), nullable=True, index=True)  # RxNorm concept of the NDC, from RxNav
    rxnorm_name = Column(String(500), nullable=True)
    image_path = Column(String(300), nullable=False)  # local copy, relative to data/c3pi/
    c3pi_path = Column(String(300), nullable=False)  # path in the NLM archive, for traceability
    model = Column(String(64), nullable=False, index=True)  # e.g. "facebook/dinov2-small"
    # No fixed dimension, as for the profile vectors: all rows of one model have the same length.
    embedding = Column(Vector(384), nullable=False)