from sqlalchemy import Column, Date, Integer, String, Text

from app.database import Base
from app.models.mixins import TimestampMixin


class Source(Base, TimestampMixin):
    """Registry of every external data source, with its licence (cahier sections 7 and 10)."""

    __tablename__ = "sources"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(64), nullable=False, unique=True, index=True)  # e.g. "import:synthea", "ddinter"
    description = Column(Text, nullable=True)
    url = Column(String(300), nullable=True)
    licence = Column(String(200), nullable=True)
    retrieved_on = Column(Date, nullable=True)
    notes = Column(Text, nullable=True)