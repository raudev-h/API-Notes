import pytest
import pytest_asyncio
from models import User, Note
from core.config import settings
from core.security import get_password_hash
from httpx import AsyncClient, ASGITransport
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from main import app
from core.database import get_db, Base

USER_DATA = {
    "name": "Test",
    "email": "test@test.com",
    "password": "password123",
    "confirm_password": "password123",
}

@pytest_asyncio.fixture(scope="function", autouse=True)
async def  setup_database():
    if not settings.test_database_url:
        raise RuntimeError("TEST_DATABASE_URL no está configurada en el .env")

    test_engine = create_async_engine(settings.test_database_url, echo=False)

    async with test_engine.begin() as conn:
        await conn.execute(text(f"CREATE SCHEMA IF NOT EXISTS {settings.db_schema}"))
        await conn .run_sync(Base.metadata.create_all)
    yield test_engine
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.execute(text(f"DROP SCHEMA IF EXISTS {settings.db_schema}"))

    await test_engine.dispose()

@pytest_asyncio.fixture
async def db_session(setup_database):
    engine = setup_database
    session_factory = async_sessionmaker(
        engine, class_=AsyncSession, expire_on_commit=False
    )

    async with session_factory() as session:
        yield session
        await session.rollback()

@pytest_asyncio.fixture
async def client(db_session):
    async def override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = override_get_db

    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://test"
    ) as ac:
        yield ac

    app.dependency_overrides.clear()

@pytest_asyncio.fixture
async def created_user(db_session:AsyncSession):
    user = User(
        name=USER_DATA["name"],
        email=USER_DATA["email"],
        password=get_password_hash(USER_DATA["password"])
    )

    db_session.add(user)
    await db_session.flush()
    await db_session.refresh(user)

    return {
        "id":str(user.id),
        "name":user.name,
        "email":user.email,
        "plain_password":USER_DATA["password"],
        "hashed_password":user.password,
        "is_active":user.is_active
    }

@pytest_asyncio.fixture
async def auth_client(client: AsyncClient):
    await client.post("/auth/register", json=USER_DATA)

    response = await client.post(
        "/auth/login", 
        json={"email": USER_DATA["email"], "password": USER_DATA["password"]})

    token = response.json()["access_token"]
    client.headers["Authorization"] = f"Bearer {token}"
    return client