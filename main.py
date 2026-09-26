from fastapi import FastAPI
from fastapi.responses import JSONResponse
from core import AppException
from routers import auth, user, notes

app = FastAPI()

@app.exception_handler(AppException)
async def handle_app_exception(request, exc:AppException):
    return JSONResponse(status_code=exc.status_code, content={"detail":exc.message})

app.include_router(auth.router)
app.include_router(user.router)
app.include_router(notes.router)