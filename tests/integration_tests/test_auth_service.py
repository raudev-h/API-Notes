import pytest
from services.auth_service import login, register
from schemas import Token, UserLogin, UserCreate
from core import UnauthorizedException, ConflictException
from tests.data import USER_DATA
from core.security import verify_password
from repositories.user_repository import get_by_email


async def test_login_with_correct_data(created_user: dict, db_session):
    user_login = UserLogin(
        email=created_user["email"], password=created_user["plain_password"]
    )

    token = await login(user_login, db_session)

    assert isinstance(token, Token)
    assert token.access_token


async def test_login_with_inexistent_user(db_session):
    nonexisten_user_login = UserLogin(email="fakeEmail@gmail.com", password="bread12")

    with pytest.raises(UnauthorizedException):
        await login(nonexisten_user_login, db_session)


async def test_login_with_wrong_password(created_user: dict, db_session):
    user_login_with_wrong_password = UserLogin(
        email=created_user["email"], password="wrong.password.hardcoded"
    )

    with pytest.raises(UnauthorizedException):
        await login(user_login_with_wrong_password, db_session)


async def test_register_with_correct_data(db_session):
    user_data = UserCreate(
        name=USER_DATA["name"],
        password=USER_DATA["password"],
        confirm_password=USER_DATA["confirm_password"],
        email=USER_DATA["email"],
    )
    user = await register(user_data, db_session)

    persisted_user = await get_by_email(db_session, user_data.email)

    assert verify_password(user_data.password, user.password)
    assert user.email == user_data.email
    assert user.id 
    assert user == persisted_user

async def test_register_with_duplicated_email(created_user:dict, db_session):
    user_data = UserCreate(
            name=USER_DATA["name"],
            password=USER_DATA["password"],
            confirm_password=USER_DATA["confirm_password"],
            email=USER_DATA["email"],
        )

    with pytest.raises(ConflictException):
        await register(user_data, db_session)
    
