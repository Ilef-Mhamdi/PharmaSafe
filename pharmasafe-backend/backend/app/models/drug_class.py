from sqlalchemy import Column, ForeignKey, Integer, String, UniqueConstraint

from app.database import Base
from app.models.mixins import TimestampMixin


class DrugClass(Base, TimestampMixin):
    """A therapeutic / pharmacologic class (e.g. from RxClass). Filled in Phase B."""

    __tablename__ = "drug_classes"
    __table_args__ = (UniqueConstraint("source", "source_class_id", name="uq_drug_class_source_id"),)

    id = Column(Integer, primary_key=True, index=True)
    source = Column(String(64), nullable=False)
    source_class_id = Column(String(64), nullable=False)
    name = Column(String(255), nullable=False, index=True)
    class_type = Column(String(40), nullable=True)  # e.g. "EPC", "ATC"


class DrugClassMember(Base, TimestampMixin):
    """Links an ingredient (drugs) to a class, with the source of that relation."""

    __tablename__ = "drug_class_members"

    drug_id = Column(Integer, ForeignKey("drugs.id", ondelete="CASCADE"), primary_key=True)
    drug_class_id = Column(Integer, ForeignKey("drug_classes.id", ondelete="CASCADE"), primary_key=True)
    source = Column(String(64), nullable=False)