from fastapi import APIRouter, status, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from schemas import  UserResponse, UserUpdateProfile
from core import dependencies
from core.database import get_db
from services import user_service
from models import User
from typing import Annotated


router = APIRouter(prefix="/user", tags=["user"])

@router.get("/me", response_model=UserResponse)
async def get_user(current_user: Annotated[User, Depends(dependencies.get_current_user)]):
    return current_user

@router.patch("/me", response_model=UserResponse)
async def update_user(current_user: Annotated[User, Depends(dependencies.get_current_user)], data:UserUpdateProfile,db:AsyncSession = Depends(get_db)):
    return await user_service.user_update_profile(db, id=current_user.id, data=data)
