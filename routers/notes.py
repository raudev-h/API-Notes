from uuid import UUID

from fastapi import APIRouter, status, Depends
from core import dependencies
from services import note_service
from schemas import NoteCreate, NoteResponse, NoteUpdate
from typing import Annotated
from core.database import get_db
from models import User
from sqlalchemy.ext.asyncio import AsyncSession

router = APIRouter(prefix="/notes", tags=["notes"])

@router.get("/", response_model=list[NoteResponse])
async def get_notes(current_user:Annotated[User, Depends(dependencies.get_current_user)], db:AsyncSession = Depends(get_db)):
    return await note_service.get_user_notes(db, current_user.id)

@router.get("/{note_id}", response_model=NoteResponse)
async def get_note(current_user:Annotated[User, Depends(dependencies.get_current_user)], note_id:UUID,db:AsyncSession = Depends(get_db)):
    return await note_service.get_note(db, current_user.id, note_id)

@router.post("/", response_model=NoteResponse, status_code=status.HTTP_201_CREATED)
async def create_note(current_user:Annotated[User, Depends(dependencies.get_current_user)], data:NoteCreate, db:AsyncSession = Depends(get_db)):
    return await note_service.create_note(db, data, current_user.id)

@router.patch("/{note_id}", response_model=NoteResponse)
async def update_note(current_user:Annotated[User, Depends(dependencies.get_current_user)], note_id:UUID, data:NoteUpdate, db:AsyncSession = Depends(get_db)):
    return await note_service.update_note(db, data, current_user.id, note_id)

@router.delete("/{note_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_note(current_user:Annotated[User, Depends(dependencies.get_current_user)], note_id:UUID,db:AsyncSession = Depends(get_db)):
    return await note_service.delete_note(db, current_user.id, note_id)
