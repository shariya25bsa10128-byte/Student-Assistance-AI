
from datetime import datetime, timezone, timedelta
from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_student
from app.models import Student, StudySession


router = APIRouter(
    prefix="/api/study-sessions",
    tags=["Study Sessions"],
)

# Heartbeats are expected every 15 seconds.
# Never credit more than 30 seconds for one heartbeat.
MAX_HEARTBEAT_SECONDS = 30


# ============================================
# TIME HELPERS
# ============================================

def utc_now():
    return datetime.now(timezone.utc)


def ensure_utc(value: datetime):
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def add_active_time(session: StudySession, now: datetime):
    """
    Accumulate time since the previous heartbeat.
    Long gaps are capped to prevent inactive time
    from being counted after browser interruptions.
    """
    if session.last_heartbeat_at is None:
        session.last_heartbeat_at = now
        return

    previous = ensure_utc(session.last_heartbeat_at)
    elapsed = (now - previous).total_seconds()

    credited_seconds = min(
        MAX_HEARTBEAT_SECONDS,
        max(0, int(elapsed)),
    )

    session.duration_seconds += credited_seconds
    session.last_heartbeat_at = now


def serialize_session(session: StudySession):
    return {
        "id": session.id,
        "started_at": session.started_at,
        "last_heartbeat_at": session.last_heartbeat_at,
        "ended_at": session.ended_at,
        "duration_seconds": session.duration_seconds,
        "duration_minutes": round(
            session.duration_seconds / 60, 2
        ),
        "is_completed": session.is_completed,
    }


def get_owned_session(
    db: Session,
    session_id: str,
    student_id: str,
):
    session = (
        db.query(StudySession)
        .filter(
            StudySession.id == session_id,
            StudySession.student_id == student_id,
        )
        .first()
    )

    if not session:
        raise HTTPException(
            status_code=404,
            detail="Study session not found.",
        )

    return session


def ensure_active(session: StudySession):
    if session.is_completed or session.ended_at is not None:
        raise HTTPException(
            status_code=409,
            detail="This study session has already been completed.",
        )


# ============================================
# START STUDY SESSION
# ============================================

@router.post("/start")
def start_study_session(
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
):
    active_session = (
        db.query(StudySession)
        .filter(
            StudySession.student_id == current_student.id,
            StudySession.is_completed.is_(False),
            StudySession.ended_at.is_(None),
        )
        .first()
    )

    if active_session:
        raise HTTPException(
            status_code=409,
            detail="You already have an active study session.",
        )

    now = utc_now()

    session = StudySession(
        id=str(uuid4()),
        student_id=current_student.id,
        started_at=now,
        last_heartbeat_at=now,
        duration_seconds=0,
        is_completed=False,
    )

    try:
        db.add(session)
        db.commit()
        db.refresh(session)

        return {
            "status": "success",
            "message": "Study session started.",
            "session": serialize_session(session),
        }

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to start study session.",
        )


# ============================================
# HEARTBEAT
# ============================================

@router.post("/{session_id}/heartbeat")
def heartbeat_study_session(
    session_id: str,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
):
    session = get_owned_session(
        db, session_id, current_student.id
    )
    ensure_active(session)

    try:
        add_active_time(session, utc_now())

        db.commit()
        db.refresh(session)

        return {
            "status": "success",
            "message": "Study time saved.",
            "session": serialize_session(session),
        }

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to save study time.",
        )


# ============================================
# RESUME INTERRUPTED SESSION
# ============================================

@router.post("/{session_id}/resume")
def resume_study_session(
    session_id: str,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
):
    session = get_owned_session(
        db, session_id, current_student.id
    )
    ensure_active(session)

    try:
        # Reset the heartbeat without crediting the
        # time spent away from the application.
        session.last_heartbeat_at = utc_now()

        db.commit()
        db.refresh(session)

        return {
            "status": "success",
            "message": "Study session resumed.",
            "session": serialize_session(session),
        }

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to resume study session.",
        )


# ============================================
# FINISH STUDY SESSION
# ============================================

@router.post("/{session_id}/finish")
def finish_study_session(
    session_id: str,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
):
    session = get_owned_session(
        db, session_id, current_student.id
    )
    ensure_active(session)

    try:
        now = utc_now()

        # Credit only the final bounded interval.
        add_active_time(session, now)

        session.ended_at = now
        session.is_completed = True

        db.commit()
        db.refresh(session)

        return {
            "status": "success",
            "message": "Study session completed.",
            "session": serialize_session(session),
        }

    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Unable to finish study session.",
        )


# ============================================
# GET STUDY SESSION HISTORY
# ============================================

@router.get("/")
def get_study_sessions(
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
):
    sessions = (
        db.query(StudySession)
        .filter(
            StudySession.student_id == current_student.id
        )
        .order_by(StudySession.started_at.desc())
        .limit(limit)
        .all()
    )

    return {
        "status": "success",
        "total_sessions_returned": len(sessions),
        "sessions": [
            serialize_session(session)
            for session in sessions
        ],
    }


# ============================================
# STUDY ANALYTICS AND STREAK
# ============================================

@router.get("/stats")
def get_study_statistics(
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
):
    sessions = (
        db.query(StudySession)
        .filter(
            StudySession.student_id == current_student.id,
            StudySession.is_completed.is_(True),
        )
        .all()
    )

    now = utc_now()
    today = now.date()

    total_sessions = len(sessions)

    total_seconds = sum(
        session.duration_seconds for session in sessions
    )

    daily_totals = {}

    for session in sessions:
        started_at = ensure_utc(session.started_at)
        session_date = started_at.date()

        daily_totals[session_date] = (
            daily_totals.get(session_date, 0)
            + session.duration_seconds
        )

    # Current consecutive-day streak.
    active_dates = set(daily_totals.keys())

    if today in active_dates:
        streak_date = today
    elif today - timedelta(days=1) in active_dates:
        streak_date = today - timedelta(days=1)
    else:
        streak_date = None

    current_streak = 0

    if streak_date:
        while streak_date in active_dates:
            current_streak += 1
            streak_date -= timedelta(days=1)

    # Last seven days.
    weekly_activity = []

    for offset in range(6, -1, -1):
        day = today - timedelta(days=offset)
        seconds = daily_totals.get(day, 0)

        weekly_activity.append({
            "date": day.isoformat(),
            "day": day.strftime("%a"),
            "duration_seconds": seconds,
            "duration_minutes": round(seconds / 60, 2),
        })

    today_seconds = daily_totals.get(today, 0)

    return {
        "status": "success",
        "statistics": {
            "total_sessions": total_sessions,
            "total_study_seconds": total_seconds,
            "total_study_minutes": round(
                total_seconds / 60, 2
            ),
            "total_study_hours": round(
                total_seconds / 3600, 2
            ),
            "today_study_seconds": today_seconds,
            "today_study_minutes": round(
                today_seconds / 60, 2
            ),
            "current_streak_days": current_streak,
        },
        "weekly_activity": weekly_activity,
    }
