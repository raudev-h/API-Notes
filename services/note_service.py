from repositories import note_repository
from sqlalchemy.ext.asyncio import AsyncSession
from uuid import UUID
from core import NotFoundException
from models import Note
from schemas import NoteCreate, NoteUpdate


async def get_user_notes(db: AsyncSession, user_id: UUID) -> list[Note]:
    result = await note_repository.get_all_by_user(db, user_id)

    return result


async def get_note(db: AsyncSession, user_id: UUID, note_id: UUID) -> Note:
    result = await note_repository.get_by_id_and_user(
        db, note_id=note_id, user_id=user_id
    )

    if not result:
        raise NotFoundException("note not found")

    return result


async def create_note(db: AsyncSession, data: NoteCreate, user_id: UUID) -> Note:
    note = await note_repository.create_note(
        db, Note(title=data.title, content=data.content, user_id=user_id)
    )

    return note


async def update_note(db:AsyncSession, data: NoteUpdate, user_id:UUID, note_id:UUID) -> Note:
    note = await get_note(db, user_id, note_id)
    updated_data = data.model_dump(exclude_unset=True)

    if not updated_data:
        return note

    for field, value in updated_data.items():
        setattr(note, field, value)

    note = await note_repository.update_note(db, note)

    return note


async def delete_note(db:AsyncSession, user_id:UUID, note_id:UUID) -> None:
    await get_note(db, user_id, note_id)
    await note_repository.delete_note(db=db, note_id=note_id, user_id=user_id)
