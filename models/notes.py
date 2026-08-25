from sqlalchemy import String, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column
from models.base_entity import BaseEntity
from uuid import UUID

class Note(BaseEntity):
    __tablename__ = "notes"
    __table_args__ = {"schema":"notes"}

    title: Mapped[str] = mapped_column(String(225))
    content: Mapped[str] = mapped_column(String(500))
    user_id: Mapped[UUID] = mapped_column(ForeignKey("notes.users.id"))