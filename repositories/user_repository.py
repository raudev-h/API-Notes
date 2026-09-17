from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from models import User
from uuid import UUID

async def get_all(db:AsyncSession) -> list[User]:
    result = await db.execute(select(User))
    return list(result.scalars().all())

async def get_by_email(db:AsyncSession, email:str) -> User | None:
    result = await db.execute(select(User).where(User.email == email))
    return result.scalar_one_or_none()

async def get_by_id(db:AsyncSession, id:UUID) -> User | None:
    result = await db.execute(select(User).where(User.id == id))
    return result.scalar_one_or_none()

async def  create(db:AsyncSession, user:User) -> User:
    db.add(user)
    await db.flush()
    await db.refresh(user)

    return user

async def update_user(db:AsyncSession, user:User) -> User:
    await db.flush()
    await db.refresh(user)

    return user