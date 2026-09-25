from sqlalchemy import select, delete
from sqlalchemy.ext.asyncio import AsyncSession
from models import Note
from uuid import UUID

async def get_all_by_user(db:AsyncSession, user_id:UUID) -> list[Note]:
    result = await db.execute(select(Note).where(Note.user_id == user_id))
    return list(result.scalars().all())

async def get_by_id_and_user(db:AsyncSession, note_id:UUID, user_id:UUID) -> Note | None:
    result = await db.execute(select(Note).where(Note.id == note_id, Note.user_id == user_id))
    return result.scalar_one_or_none()

async def create_note(db:AsyncSession, note:Note) -> Note:
    db.add(note)
    await db.flush()
    await db.refresh(note)

    return note

async def update_note(db:AsyncSession, note:Note) -> Note:
    await db.flush()
    await db.refresh(note)

    return note

async def delete_note(db:AsyncSession, note_id:UUID, user_id:UUID) -> None:
    await db.execute(delete(Note).where(Note.id == note_id, Note.user_id == user_id))