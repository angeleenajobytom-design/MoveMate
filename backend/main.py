

from fastapi import FastAPI
from routes.upload import router as upload_router

app = FastAPI(
    title="MoveMate API",
    description="Backend API for MoveMate exercise analysis",
    version="1.0.0"
)

app.include_router(upload_router)


@app.get("/")
def home():
    return {
        "message": "Welcome to MoveMate Backend!",
        "status": "Running"
    }

@app.get("/health")
def health():
    return {
        "status": "healthy"
    }
