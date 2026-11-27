
import logging
import uuid

from pathlib import Path
from typing import Any

from fastapi import (
    APIRouter,
    UploadFile,
    File,
    HTTPException,
    Depends,
    Query,
)
from pydantic import BaseModel, Field
from sqlalchemy import func, desc
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.security import get_current_student
from app.models import QuizAttempt, Student

from app.services.pdf_processor import extract_pdf_text
from app.services.text_chunker import chunk_text
from app.services.document_qa import answer_document_question
from app.services.exam_analyzer import analyze_exam_topics
from app.services.quiz_generator import generate_quiz
from app.services.flashcard_generator import generate_flashcards

from app.rag.embedding_service import generate_embeddings
from app.rag.vector_store import (
    store_document_chunks,
    get_collection,
    delete_student_document,
)


router = APIRouter(
    prefix="/api/documents",
    tags=["Documents"]
)

logger = logging.getLogger(__name__)


# ============================================
# REQUEST SCHEMAS
# ============================================

class DocumentQuestionRequest(BaseModel):
    question: str = Field(min_length=1, max_length=5000)
    top_k: int = Field(default=5, ge=1, le=10)


class ExamAnalysisRequest(BaseModel):
    pass


class GenerateQuizRequest(BaseModel):
    num_questions: int = Field(default=10, ge=1, le=30)
    difficulty: str = "mixed"


class GenerateFlashcardsRequest(BaseModel):
    num_cards: int = Field(default=10, ge=1, le=40)
    difficulty: str = "mixed"


class SubmitQuizRequest(BaseModel):
    quiz_id: str
    answers: dict[str, str]


# ============================================
# TEMPORARY QUIZ SESSION STORAGE
# ============================================

# Correct answers remain private on the backend.
# Completed attempts are stored in PostgreSQL.
# Active sessions remain in memory and are lost
# if the backend restarts.

quiz_sessions: dict[str, dict[str, Any]] = {}


# ============================================
# HELPER: VERIFY DOCUMENT OWNERSHIP
# ============================================

def ensure_document_owned(
    document_id: str,
    student_id: str,
) -> None:
    """
    Verify that a document belongs to the authenticated student.
    """

    collection = get_collection()

    stored_data = collection.get(
        where={
            "$and": [
                {"document_id": document_id},
                {"student_id": student_id},
            ]
        },
        include=["metadatas"],
    )

    if not stored_data.get("ids"):
        raise HTTPException(
            status_code=404,
            detail="Document not found in your account."
        )


# ============================================
# HELPER: GET DOCUMENT FILENAME
# ============================================

def get_document_filename(
    document_id: str,
    student_id: str,
) -> str:
    """
    Retrieve the filename only from the student's own document.
    """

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

    metadatas = stored_data.get("metadatas") or []

    if not metadatas or not metadatas[0]:
        raise ValueError("Unable to find the original document.")

    filename = metadatas[0].get("filename")

    if not filename:
        raise ValueError("Document filename is missing.")

    return filename


# ============================================
# PDF UPLOAD
# ============================================

