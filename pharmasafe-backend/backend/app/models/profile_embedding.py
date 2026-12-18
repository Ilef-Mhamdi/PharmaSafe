"""
Phase D (cahier 6.8): similar-case search over medication profiles.

A profile is a bag of ingredients: one slot per ingredient (variant "ingredients") and, for the second
variant, one extra slot per drug class ("ingredients_classes"). A slot is 1 if the patient ever had that
ingredient (or an ingredient of that class), otherwise 0. This is NOT a neural embedding.
Nothing here is a diagnosis: it only supports retrieval of similar profiles.
"""
from pgvector.sqlalchemy import Vector
from sqlalchemy import CheckConstraint, Column, DateTime, ForeignKey, Integer, String, UniqueConstraint

from app.database import Base
from app.models.mixins import ProvenanceMixin, TimestampMixin, utcnow


class ProfileVocabulary(Base, TimestampMixin):
    """
    The list of slots of a vector, for one vocabulary version. `position` is the index in the vector.
    A new build of the case base gets a new `version`; old versions are kept so old vectors stay readable.
    """

    __tablename__ = "profile_vocabulary"
    __table_args__ = (
        UniqueConstraint("version", "position", name="uq_profile_vocab_version_position"),
        CheckConstraint(
            "(kind = 'ingredient' AND drug_id IS NOT NULL AND drug_class_id IS NULL) OR "
            "(kind = 'class' AND drug_class_id IS NOT NULL AND drug_id IS NULL)",
            name="ck_profile_vocab_kind_matches_reference",
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    version = Column(Integer, nullable=False, index=True)
    position = Column(Integer, nullable=False)
    kind = Column(String(12), nullable=False)  # "ingredient" | "class"
    drug_id = Column(Integer, ForeignKey("drugs.id"), nullable=True)
    drug_class_id = Column(Integer, ForeignKey("drug_classes.id"), nullable=True)
    label = Column(String(255), nullable=False)  # ingredient or class name, kept for readability


class PatientProfileEmbedding(Base, TimestampMixin, ProvenanceMixin):
    """
    The stored vector of one patient for one variant and one vocabulary version.
    `source` says how it was computed. `confidence` stays empty: a similarity score is not a confidence.
    """

    __tablename__ = "patient_profile_embeddings"
    __table_args__ = (
        UniqueConstraint("patient_id", "variant", "vocabulary_version", name="uq_profile_embedding_patient_variant_version"),
    )

    id = Column(Integer, primary_key=True, index=True)
    patient_id = Column(Integer, ForeignKey("patients.id", ondelete="CASCADE"), nullable=False, index=True)
    variant = Column(String(32), nullable=False, index=True)  # "ingredients" | "ingredients_classes"
    vocabulary_version = Column(Integer, nullable=False, index=True)
    # No fixed dimension: all vectors of one (variant, version) have the same length.
    embedding = Column(Vector(), nullable=False)
    n_items = Column(Integer, nullable=False)  # number of slots set to 1
    computed_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)