from sqlalchemy import Column, Date, DateTime, ForeignKey, Integer, String, Text, UniqueConstraint

from app.database import Base
from app.models.mixins import ProvenanceMixin, TimestampMixin, utcnow


class DrugLabel(Base, TimestampMixin, ProvenanceMixin):
    """
    One section of an official drug label (DailyMed SPL) kept for one ingredient.
    The text is retrieved evidence, shown as published: it is not a rule or a model output.
    """

    __tablename__ = "drug_labels"
    __table_args__ = (UniqueConstraint("drug_id", "position", name="uq_drug_label_drug_position"),)

    id = Column(Integer, primary_key=True, index=True)
    drug_id = Column(Integer, ForeignKey("drugs.id", ondelete="CASCADE"), nullable=False)
    set_id = Column(String(64), nullable=False)
    version = Column(Integer, nullable=False)
    effective_time = Column(Date, nullable=True)
    label_title = Column(String(500), nullable=False)
    label_type = Column(String(64), nullable=False)  # prescription or over-the-counter
    match_method = Column(String(16), nullable=False)  # "rxcui" | "name"
    position = Column(Integer, nullable=False)  # order of the section in the label
    section_code = Column(String(16), nullable=False)  # LOINC
    section_title = Column(Text, nullable=True)
    text = Column(Text, nullable=False)
    retrieved_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)