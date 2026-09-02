from fastapi import FastAPI
from fastapi.responses import JSONResponse
from core import AppException

app = FastAPI()

@app.exception_handler(AppException)
async def handle_app_exception(request, exc:AppException):
    return JSONResponse(status_code=exc.status_code, content={"detail":exc.message})