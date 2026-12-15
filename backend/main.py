import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from routes.upload import router as upload_router

app = FastAPI(
    title="MoveMate API",
    description="Backend API for MoveMate exercise analysis",
    version="1.0.0"
)

DEFAULT_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
]


def _build_cors_settings():
    env_origins = [
        origin.strip().rstrip("/")
        for origin in os.getenv("ALLOWED_ORIGINS", "").split(",")
        if origin.strip()
    ]
    frontend_url = os.getenv("FRONTEND_URL", "").strip().rstrip("/")
    if frontend_url:
        env_origins.append(frontend_url)

    if "*" in env_origins:
        return {
            "allow_origins": ["*"],
            "allow_origin_regex": None,
            "allow_credentials": False,
        }

    allow_origins = list(dict.fromkeys([*DEFAULT_CORS_ORIGINS, *env_origins]))
    origin_regex = os.getenv(
        "ALLOWED_ORIGIN_REGEX", r"https://.*\.vercel\.app"
    ).strip() or None
    return {
        "allow_origins": allow_origins,
        "allow_origin_regex": origin_regex,
        "allow_credentials": True,
    }


_cors_settings = _build_cors_settings()

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_settings["allow_origins"],
    allow_origin_regex=_cors_settings["allow_origin_regex"],
    allow_credentials=_cors_settings["allow_credentials"],
    allow_methods=["*"],
    allow_headers=["*"],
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