from sqlalchemy import Column, ForeignKey, Integer, String, UniqueConstraint

from app.database import Base
from app.models.mixins import TimestampMixin


class DrugInteraction(Base, TimestampMixin):
    """
    A known interaction between two drugs, loaded from a public dataset (DDInter).
    Each pair is stored once, with the two sides in a fixed order (see import script).
    drug_a_id / drug_b_id link to our RxNorm-based `drugs` table once the names have
    been resolved; until then the source names are what we have.
    """

    __tablename__ = "drug_interactions"
    __table_args__ = (UniqueConstraint("source", "source_id_a", "source_id_b", name="uq_interaction_pair"),)

    id = Column(Integer, primary_key=True, index=True)
    source = Column(String(30), nullable=False, default="ddinter")
    source_id_a = Column(String(30), nullable=False)
    source_id_b = Column(String(30), nullable=False)
    drug_a_name = Column(String(255), nullable=False, index=True)  # lowercased
    drug_b_name = Column(String(255), nullable=False, index=True)  # lowercased
    severity = Column(String(20), nullable=False)  # major | moderate | minor | unknown

    drug_a_id = Column(Integer, ForeignKey("drugs.id", ondelete="SET NULL"), nullable=True, index=True)
    drug_b_id = Column(Integer, ForeignKey("drugs.id", ondelete="SET NULL"), nullable=True, index=True)