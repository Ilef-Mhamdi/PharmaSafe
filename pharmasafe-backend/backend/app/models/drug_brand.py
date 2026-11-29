from sqlalchemy import Column, Integer, String, Text

from app.database import Base
from app.models.mixins import TimestampMixin


class DrugBrand(Base, TimestampMixin):
    """
    Local brand name -> active ingredient(s), for brands RxNorm (a US database) does not know,
    e.g. French and Tunisian brands such as Doliprane. Checked BEFORE RxNorm.
    Entries must be verified by a pharmacist before real use.
    """

    __tablename__ = "drug_brands"

    id = Column(Integer, primary_key=True, index=True)
    brand = Column(String(255), nullable=False, unique=True, index=True)  # normalised: lowercase, no accents
    display_name = Column(String(255), nullable=False)  # as it should be shown ("Doliprane")
    # One or more ingredients separated by ";" — each must be a name RxNorm knows (e.g. "amoxicillin;clavulanate").
    ingredients = Column(Text, nullable=False)
    source = Column(String(50), nullable=False, default="local_mapping")
    notes = Column(Text, nullable=True)