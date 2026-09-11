import pytest
from core import security, UnauthorizedException
from core.dependencies import get_current_user
from datetime import timedelta
from uuid import uuid4

async def test_get_current_user_with_valid_token(created_user:dict, db_session):
    payload = {"sub":created_user["id"]}
    access_token = security.create_access_token(payload)

    user = await get_current_user(access_token, db_session)

    assert created_user["id"] == str(user.id)
    assert created_user["email"] == user.email

async def test_get_current_user_with_not_existent_user(db_session):
    payload = {"sub":str(uuid4())}
    access_token = security.create_access_token(payload)

    with pytest.raises(UnauthorizedException):
        await get_current_user(access_token, db_session)

