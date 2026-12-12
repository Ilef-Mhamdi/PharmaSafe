from sqlalchemy import Column, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import relationship

from app.database import Base
from app.models.mixins import TimestampMixin


class Drug(Base, TimestampMixin):
    """
    A drug *ingredient* identified by its RxNorm id (RxCUI).
    We normalize everything (brands, strengths, forms) down to ingredients,
    because that is the level at which interactions and allergies are checked.
    """

    __tablename__ = "drugs"

    id = Column(Integer, primary_key=True, index=True)
    rxcui = Column(String(20), nullable=False, unique=True, index=True)
    name = Column(String(255), nullable=False)
    tty = Column(String(10), nullable=False)  # RxNorm term type, "IN" = ingredient
    source = Column(String(64), nullable=False, default="import:rxnorm", server_default="import:rxnorm")
    synonyms = relationship("DrugSynonym", back_populates="drug", cascade="all, delete-orphan")


class DrugSynonym(Base):
    """
    A text a user (or a prescription) wrote -> the drug it resolved to.
    Doubles as a cache so each name is only sent to RxNav once.
    One text can point to several drugs (e.g. a combination brand name).
    """

    __tablename__ = "drug_synonyms"
    __table_args__ = (UniqueConstraint("term", "drug_id", name="uq_drug_synonym_term_drug"),)

    id = Column(Integer, primary_key=True, index=True)
    term = Column(String(255), nullable=False, index=True)  # lowercased, trimmed
    drug_id = Column(Integer, ForeignKey("drugs.id", ondelete="CASCADE"), nullable=False, index=True)
    match_type = Column(String(20), nullable=False)  # "exact" | "approximate"

    drug = relationship("Drug", back_populates="synonyms")