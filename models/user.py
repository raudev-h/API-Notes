from sqlalchemy import String, Boolean
from sqlalchemy.orm import Mapped, mapped_column
from models.base_entity import BaseEntity

class User(BaseEntity):
    __tablename__ = "users"
    __table_args__ = {"schema":"notes"}

    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password: Mapped[str] = mapped_column(String(255))
    name: Mapped[str] = mapped_column(String(100))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)