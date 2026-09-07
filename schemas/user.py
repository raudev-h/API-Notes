from datetime import datetime

from pydantic import BaseModel, EmailStr, model_validator, field_validator, Field
from typing import Annotated
from uuid import UUID

class UserCreate(BaseModel):
    name:str = Field(min_length=2)
    password:str
    confirm_password:str
    email:EmailStr

    @field_validator("password")
    @classmethod
    def validate_password(cls, value):
        if len(value) < 8:
            raise ValueError("password most have 8 characters")
        return value

    @model_validator(mode="after")
    def password_match(self):
        if self.password != self.confirm_password:
            raise ValueError("passwords do not match")
        return self

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value:EmailStr):
        return value.lower()

class UserUpdateProfile(BaseModel):
    name: Annotated[str | None, Field(min_length=2)] = None
    email: EmailStr | None = None

class UserLogin(BaseModel):
    email:EmailStr
    password:str

class UserResponse(BaseModel):
    id: UUID
    name:str
    email:EmailStr
    is_active:bool
    created_at:datetime
    updated_at:datetime

    model_config = {"from_attributes":True}
