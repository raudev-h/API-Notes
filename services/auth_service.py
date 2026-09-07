from sqlalchemy.ext.asyncio import AsyncSession
from repositories import user_repository
from models import User
from core import security
from core.exceptions import UnauthorizedException, ConflictException
from schemas import Token, UserCreate, UserLogin
from core.config import settings
from datetime import timedelta

async def authenticate_user(email:str, password:str, db:AsyncSession) -> User:

    user = await user_repository.get_by_email(db, email)

    if not user:
        security.verify_password(password, security.DUMMY_HASH)
        raise UnauthorizedException("invalid email or password")
    if not security.verify_password(password, user.password):
        raise UnauthorizedException("invalid email or password")

    return user

async def login(data:UserLogin, db:AsyncSession) -> Token:

    user = await authenticate_user(data.email, data.password, db)

    access_token_expires = timedelta(minutes=settings.access_token_expire_minutes)
    access_token = security.create_access_token(dict({"sub":str(user.id)}),access_token_expires)

    return Token(access_token=access_token)

async def register(data:UserCreate, db:AsyncSession) -> User:

    user = await user_repository.get_by_email(db, data.email)

    if user:
        raise ConflictException("email already exist")

    user = await user_repository.create(db, 
                User(name=data.name,
                    email=data.email, 
                    password=security.get_password_hash(data.password), 
                    ))

    return user