@router.post("/upload")
async def upload_document(
    file: UploadFile = File(...),
    current_student: Student = Depends(get_current_student),
):

    document_id = str(uuid.uuid4())
    saved_path = None

    try:
        if not file.filename:
            raise HTTPException(
                status_code=400,
                detail="Filename is required."
            )

        if Path(file.filename).suffix.lower() != ".pdf":
            raise HTTPException(
                status_code=400,
                detail="Only PDF files are supported."
            )

        max_size = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
        file_content = await file.read(max_size + 1)

        if len(file_content) > max_size:
            raise HTTPException(
                status_code=413,
                detail=(
                    f"File exceeds the "
                    f"{settings.MAX_UPLOAD_SIZE_MB} MB limit."
                )
            )

        if not file_content.startswith(b"%PDF-"):
            raise HTTPException(
                status_code=400,
                detail="The uploaded file is not a valid PDF."
            )

        upload_dir = Path(settings.UPLOAD_DIR)
        upload_dir.mkdir(parents=True, exist_ok=True)

        safe_filename = f"{document_id}.pdf"
        saved_path = upload_dir / safe_filename

        saved_path.write_bytes(file_content)

        pages = extract_pdf_text(str(saved_path))

        chunks = chunk_text(
            pages,
            chunk_size=settings.CHUNK_SIZE,
            chunk_overlap=settings.CHUNK_OVERLAP,
        )

        if not chunks:
            raise ValueError("No readable text chunks were generated.")

        texts = [chunk["text"] for chunk in chunks]
        embeddings = generate_embeddings(texts)

        stored_count = store_document_chunks(
            chunks=chunks,
            embeddings=embeddings,
            document_id=document_id,
            filename=file.filename,
            student_id=current_student.id,
        )

        document = {
            "document_id": document_id,
            "filename": file.filename,
            "pages_processed": len(pages),
            "chunks_created": len(chunks),
            "chunks_stored": stored_count,
            "file_size": len(file_content),
        }

        logger.info(
            "Document uploaded successfully: %s by student %s",
            document_id,
            current_student.id,
        )

        return {
            "status": "success",
            "message": "PDF uploaded and processed successfully.",
            "document": document,
        }

    except HTTPException:
        if saved_path and saved_path.exists():
            saved_path.unlink()
        raise

    except ValueError as error:
        if saved_path and saved_path.exists():
            saved_path.unlink()

        raise HTTPException(
            status_code=400,
            detail=str(error),
        ) from error

    except Exception as error:
        logger.exception("Document upload failed.")

        if saved_path and saved_path.exists():
            saved_path.unlink()

        raise HTTPException(
            status_code=500,
            detail="Unable to process the uploaded PDF.",
        ) from error

    finally:
        await file.close()


# ============================================
# ASK QUESTIONS ABOUT A DOCUMENT
# ============================================

@router.post("/{document_id}/ask")
async def ask_document(
    document_id: str,
    request: DocumentQuestionRequest,
    current_student: Student = Depends(get_current_student),
):

    try:
        if not request.question.strip():
            raise HTTPException(
                status_code=400,
                detail="Question cannot be empty.",
            )

        ensure_document_owned(
            document_id=document_id,
            student_id=current_student.id,
        )

        result = await answer_document_question(
            document_id=document_id,
            student_id=current_student.id,
            question=request.question,
            top_k=request.top_k,
        )

        return result

    except HTTPException:
        raise

    except ValueError as error:
        raise HTTPException(
            status_code=404,
            detail=str(error),
        ) from error

    except Exception as error:
        logger.exception("Document question answering failed.")

        raise HTTPException(
            status_code=500,
            detail="Unable to answer the document question.",
        ) from error


# ============================================
# EXAM ANALYSIS
# ============================================

@router.post("/{document_id}/analyze-exam")
def analyze_document_for_exam(
    document_id: str,
    request: ExamAnalysisRequest,
    current_student: Student = Depends(get_current_student),
):

    try:
        ensure_document_owned(
            document_id=document_id,
            student_id=current_student.id,
        )

        result = analyze_exam_topics(
            document_id=document_id,
            student_id=current_student.id,
        )

        return result

    except HTTPException:
        raise

    except ValueError as error:
        raise HTTPException(
            status_code=404,
            detail=str(error),
        ) from error

    except Exception as error:
        logger.exception("Exam analysis failed.")

        raise HTTPException(
            status_code=500,
            detail="Unable to analyze the document.",
        ) from error


# ============================================
# GENERATE PRACTICE QUIZ
# ============================================

