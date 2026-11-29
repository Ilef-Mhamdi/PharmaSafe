from sqlalchemy import Boolean, Column, Integer, String

from app.database import Base
from app.models.mixins import TimestampMixin


class User(Base, TimestampMixin):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(150), nullable=False)
    email = Column(String(255), nullable=False, unique=True, index=True)
    hashed_password = Column(String(255), nullable=False)  # never store the plain password
    role = Column(String(30), nullable=False, default="pharmacist")  # pharmacist | researcher | administrator
    is_active = Column(Boolean, nullable=False, default=True)