from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field
from typing import Annotated

class NoteCreate(BaseModel):
    title: str = Field(min_length=1)
    content: str = Field(min_length=1)

class NoteUpdate(BaseModel):
    title: Annotated[str | None, Field(min_length=1)] = None
    content: Annotated[str | None, Field(min_length=1)] = None

class NoteResponse(BaseModel):
    id:UUID
    title:str
    content:str
    created_at:datetime
    updated_at:datetime

    model_config = {"from_attributes":True}