
from datetime import datetime, timedelta, timezone
from uuid import uuid4

import bcrypt
import hashlib
import hmac
import secrets
import jwt

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.models.student import Student


bearer_scheme = HTTPBearer(auto_error=False)

BCRYPT_ROUNDS = 12
BCRYPT_MAX_PASSWORD_BYTES = 72

AUTH_COOKIE_NAME = settings.AUTH_COOKIE_NAME
CSRF_COOKIE_NAME = "student_ai_csrf_token"
CSRF_HEADER_NAME = "X-CSRF-Token"

SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


# -----------------------------
# PASSWORD SECURITY
# -----------------------------

def _password_bytes(password: str) -> bytes:
    password_bytes = password.encode("utf-8")

    if len(password_bytes) > BCRYPT_MAX_PASSWORD_BYTES:
        raise ValueError(
            "Password must not exceed 72 bytes when encoded as UTF-8."
        )

    return password_bytes


def hash_password(password: str) -> str:
    password_bytes = _password_bytes(password)
    salt = bcrypt.gensalt(rounds=BCRYPT_ROUNDS)

    password_hash = bcrypt.hashpw(password_bytes, salt)

    return password_hash.decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    try:
        password_bytes = _password_bytes(password)

        return bcrypt.checkpw(
            password_bytes,
            password_hash.encode("utf-8"),
        )

    except (ValueError, TypeError, AttributeError):
        return False


# -----------------------------
# JWT TOKEN MANAGEMENT
# -----------------------------

def create_access_token(student: Student) -> str:
    if not settings.JWT_SECRET_KEY:
        raise RuntimeError(
            "JWT_SECRET_KEY is missing from backend/.env"
        )

    expires_at = datetime.now(timezone.utc) + timedelta(
        minutes=settings.JWT_ACCESS_TOKEN_EXPIRE_MINUTES
    )

    payload = {
        "sub": student.id,
        "exp": expires_at,
        "jti": str(uuid4()),
        "ver": student.token_version,
    }

    return jwt.encode(
        payload,
        settings.JWT_SECRET_KEY,
        algorithm=settings.JWT_ALGORITHM,
    )


def decode_access_token(token: str) -> dict:
    if not settings.JWT_SECRET_KEY:
        raise RuntimeError(
            "JWT_SECRET_KEY is missing from backend/.env"
        )

    return jwt.decode(
        token,
        settings.JWT_SECRET_KEY,
        algorithms=[settings.JWT_ALGORITHM],
        options={
            "require": ["sub", "exp", "jti", "ver"],
        },
    )


# -----------------------------
# CSRF TOKEN MANAGEMENT
# -----------------------------

def create_csrf_token() -> str:
    if not settings.JWT_SECRET_KEY:
        raise RuntimeError(
            "JWT_SECRET_KEY is missing from backend/.env"
        )

    nonce = secrets.token_urlsafe(32)

    signature = hmac.new(
        settings.JWT_SECRET_KEY.encode("utf-8"),
        nonce.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()

    return f"{nonce}.{signature}"


def verify_csrf_token(request: Request) -> None:
    # Safe requests do not change application state.
    if request.method.upper() in SAFE_METHODS:
        return

    cookie_token = request.cookies.get(CSRF_COOKIE_NAME)
    header_token = request.headers.get(CSRF_HEADER_NAME)

    if not cookie_token or not header_token:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="CSRF token missing.",
        )

    # Both locations must contain exactly the same token.
    if not hmac.compare_digest(cookie_token, header_token):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="CSRF token mismatch.",
        )

    try:
        nonce, supplied_signature = cookie_token.rsplit(".", 1)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid CSRF token.",
        )

    if not nonce or not supplied_signature:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid CSRF token.",
        )

    expected_signature = hmac.new(
        settings.JWT_SECRET_KEY.encode("utf-8"),
        nonce.encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()

    if not hmac.compare_digest(
        supplied_signature,
        expected_signature,
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Invalid CSRF token signature.",
        )


# -----------------------------
# AUTHENTICATED STUDENT
# -----------------------------

def get_current_student(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(
        bearer_scheme
    ),
    db: Session = Depends(get_db),
) -> Student:

    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired authentication token.",
        headers={"WWW-Authenticate": "Bearer"},
    )

    # Prefer HttpOnly cookie authentication.
    token = request.cookies.get(AUTH_COOKIE_NAME)

    if token:
        # Cookie-authenticated state-changing requests
        # must pass CSRF validation.
        verify_csrf_token(request)

    # Temporary backward compatibility with Bearer tokens.
    elif credentials is not None:
        if credentials.scheme.lower() == "bearer":
            token = credentials.credentials

    if not token:
        raise unauthorized

    try:
        payload = decode_access_token(token)

        student_id = payload.get("sub")
        token_version = payload.get("ver")

        if (
            not isinstance(student_id, str)
            or not student_id
            or type(token_version) is not int
            or token_version < 0
        ):
            raise unauthorized

    except (jwt.PyJWTError, TypeError, ValueError):
        raise unauthorized

    student = db.get(Student, student_id)

    if student is None:
        raise unauthorized

    # Reject tokens invalidated by password changes.
    if student.token_version != token_version:
        raise unauthorized

    return student
