from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession
from core.database import get_db
from services import auth_service
from schemas import Token, UserCreate, UserResponse, UserLogin

router = APIRouter(prefix="/auth", tags=["auth"])

@router.post("/login")
async def login(data:UserLogin, db:AsyncSession = Depends(get_db)) -> Token:
    return await auth_service.login(data, db)

@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def register(data:UserCreate, db:AsyncSession = Depends(get_db)):
    return await auth_service.register(data, db)