import pytest
from tests.data import USER_DATA
from httpx import AsyncClient


async def test_register_with_correct_data(client: AsyncClient):
    response = await client.post("/auth/register", json=USER_DATA)
    response_data = response.json()

    assert response.status_code == 201
    assert response_data["email"] == USER_DATA["email"]
    assert "password" not in response_data


async def test_register_with_duplicated_email(client: AsyncClient):
    await client.post("/auth/register", json=USER_DATA)
    response = await client.post("/auth/register", json=USER_DATA)

    assert response.status_code == 409
    assert "detail" in response.json()


async def test_login_with_correct_data(client: AsyncClient):
    await client.post("/auth/register", json=USER_DATA)

    response = await client.post(
        "/auth/login",
        json={"email": USER_DATA["email"], "password": USER_DATA["password"]},
    )

    assert response.status_code == 200
    assert response.json()["access_token"]

async def test_login_with_wrong_password(client:AsyncClient):
    await client.post("/auth/register", json=USER_DATA)
    response = await client.post(
            "/auth/login",
            json={"email": USER_DATA["email"], "password": "wrong.password.very.bad"},
        )

    assert response.status_code == 401
    assert "detail" in response.json()