@router.post("/{document_id}/generate-quiz")
def generate_document_quiz(
    document_id: str,
    request: GenerateQuizRequest,
    current_student: Student = Depends(get_current_student),
):

    try:
        ensure_document_owned(
            document_id=document_id,
            student_id=current_student.id,
        )

        quiz_data = generate_quiz(
            document_id=document_id,
            student_id=current_student.id,
            num_questions=request.num_questions,
            difficulty=request.difficulty,
        )

        quiz_id = str(uuid.uuid4())

        # Complete quiz data and correct answers remain private.
        quiz_sessions[quiz_id] = {
            **quiz_data,
            "document_id": document_id,
            "student_id": current_student.id,
            "provider": "openai",
        }

        public_questions = []

        for question in quiz_data["questions"]:
            public_questions.append({
                "question_number": question["question_number"],
                "question": question["question"],
                "options": question["options"],
                "difficulty": question["difficulty"],
                "source_pages": question["source_pages"],
            })

        return {
            "status": "success",
            "quiz_id": quiz_id,
            "document_id": document_id,
            "total_questions": len(public_questions),
            "difficulty": quiz_data["difficulty"],
            "questions": public_questions,
        }

    except HTTPException:
        raise

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        ) from error

    except RuntimeError as error:
        raise HTTPException(
            status_code=500,
            detail=str(error),
        ) from error

    except Exception as error:
        logger.exception("Quiz generation failed.")

        raise HTTPException(
            status_code=500,
            detail="Unable to generate the quiz.",
        ) from error


# ============================================
# GENERATE AI FLASHCARDS
# ============================================

@router.post("/{document_id}/generate-flashcards")
def generate_document_flashcards(
    document_id: str,
    request: GenerateFlashcardsRequest,
    current_student: Student = Depends(get_current_student),
):

    try:
        ensure_document_owned(
            document_id=document_id,
            student_id=current_student.id,
        )

        flashcard_data = generate_flashcards(
            document_id=document_id,
            student_id=current_student.id,
            num_cards=request.num_cards,
            difficulty=request.difficulty,
        )

        return {
            "status": "success",
            "document_id": document_id,
            "provider": "openai",
            "requested_cards": flashcard_data["requested_cards"],
            "generated_cards": flashcard_data["generated_cards"],
            "difficulty": flashcard_data["difficulty"],
            "context_was_limited": flashcard_data["context_was_limited"],
            "flashcards": flashcard_data["flashcards"],
        }

    except HTTPException:
        raise

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        ) from error

    except RuntimeError as error:
        logger.exception("Flashcard generation failed.")

        raise HTTPException(
            status_code=500,
            detail=str(error),
        ) from error

    except Exception as error:
        logger.exception("Unexpected flashcard generation error.")

        raise HTTPException(
            status_code=500,
            detail="Unable to generate flashcards.",
        ) from error


# ============================================
# SUBMIT AND EVALUATE QUIZ
# ============================================

