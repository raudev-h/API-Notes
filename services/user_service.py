from repositories import user_repository
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic import EmailStr
from uuid import UUID
from core.exceptions import NotFoundException, ConflictException
from models import User
from schemas import UserUpdateProfile

async def get_all_users(db:AsyncSession) -> list[User]:
    return await user_repository.get_all(db)

async def get_by_email(db:AsyncSession, email:EmailStr) -> User:
    user = await user_repository.get_by_email(db, email)
    if not user:
        raise NotFoundException("User not found")
    return user

async def get_user_by_id(db:AsyncSession, id:UUID):
    user = await user_repository.get_by_id(db, id)
    if not user:
        raise NotFoundException("User not found")
    return user

async def user_update_profile(db:AsyncSession, id:UUID, data:UserUpdateProfile) -> User:
    user = await get_user_by_id(db, id)
    updated_data = data.model_dump(exclude_unset=True)

    if not updated_data:
        return user
    
    if data.email:
        await _check_existing_email(db, data.email, id)

    for field, value in updated_data.items():
        setattr(user, field, value)

    user = await user_repository.update_user(db, user)

    return user

async def _check_existing_email(db:AsyncSession, email:EmailStr, id:UUID):
    existing_user = await user_repository.get_by_email(db, email,)
    if existing_user is not None and existing_user.id != id:
        raise ConflictException("This email already exist")