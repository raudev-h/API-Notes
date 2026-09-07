from fastapi import Depends
from fastapi.security import OAuth2PasswordBearer
from core.database import get_db
from sqlalchemy.ext.asyncio import AsyncSession
from .security import decode_token
from repositories import user_repository
from models import User
from typing import Annotated
from core.exceptions import UnauthorizedException
from uuid import UUID

oauth_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")

async def get_current_user(token: Annotated[str, Depends(oauth_scheme)], db:AsyncSession = Depends(get_db)) -> User:
    payload = decode_token(token)
    user_id = payload.get("sub")

    if user_id is None:
        raise UnauthorizedException("Could not validate credentials")

    user = await user_repository.get_by_id(db, UUID(user_id))
    if not user:
        raise UnauthorizedException("Could not validate credentials")

    return user
