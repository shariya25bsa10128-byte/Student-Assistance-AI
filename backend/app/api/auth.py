
import os
import uuid

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Request,
    Response,
    status,
)
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.security import (
    AUTH_COOKIE_NAME,
    CSRF_COOKIE_NAME,
    create_access_token,
    create_csrf_token,
    get_current_student as get_authenticated_student,
    hash_password,
    verify_password,
)
from app.core.rate_limiter import limiter
from app.models import Student
from app.schemas.auth import (
    StudentLogin,
    StudentRegister,
    StudentResponse,
)


router = APIRouter(
    prefix="/api/auth",
    tags=["Authentication"],
)


# -----------------------------
# ORIGIN VALIDATION
# -----------------------------

def validate_browser_origin(request: Request):
    origin = request.headers.get("origin")

    if not origin:
        # Non-browser API clients may not send Origin.
        return

    allowed_origins = {
        item.strip().rstrip("/")
        for item in os.getenv(
            "CORS_ORIGINS",
            "http://localhost:5173,http://localhost:5175",
        ).split(",")
        if item.strip()
    }

    if origin.rstrip("/") not in allowed_origins:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Request origin is not allowed.",
        )


# -----------------------------
# COOKIE MANAGEMENT
# -----------------------------

def set_auth_cookie(response: Response, access_token: str):
    response.set_cookie(
        key=settings.AUTH_COOKIE_NAME,
        value=access_token,
        max_age=settings.AUTH_COOKIE_MAX_AGE,
        path=settings.AUTH_COOKIE_PATH,
        httponly=True,
        secure=settings.AUTH_COOKIE_SECURE,
        samesite=settings.AUTH_COOKIE_SAMESITE,
    )


def set_csrf_cookie(response: Response):
    csrf_token = create_csrf_token()

    response.set_cookie(
        key=CSRF_COOKIE_NAME,
        value=csrf_token,
        max_age=settings.AUTH_COOKIE_MAX_AGE,
        path=settings.AUTH_COOKIE_PATH,
        httponly=False,
        secure=settings.AUTH_COOKIE_SECURE,
        samesite=settings.AUTH_COOKIE_SAMESITE,
    )


def clear_auth_cookie(response: Response):
    response.delete_cookie(
        key=settings.AUTH_COOKIE_NAME,
        path=settings.AUTH_COOKIE_PATH,
        httponly=True,
        secure=settings.AUTH_COOKIE_SECURE,
        samesite=settings.AUTH_COOKIE_SAMESITE,
    )


def clear_csrf_cookie(response: Response):
    response.delete_cookie(
        key=CSRF_COOKIE_NAME,
        path=settings.AUTH_COOKIE_PATH,
        httponly=False,
        secure=settings.AUTH_COOKIE_SECURE,
        samesite=settings.AUTH_COOKIE_SAMESITE,
    )


def clear_authentication_cookies(response: Response):
    clear_auth_cookie(response)
    clear_csrf_cookie(response)


# -----------------------------
# REQUEST SCHEMAS
# -----------------------------

class UpdateProfileRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=150)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=72)
    new_password: str = Field(min_length=8, max_length=72)

    @field_validator("current_password", "new_password")
    @classmethod
    def validate_password_bytes(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 72:
            raise ValueError(
                "Password must not exceed 72 bytes when encoded as UTF-8."
            )

        return value


# -----------------------------
# REGISTER
# -----------------------------

@router.post(
    "/register",
    response_model=StudentResponse,
    status_code=status.HTTP_201_CREATED,
)
@limiter.limit("5/hour")
def register_student(
    request: Request,
    response: Response,
    data: StudentRegister,
    db: Session = Depends(get_db),
):
    validate_browser_origin(request)

    email = str(data.email).strip().lower()

    existing_student = (
        db.query(Student)
        .filter(Student.email == email)
        .first()
    )

    if existing_student:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    student = Student(
        id=str(uuid.uuid4()),
        full_name=data.full_name.strip(),
        email=email,
        password_hash=hash_password(data.password),
        token_version=0,
    )

    db.add(student)

    try:
        db.commit()
        db.refresh(student)
    except Exception:
        db.rollback()
        raise

    access_token = create_access_token(student)

    set_auth_cookie(response, access_token)
    set_csrf_cookie(response)

    return student


# -----------------------------
# LOGIN
# -----------------------------

@router.post(
    "/login",
    response_model=StudentResponse,
)
@limiter.limit("5/minute")
def login_student(
    request: Request,
    response: Response,
    data: StudentLogin,
    db: Session = Depends(get_db),
):
    validate_browser_origin(request)

    email = str(data.email).strip().lower()

    student = (
        db.query(Student)
        .filter(Student.email == email)
        .first()
    )

    if not student or not verify_password(
        data.password,
        student.password_hash,
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    access_token = create_access_token(student)

    set_auth_cookie(response, access_token)
    set_csrf_cookie(response)

    return student


# -----------------------------
# LOGOUT
# -----------------------------

@router.post("/logout")
def logout_student(
    response: Response,
    current_student: Student = Depends(get_authenticated_student),
):
    # Authentication dependency validates the CSRF token
    # before allowing this state-changing operation.
    clear_authentication_cookies(response)

    return {
        "status": "success",
        "message": "Logged out successfully.",
    }


# -----------------------------
# GET CURRENT STUDENT
# -----------------------------

@router.get(
    "/me",
    response_model=StudentResponse,
)
def get_current_student(
    current_student: Student = Depends(get_authenticated_student),
):
    return current_student


# -----------------------------
# UPDATE STUDENT PROFILE
# -----------------------------

@router.patch(
    "/me",
    response_model=StudentResponse,
)
def update_student_profile(
    data: UpdateProfileRequest,
    current_student: Student = Depends(get_authenticated_student),
    db: Session = Depends(get_db),
):
    full_name = data.full_name.strip()

    if len(full_name) < 2:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Full name must contain at least 2 characters.",
        )

    current_student.full_name = full_name

    try:
        db.commit()
        db.refresh(current_student)
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to update your profile.",
        )

    return current_student


# -----------------------------
# CHANGE PASSWORD
# -----------------------------

@router.post("/change-password")
@limiter.limit("5/hour")
def change_student_password(
    request: Request,
    response: Response,
    data: ChangePasswordRequest,
    current_student: Student = Depends(get_authenticated_student),
    db: Session = Depends(get_db),
):
    if not verify_password(
        data.current_password,
        current_student.password_hash,
    ):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Your current password is incorrect.",
        )

    if data.current_password == data.new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                "Your new password must be different "
                "from your current password."
            ),
        )

    current_student.password_hash = hash_password(data.new_password)

    # Invalidate all previously issued access tokens.
    current_student.token_version += 1

    try:
        db.commit()
        db.refresh(current_student)
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to change your password.",
        )

    clear_authentication_cookies(response)

    return {
        "status": "success",
        "message": (
            "Password changed successfully. "
            "Please log in again with your new password."
        ),
    }
