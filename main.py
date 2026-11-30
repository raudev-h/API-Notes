from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from core import AppException
from core.config import settings
from routers import auth, user, notes

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.exception_handler(AppException)
async def handle_app_exception(request, exc:AppException):
    return JSONResponse(status_code=exc.status_code, content={"detail":exc.message})

app.include_router(auth.router)
app.include_router(user.router)
app.include_router(notes.router)

# The frontend is plain static files, so serve it from the API itself at /app.
# Mounted last so it never shadows a router path.
FRONTEND_DIR = Path(__file__).parent / "frontend"

if FRONTEND_DIR.is_dir():
    app.mount("/app", StaticFiles(directory=FRONTEND_DIR, html=True), name="frontend")
