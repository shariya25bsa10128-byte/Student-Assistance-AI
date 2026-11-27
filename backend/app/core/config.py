
import os
from dotenv import load_dotenv

load_dotenv()


class Settings:
    APP_NAME = "Student Assistance AI"

    # -----------------------------
    # AUTHENTICATION CONFIGURATION
    # -----------------------------

    JWT_SECRET_KEY = os.getenv("JWT_SECRET_KEY")
    JWT_ALGORITHM = "HS256"
    JWT_ACCESS_TOKEN_EXPIRE_MINUTES = 60

    # Authentication cookie configuration
    AUTH_COOKIE_NAME = "student_ai_access_token"
    AUTH_COOKIE_HTTPONLY = True
    AUTH_COOKIE_SECURE = (
        os.getenv("AUTH_COOKIE_SECURE", "").lower() == "true"
        if os.getenv("AUTH_COOKIE_SECURE") is not None
        else os.getenv("APP_ENV", "development") == "production"
    )
    AUTH_COOKIE_SAMESITE = os.getenv(
        "AUTH_COOKIE_SAMESITE",
        "lax"
    ).lower()

    AUTH_COOKIE_PATH = "/"
    AUTH_COOKIE_MAX_AGE = JWT_ACCESS_TOKEN_EXPIRE_MINUTES * 60

    # -----------------------------
    # OPENAI CONFIGURATION
    # -----------------------------

    OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
    OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-4.1-mini")

    # -----------------------------
    # APPLICATION CONFIGURATION
    # -----------------------------

    APP_ENV = os.getenv("APP_ENV", "development")

    # -----------------------------
    # DATABASE CONFIGURATION
    # -----------------------------

    DATABASE_URL = os.getenv("DATABASE_URL")

    # -----------------------------
    # DOCUMENT CONFIGURATION
    # -----------------------------

    UPLOAD_DIR = os.getenv("UPLOAD_DIR", "uploads")
    MAX_UPLOAD_SIZE_MB = int(os.getenv("MAX_UPLOAD_SIZE_MB", "20"))

    # -----------------------------
    # RAG CONFIGURATION
    # -----------------------------

    CHUNK_SIZE = int(os.getenv("CHUNK_SIZE", "1000"))
    CHUNK_OVERLAP = int(os.getenv("CHUNK_OVERLAP", "200"))

    CHROMA_DB_DIR = os.getenv("CHROMA_DB_DIR", "chroma_db")

    COLLECTION_NAME = os.getenv(
        "COLLECTION_NAME",
        "student_documents"
    )

    EMBEDDING_MODEL = os.getenv(
        "EMBEDDING_MODEL",
        "sentence-transformers/all-MiniLM-L6-v2"
    )


settings = Settings()


# -----------------------------
# SETTINGS VALIDATION
# -----------------------------

def validate_settings():

    if not settings.JWT_SECRET_KEY:
        raise RuntimeError("JWT_SECRET_KEY is missing.")

    if len(settings.JWT_SECRET_KEY) < 32:
        raise RuntimeError(
            "JWT_SECRET_KEY must be at least 32 characters."
        )

    if not settings.DATABASE_URL:
        raise RuntimeError("DATABASE_URL is missing.")

    if settings.APP_ENV not in (
        "development",
        "production",
        "testing"
    ):
        raise RuntimeError("Invalid APP_ENV value.")

    if settings.JWT_ACCESS_TOKEN_EXPIRE_MINUTES <= 0:
        raise RuntimeError("JWT token expiry must be positive.")

    if settings.MAX_UPLOAD_SIZE_MB <= 0:
        raise RuntimeError("MAX_UPLOAD_SIZE_MB must be positive.")

    if settings.CHUNK_SIZE <= 0:
        raise RuntimeError("CHUNK_SIZE must be positive.")

    if not 0 <= settings.CHUNK_OVERLAP < settings.CHUNK_SIZE:
        raise RuntimeError(
            "CHUNK_OVERLAP must be smaller than CHUNK_SIZE."
        )

    if settings.AUTH_COOKIE_SAMESITE not in (
        "strict",
        "lax",
        "none"
    ):
        raise RuntimeError(
            "AUTH_COOKIE_SAMESITE must be strict, lax, or none."
        )

    if (
        settings.AUTH_COOKIE_SAMESITE == "none"
        and not settings.AUTH_COOKIE_SECURE
    ):
        raise RuntimeError(
            "SameSite=None requires Secure cookies."
        )

    if (
        settings.APP_ENV == "production"
        and not settings.AUTH_COOKIE_SECURE
    ):
        raise RuntimeError(
            "Secure authentication cookies are required in production."
        )

    if settings.APP_ENV == "production" and not settings.OPENAI_API_KEY:
        raise RuntimeError(
            "OPENAI_API_KEY is required in production."
        )
