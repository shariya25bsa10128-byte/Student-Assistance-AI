
import logging
import uuid

from datetime import datetime, timezone, timedelta
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from app.core.database import get_db
from app.core.security import get_current_student
from app.models import Student
from app.models.flashcard_deck import FlashcardDeck
from app.models.flashcard_review import FlashcardReview
from app.rag.vector_store import get_collection


router = APIRouter(
    prefix="/api/flashcards",
    tags=["Flashcards"],
)

logger = logging.getLogger(__name__)


# ============================================
# REQUEST SCHEMAS
# ============================================

class CreateDeckRequest(BaseModel):
    id: str | None = None
    name: str = Field(min_length=1, max_length=255)
    document_id: str = Field(min_length=1, max_length=36)
    provider: str = "openai"
    difficulty: str = Field(min_length=1, max_length=30)
    cards: list[dict[str, Any]] = Field(
        min_length=1,
        max_length=100,
    )


class UpdateDeckRequest(BaseModel):
    name: str | None = Field(
        default=None,
        min_length=1,
        max_length=255,
    )

    cards: list[dict[str, Any]] | None = Field(
        default=None,
        min_length=1,
        max_length=100,
    )


class ReviewRequest(BaseModel):
    card_id: str = Field(min_length=1, max_length=36)
    status: Literal["learned", "revision"]


# ============================================
# HELPERS
# ============================================

def verify_document_ownership(
    document_id: str,
    student_id: str,
) -> None:

    collection = get_collection()

    stored_data = collection.get(
        where={
            "$and": [
                {"document_id": document_id},
                {"student_id": student_id},
            ]
        },
        include=["metadatas"],
        limit=1,
    )

    if not stored_data.get("ids"):
        raise HTTPException(
            status_code=404,
            detail="Document not found in your account.",
        )


def get_owned_deck(
    db: Session,
    deck_id: str,
    student_id: str,
) -> FlashcardDeck:

    deck = (
        db.query(FlashcardDeck)
        .filter(
            FlashcardDeck.id == deck_id,
            FlashcardDeck.student_id == student_id,
        )
        .first()
    )

    if not deck:
        raise HTTPException(
            status_code=404,
            detail="Flashcard deck not found.",
        )

    return deck


def serialize_deck(deck: FlashcardDeck) -> dict:

    return {
        "id": deck.id,
        "name": deck.name,
        "documentId": deck.document_id,
        "provider": deck.provider,
        "difficulty": deck.difficulty,
        "createdAt": deck.created_at.isoformat(),
        "cards": deck.cards,
    }


# ============================================
# CREATE DECK
# ============================================

@router.post("/decks")
def create_deck(
    request: CreateDeckRequest,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
):

    verify_document_ownership(
        request.document_id,
        current_student.id,
    )

    deck_id = request.id or str(uuid.uuid4())

    existing = (
        db.query(FlashcardDeck)
        .filter(FlashcardDeck.id == deck_id)
        .first()
    )

    if existing:
        if existing.student_id != current_student.id:
            raise HTTPException(
                status_code=404,
                detail="Flashcard deck not found.",
            )

        raise HTTPException(
            status_code=409,
            detail="This flashcard deck already exists.",
        )

    deck = FlashcardDeck(
        id=deck_id,
        student_id=current_student.id,
        name=request.name.strip(),
        document_id=request.document_id,
        provider=request.provider,
        difficulty=request.difficulty,
        cards=request.cards,
    )

    try:
        db.add(deck)
        db.commit()
        db.refresh(deck)

        return {
            "status": "success",
            "deck": serialize_deck(deck),
        }

    except Exception as error:
        db.rollback()

        logger.exception(
            "Failed to create flashcard deck."
        )

        raise HTTPException(
            status_code=500,
            detail="Unable to save flashcard deck.",
        ) from error


# ============================================
# LIST STUDENT DECKS
# ============================================

@router.get("/decks")
def list_decks(
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
):

    decks = (
        db.query(FlashcardDeck)
        .filter(
            FlashcardDeck.student_id == current_student.id
        )
        .order_by(FlashcardDeck.created_at.desc())
        .all()
    )

    return {
        "status": "success",
        "total_decks": len(decks),
        "decks": [
            serialize_deck(deck)
            for deck in decks
        ],
    }


# ============================================
# UPDATE DECK
# ============================================