@router.post("/submit-quiz")
def submit_quiz(
    request: SubmitQuizRequest,
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
):

    quiz_data = quiz_sessions.get(request.quiz_id)

    if not quiz_data:
        raise HTTPException(
            status_code=404,
            detail="Quiz session not found or expired.",
        )

    # A quiz session belongs only to its creator.
    if quiz_data.get("student_id") != current_student.id:
        raise HTTPException(
            status_code=404,
            detail="Quiz session not found or expired.",
        )

    questions = quiz_data["questions"]

    document_id = quiz_data.get("document_id")
    provider = quiz_data.get("provider")
    difficulty = quiz_data.get("difficulty")

    if not document_id or not provider or not difficulty:
        raise HTTPException(
            status_code=500,
            detail="Quiz session is missing required metadata.",
        )

    valid_question_numbers = {
        str(question["question_number"])
        for question in questions
    }

    if set(request.answers.keys()) - valid_question_numbers:
        raise HTTPException(
            status_code=400,
            detail="Submitted answers contain invalid question numbers.",
        )

    valid_options = {"A", "B", "C", "D"}

    for question_number, answer in request.answers.items():
        if answer not in valid_options:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid answer for question {question_number}.",
            )

    results = []
    score = 0

    for question in questions:
        question_number = str(question["question_number"])
        correct_answer = question["correct_answer"]
        student_answer = request.answers.get(question_number)

        is_correct = student_answer == correct_answer

        if is_correct:
            score += 1

        results.append({
            "question_number": question["question_number"],
            "question": question["question"],
            "student_answer": student_answer,
            "correct_answer": correct_answer,
            "is_correct": is_correct,
            "explanation": question["explanation"],
            "source_pages": question["source_pages"],
        })

    total_questions = len(questions)

    percentage = (
        round((score / total_questions) * 100, 2)
        if total_questions
        else 0
    )

    # Retrieve filename from the authenticated student's document.
    try:
        filename = get_document_filename(
            document_id=document_id,
            student_id=current_student.id,
        )

    except ValueError as error:
        raise HTTPException(
            status_code=404,
            detail=str(error),
        ) from error

    except Exception as error:
        logger.exception("Unable to retrieve quiz document filename.")

        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve the original document.",
        ) from error

    # Save the attempt with its owner.
    attempt = QuizAttempt(
        id=str(uuid.uuid4()),
        student_id=current_student.id,
        quiz_id=request.quiz_id,
        document_id=document_id,
        filename=filename,
        provider=provider,
        difficulty=difficulty,
        score=score,
        total_questions=total_questions,
        percentage=percentage,
        results=results,
    )

    try:
        db.add(attempt)
        db.commit()
        db.refresh(attempt)

    except Exception as error:
        db.rollback()

        logger.exception("Failed to save quiz attempt.")

        raise HTTPException(
            status_code=500,
            detail="Quiz was evaluated, but its result could not be saved.",
        ) from error

    # Delete active session only after successful database save.
    del quiz_sessions[request.quiz_id]

    logger.info(
        "Quiz attempt saved: %s | Student: %s | Score: %s/%s",
        request.quiz_id,
        current_student.id,
        score,
        total_questions,
    )

    return {
        "status": "success",
        "message": "Quiz submitted and result saved successfully.",
        "quiz_id": request.quiz_id,
        "document_id": document_id,
        "filename": filename,
        "provider": provider,
        "difficulty": difficulty,
        "score": score,
        "total_questions": total_questions,
        "percentage": percentage,
        "results": results,
    }


# ============================================
# QUIZ HISTORY
# ============================================

@router.get("/quiz-history")
def get_quiz_history(
    limit: int = Query(default=20, ge=1, le=100),
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
):

    try:
        attempts = (
            db.query(QuizAttempt)
            .filter(
                QuizAttempt.student_id == current_student.id
            )
            .order_by(desc(QuizAttempt.created_at))
            .limit(limit)
            .all()
        )

        history = []

        for attempt in attempts:
            history.append({
                "id": attempt.id,
                "quiz_id": attempt.quiz_id,
                "document_id": attempt.document_id,
                "filename": attempt.filename,
                "provider": attempt.provider,
                "difficulty": attempt.difficulty,
                "score": attempt.score,
                "total_questions": attempt.total_questions,
                "percentage": attempt.percentage,
                "created_at": attempt.created_at,
                "results": attempt.results,
            })

        return {
            "status": "success",
            "total_attempts_returned": len(history),
            "history": history,
        }

    except Exception as error:
        logger.exception("Unable to retrieve quiz history.")

        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve quiz history.",
        ) from error


# ============================================
# QUIZ PERFORMANCE STATISTICS
# ============================================

@router.get("/quiz-history/stats")
def get_quiz_statistics(
    db: Session = Depends(get_db),
    current_student: Student = Depends(get_current_student),
):

    try:
        student_attempts = db.query(QuizAttempt).filter(
            QuizAttempt.student_id == current_student.id
        )

        stats = student_attempts.with_entities(
            func.count(QuizAttempt.id).label("total_attempts"),
            func.avg(QuizAttempt.percentage).label("average_percentage"),
            func.sum(QuizAttempt.score).label("total_correct_answers"),
            func.sum(QuizAttempt.total_questions).label("total_questions"),
        ).first()

        total_attempts = stats.total_attempts or 0
        average_percentage = stats.average_percentage or 0
        total_correct = stats.total_correct_answers or 0
        total_questions = stats.total_questions or 0

        best_attempt = (
            student_attempts
            .order_by(
                desc(QuizAttempt.percentage),
                desc(QuizAttempt.created_at),
            )
            .first()
        )

        return {
            "status": "success",
            "statistics": {
                "total_attempts": total_attempts,
                "average_percentage": round(
                    float(average_percentage), 2
                ),
                "total_correct_answers": total_correct,
                "total_questions_answered": total_questions,
                "best_percentage": (
                    best_attempt.percentage
                    if best_attempt
                    else 0
                ),
            },
        }

    except Exception as error:
        logger.exception("Unable to calculate quiz statistics.")

        raise HTTPException(
            status_code=500,
            detail="Unable to calculate quiz statistics.",
        ) from error


