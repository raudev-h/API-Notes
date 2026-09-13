import pytest
from services.auth_service import login
from schemas import UserLogin
import time
from core.exceptions import UnauthorizedException
from tests.helpers import measure_average_duration

MAX_TIMING_DIFFERENCE = 0.01

async def test_login_timing(created_user: dict, db_session):
    unexistent_user = UserLogin(
        email="unexistentEmail@gmail.com", password="wrong-password12."
    )
    user_with_wrong_password = UserLogin(email=created_user["email"], password="mm.aa.dd.aa")

    average_time_with_unexistent_user = await measure_average_duration(lambda: login(unexistent_user, db_session), 30)
    average_time_with_wrong_password = await measure_average_duration(lambda: login(user_with_wrong_password, db_session), 30)

    diff = abs(average_time_with_unexistent_user - average_time_with_wrong_password)

    assert diff < MAX_TIMING_DIFFERENCE