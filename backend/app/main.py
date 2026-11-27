
import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from app.core.config import validate_settings
from app.core.rate_limiter import limiter

from app.api.chat import router as chat_router
from app.api.documents import router as documents_router
from app.api.auth import router as auth_router
from app.api.study_sessions import router as study_sessions_router
from app.api.flashcards import router as flashcards_router
from app.api.study_tasks import router as study_tasks_router


# -----------------------------
# VALIDATE CONFIGURATION
# -----------------------------

validate_settings()


# -----------------------------
# CREATE FASTAPI APPLICATION
# -----------------------------

app = FastAPI(
    title="Student Assistance AI",
    description="Agentic RAG Academic Assistance Platform",
    version="1.0.0",
)


# -----------------------------
# RATE LIMITER
# -----------------------------

app.state.limiter = limiter

app.add_exception_handler(
    RateLimitExceeded,
    _rate_limit_exceeded_handler,
)


# -----------------------------
# CORS CONFIGURATION
# -----------------------------

allowed_origins = [
    origin.strip().rstrip("/")
    for origin in os.getenv(
        "CORS_ORIGINS",
        "http://localhost:5173,http://localhost:5175",
    ).split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=[
        "GET",
        "POST",
        "PUT",
        "PATCH",
        "DELETE",
        "OPTIONS",
    ],
    allow_headers=[
        "Authorization",
        "Content-Type",
        "X-CSRF-Token",
    ],
    expose_headers=[
        "Set-Cookie",
    ],
)


# -----------------------------
# REGISTER API ROUTERS
# -----------------------------

app.include_router(auth_router)
app.include_router(chat_router)
app.include_router(documents_router)
app.include_router(study_sessions_router)
app.include_router(flashcards_router)
app.include_router(study_tasks_router)


# -----------------------------
# ROOT ENDPOINT
# -----------------------------

@app.get("/")
def home():
    return {
        "message": "Student Assistance AI Backend Running",
        "status": "success",
    }


# -----------------------------
# HEALTH CHECK
# -----------------------------

@app.get("/api/health")
def health():
    return {
        "status": "healthy",
        "application": "Student Assistance AI",
    }