@router.put("/decks/{deck_id}")
def update_deck(
    deck_id: str,
    request: UpdateDeckRequest,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
):

    deck = get_owned_deck(
        db,
        deck_id,
        current_student.id,
    )

    if request.name is not None:
        deck.name = request.name.strip()

    if request.cards is not None:
        deck.cards = request.cards

        # Explicitly mark JSONB data as modified.
        flag_modified(deck, "cards")

    try:
        db.commit()
        db.refresh(deck)

        return {
            "status": "success",
            "deck": serialize_deck(deck),
        }

    except Exception as error:
        db.rollback()

        logger.exception(
            "Failed to update flashcard deck."
        )

        raise HTTPException(
            status_code=500,
            detail="Unable to update flashcard deck.",
        ) from error


# ============================================
# RECORD CARD REVIEW
# ============================================

@router.post("/decks/{deck_id}/reviews")
def record_review(
    deck_id: str,
    request: ReviewRequest,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
):

    deck = get_owned_deck(
        db,
        deck_id,
        current_student.id,
    )

    cards = list(deck.cards or [])

    card = next(
        (
            item
            for item in cards
            if str(item.get("id")) == request.card_id
        ),
        None,
    )

    if card is None:
        raise HTTPException(
            status_code=404,
            detail="Flashcard not found in this deck.",
        )

    # Update the card's current learning status.
    card["status"] = request.status

    deck.cards = cards

    # IMPORTANT:
    # Explicitly notify SQLAlchemy that the JSONB
    # column has changed.
    flag_modified(deck, "cards")

    # Create a permanent review history entry.
    review = FlashcardReview(
        id=str(uuid.uuid4()),
        student_id=current_student.id,
        deck_id=deck.id,
        card_id=request.card_id,
        status=request.status,
        reviewed_at=datetime.now(timezone.utc),
    )

    try:
        db.add(review)
        db.commit()

        return {
            "status": "success",
            "message": "Flashcard review recorded.",
            "card_id": request.card_id,
            "card_status": request.status,
        }

    except Exception as error:
        db.rollback()

        logger.exception(
            "Failed to record flashcard review."
        )

        raise HTTPException(
            status_code=500,
            detail="Unable to record flashcard review.",
        ) from error


# ============================================
# DELETE DECK
# ============================================

@router.delete("/decks/{deck_id}")
def delete_deck(
    deck_id: str,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
):

    deck = get_owned_deck(
        db,
        deck_id,
        current_student.id,
    )

    try:
        db.delete(deck)
        db.commit()

        return {
            "status": "success",
            "message": "Flashcard deck deleted.",
            "deck_id": deck_id,
        }

    except Exception as error:
        db.rollback()

        logger.exception(
            "Failed to delete flashcard deck."
        )

        raise HTTPException(
            status_code=500,
            detail="Unable to delete flashcard deck.",
        ) from error


# ============================================
# FLASHCARD ANALYTICS
# ============================================

@router.get("/stats")
def get_flashcard_statistics(
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
):

    decks = (
        db.query(FlashcardDeck)
        .filter(
            FlashcardDeck.student_id == current_student.id
        )
        .all()
    )

    reviews = (
        db.query(FlashcardReview)
        .filter(
            FlashcardReview.student_id == current_student.id
        )
        .order_by(
            FlashcardReview.reviewed_at.asc()
        )
        .all()
    )

    total_cards = 0
    learned_cards = 0
    revision_cards = 0

    unique_reviewed_cards = set()

    # Calculate current card status.
    for deck in decks:
        for card in deck.cards or []:

            total_cards += 1

            if card.get("status") == "learned":
                learned_cards += 1
            else:
                revision_cards += 1

    # Calculate review history and daily activity.
    daily_activity = {}

    for review in reviews:

        unique_reviewed_cards.add(
            (review.deck_id, review.card_id)
        )

        day = review.reviewed_at.date().isoformat()

        daily_activity[day] = (
            daily_activity.get(day, 0) + 1
        )

    # Generate the last seven days of activity.
    today = datetime.now(timezone.utc).date()

    weekly_activity = []

    for offset in range(6, -1, -1):

        day = today - timedelta(days=offset)

        day_key = day.isoformat()

        weekly_activity.append({
            "date": day_key,
            "reviews": daily_activity.get(day_key, 0),
        })

    # Calculate mastery percentage.
    mastery_percentage = (
        round(
            (learned_cards / total_cards) * 100,
            2,
        )
        if total_cards
        else 0
    )

    return {
        "status": "success",

        "statistics": {
            "total_decks": len(decks),
            "total_cards": total_cards,
            "learned_cards": learned_cards,
            "revision_cards": revision_cards,
            "review_events": len(reviews),
            "unique_cards_reviewed": len(
                unique_reviewed_cards
            ),
            "mastery_percentage": mastery_percentage,
        },

        "weekly_activity": weekly_activity,
    }
