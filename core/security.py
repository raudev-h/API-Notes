import jwt
from jwt.exceptions import InvalidTokenError, ExpiredSignatureError
from core.config import settings
from pwdlib import PasswordHash
from core.exceptions import UnauthorizedException
from typing import Any
from datetime import datetime, timedelta, timezone

password_hash = PasswordHash.recommended()

DUMMY_HASH = password_hash.hash("dummypassword")

def verify_password(plain_password:str, hashed_password:str) -> bool:
    return password_hash.verify(plain_password, hashed_password)

def get_password_hash(password:str) -> str:
    return password_hash.hash(password)

def decode_token(token:str) -> dict[str, Any] :
    try:
        return jwt.decode(token, key=settings.jwt_secret_key, algorithms=[settings.jwt_algorithm])
    except (InvalidTokenError, ExpiredSignatureError) as e:
        raise UnauthorizedException(message=(str(e)))

def create_access_token(payload:dict, expires_delta: timedelta | None = None) -> str:
    to_encode = payload.copy()

    if expires_delta:
        expire = expires_delta + datetime.now(timezone.utc)
    else:
        expire = datetime.now(timezone.utc) + timedelta(minutes=15)

    to_encode.update({"exp":expire})
    encoded_jwt = jwt.encode(to_encode, settings.jwt_secret_key, settings.jwt_algorithm)
    return encoded_jwt