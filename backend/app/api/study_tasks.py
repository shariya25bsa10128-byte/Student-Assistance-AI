
from datetime import datetime, timezone
from uuid import uuid4
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_student
from app.models import Student
from app.models.study_task import StudyTask


router = APIRouter(
    prefix="/api/study-tasks",
    tags=["Study Tasks"],
)


# ============================================
# REQUEST SCHEMAS
# ============================================

class StudyTaskCreate(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    subject: str = Field(min_length=1, max_length=150)
    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    time: str = Field(pattern=r"^\d{2}:\d{2}$")
    priority: Literal["high", "medium", "low"] = "medium"
    completed: bool = False


class StudyTaskUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    subject: str | None = Field(default=None, min_length=1, max_length=150)
    date: str | None = Field(default=None, pattern=r"^\d{4}-\d{2}-\d{2}$")
    time: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    priority: Literal["high", "medium", "low"] | None = None
    completed: bool | None = None


# ============================================
# SERIALIZATION
# ============================================

def serialize_task(task: StudyTask):
    return {
        "id": task.id,
        "title": task.title,
        "subject": task.subject,
        "date": task.date,
        "time": task.time,
        "priority": task.priority,
        "completed": task.completed,
        "created_at": task.created_at,
    }


# ============================================
# OWNERSHIP VALIDATION
# ============================================

def get_owned_task(
    db: Session,
    task_id: str,
    student_id: str,
):
    task = (
        db.query(StudyTask)
        .filter(
            StudyTask.id == task_id,
            StudyTask.student_id == student_id,
        )
        .first()
    )

    if not task:
        raise HTTPException(
            status_code=404,
            detail="Study task not found.",
        )

    return task


# ============================================
# CREATE STUDY TASK
# ============================================

@router.post("/")
def create_study_task(
    request: StudyTaskCreate,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
):
    task = StudyTask(
        id=str(uuid4()),
        student_id=current_student.id,
        title=request.title.strip(),
        subject=request.subject.strip(),
        date=request.date,
        time=request.time,
        priority=request.priority,
        completed=request.completed,
        created_at=datetime.now(timezone.utc),
    )

    if not task.title or not task.subject:
        raise HTTPException(
            status_code=422,
            detail="Task title and subject cannot be empty.",
        )

    try:
        db.add(task)
        db.commit()
        db.refresh(task)

        return {
            "status": "success",
            "message": "Study task created.",
            "task": serialize_task(task),
        }

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to create study task.",
        )


# ============================================
# GET STUDENT STUDY TASKS
# ============================================

@router.get("/")
def get_study_tasks(
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
):
    tasks = (
        db.query(StudyTask)
        .filter(
            StudyTask.student_id == current_student.id,
        )
        .order_by(
            StudyTask.date.asc(),
            StudyTask.time.asc(),
            StudyTask.created_at.desc(),
        )
        .all()
    )

    return {
        "status": "success",
        "total_tasks": len(tasks),
        "tasks": [
            serialize_task(task)
            for task in tasks
        ],
    }


# ============================================
# UPDATE STUDY TASK
# ============================================

@router.put("/{task_id}")
def update_study_task(
    task_id: str,
    request: StudyTaskUpdate,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
):
    task = get_owned_task(
        db,
        task_id,
        current_student.id,
    )

    updates = request.model_dump(exclude_unset=True)

    if not updates:
        raise HTTPException(
            status_code=400,
            detail="No update fields provided.",
        )

    for field, value in updates.items():
        if value is None:
            raise HTTPException(
                status_code=422,
                detail=f"{field} cannot be null.",
            )

        if field in ("title", "subject"):
            value = value.strip()

            if not value:
                raise HTTPException(
                    status_code=422,
                    detail=f"{field} cannot be empty.",
                )

        setattr(task, field, value)

    try:
        db.commit()
        db.refresh(task)

        return {
            "status": "success",
            "message": "Study task updated.",
            "task": serialize_task(task),
        }

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to update study task.",
        )


# ============================================
# DELETE STUDY TASK
# ============================================

@router.delete("/{task_id}")
def delete_study_task(
    task_id: str,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
):
    task = get_owned_task(
        db,
        task_id,
        current_student.id,
    )

    try:
        db.delete(task)
        db.commit()

        return {
            "status": "success",
            "message": "Study task deleted.",
            "task_id": task_id,
        }

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to delete study task.",
        )