# ============================================
# LIST UPLOADED DOCUMENTS
# ============================================

@router.get("/")
def list_documents(
    current_student: Student = Depends(get_current_student),
):

    try:
        collection = get_collection()

        stored_data = collection.get(
            where={"student_id": current_student.id},
            include=["metadatas"],
        )

        documents = {}

        for metadata in stored_data.get("metadatas") or []:

            if not metadata:
                continue

            document_id = metadata.get("document_id")
            filename = metadata.get("filename")

            if not document_id or not filename:
                continue

            if document_id not in documents:
                documents[document_id] = {
                    "document_id": document_id,
                    "filename": filename,
                    "chunks_count": 0,
                    "pages": set(),
                }

            documents[document_id]["chunks_count"] += 1

            page = metadata.get("page")

            if page is not None:
                documents[document_id]["pages"].add(page)

        result = []

        for document in documents.values():
            document["pages"] = sorted(document["pages"])

            document["pages_processed"] = len(
                document["pages"]
            )

            result.append(document)

        result.sort(
            key=lambda item: item["filename"].lower()
        )

        return {
            "status": "success",
            "total_documents": len(result),
            "documents": result,
        }

    except Exception as error:
        logger.exception("Failed to retrieve documents.")

        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve documents.",
        ) from error


# ============================================
# DELETE AN UPLOADED DOCUMENT
# ============================================

@router.delete("/{document_id}")
def delete_document(
    document_id: str,
    current_student: Student = Depends(get_current_student),
):
    """
    Delete a document belonging to the authenticated student.

    Removes:
    1. Its ChromaDB chunks.
    2. Its locally stored PDF.
    3. Active quiz sessions belonging to this document.

    Completed quiz history is preserved.
    """

    try:
        # 1. Verify document ownership.
        ensure_document_owned(
            document_id=document_id,
            student_id=current_student.id,
        )

        # 2. Resolve the upload directory and PDF path safely.
        upload_dir = Path(settings.UPLOAD_DIR).resolve()
        pdf_path = (upload_dir / f"{document_id}.pdf").resolve()

        if pdf_path.parent != upload_dir:
            raise HTTPException(
                status_code=400,
                detail="Invalid document ID.",
            )

        # 3. Delete only this student's ChromaDB chunks.
        deleted_chunks = delete_student_document(
            document_id=document_id,
            student_id=current_student.id,
        )

        # 4. Remove the locally stored PDF, if it exists.
        if pdf_path.exists():
            pdf_path.unlink()

        # 5. Remove active quiz sessions for this document
        # belonging to the authenticated student.
        sessions_to_remove = [
            quiz_id
            for quiz_id, session in quiz_sessions.items()
            if (
                session.get("document_id") == document_id
                and session.get("student_id") == current_student.id
            )
        ]

        for quiz_id in sessions_to_remove:
            del quiz_sessions[quiz_id]

        logger.info(
            "Document deleted: %s | Student: %s | Chunks: %s",
            document_id,
            current_student.id,
            deleted_chunks,
        )

        return {
            "status": "success",
            "message": "Document deleted successfully.",
            "document_id": document_id,
            "deleted_chunks": deleted_chunks,
        }

    except HTTPException:
        raise

    except Exception as error:
        logger.exception("Document deletion failed.")

        raise HTTPException(
            status_code=500,
            detail="Unable to delete the document.",
        ) from error
