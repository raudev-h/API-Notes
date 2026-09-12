import pytest
from services.auth_service import login, register
from schemas import Token, UserLogin
from core import UnauthorizedException


async def test_login_with_correct_data(created_user:dict, db_session):
    user_login = UserLogin(email=created_user["email"], password=created_user["plain_password"])

    token = await login(user_login, db_session)
    
    assert isinstance(token, Token)
    assert token.access_token

async def test_login_with_inexistent_user(db_session):
    nonexisten_user_login = UserLogin(email="fakeEmail@gmail.com", password="bread12")

    with pytest.raises(UnauthorizedException):
        await login(nonexisten_user_login, db_session)

async def test_login_with_wrong_password(created_user:dict, db_session):
    user_login_with_wrong_password = UserLogin(email=created_user["email"], password="wrong.password.hardcoded")

    with pytest.raises(UnauthorizedException):
        await login(user_login_with_wrong_password, db_session)

