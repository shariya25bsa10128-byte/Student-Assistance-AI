
import json
import logging
import re
from typing import Any

from app.llm.factory import get_ai_model
from app.rag.vector_store import get_collection

logger = logging.getLogger(__name__)


def get_document_content(
    document_id: str,
    student_id: str,
) -> list[dict[str, Any]]:
    """
    Retrieve only document chunks owned by the specified student.
    """

    if not document_id.strip():
        raise ValueError("Document ID is required.")

    if not student_id.strip():
        raise ValueError("Student ID is required.")

    collection = get_collection()

    results = collection.get(
        where={
            "$and": [
                {"document_id": document_id},
                {"student_id": student_id},
            ]
        },
        include=["documents", "metadatas"],
    )

    if not results["ids"]:
        raise ValueError(
            "No content found for this document."
        )

    chunks = []

    for index, chunk_id in enumerate(results["ids"]):
        metadata = results["metadatas"][index] or {}

        chunks.append({
            "chunk_id": chunk_id,
            "text": results["documents"][index],
            "page": metadata.get("page"),
        })

    chunks.sort(
        key=lambda item: (
            item["page"] if item["page"] is not None else 0,
            item["chunk_id"],
        )
    )

    return chunks


def extract_json(response_content: Any) -> dict:
    """
    Extract JSON from the AI response.
    """

    if isinstance(response_content, list):
        response_content = "\n".join(
            item.get("text", "")
            for item in response_content
            if isinstance(item, dict) and item.get("type") == "text"
        )

    if not isinstance(response_content, str):
        raise ValueError(
            "The AI returned an unsupported response format."
        )

    content = response_content.strip()

    content = re.sub(
        r"^```(?:json)?\s*",
        "",
        content,
        flags=re.IGNORECASE,
    )
    content = re.sub(r"\s*```$", "", content)

    try:
        return json.loads(content)
    except json.JSONDecodeError:
        start = content.find("{")
        end = content.rfind("}")

        if start == -1 or end == -1:
            raise ValueError(
                "The AI did not return valid JSON."
            )

        try:
            return json.loads(content[start:end + 1])
        except json.JSONDecodeError as error:
            raise ValueError(
                "The AI returned malformed JSON."
            ) from error


def validate_quiz(
    quiz_data: dict,
    num_questions: int,
) -> list[dict]:
    """
    Validate generated questions before returning them.
    """

    questions = quiz_data.get("questions")

    if not isinstance(questions, list):
        raise ValueError(
            "The AI response does not contain a question list."
        )

    if len(questions) != num_questions:
        raise ValueError(
            f"Expected {num_questions} questions, "
            f"but received {len(questions)}."
        )

    validated_questions = []

    for index, question in enumerate(questions, start=1):
        if not isinstance(question, dict):
            raise ValueError(
                f"Question {index} has an invalid format."
            )

        question_text = question.get("question")
        options = question.get("options")
        correct_answer = question.get("correct_answer")
        explanation = question.get("explanation")
        difficulty = question.get("difficulty")
        source_pages = question.get("source_pages", [])

        if not isinstance(question_text, str) or not question_text.strip():
            raise ValueError(
                f"Question {index} has no question text."
            )

        if not isinstance(options, dict):
            raise ValueError(
                f"Question {index} has invalid options."
            )

        required_options = ["A", "B", "C", "D"]

        if set(options.keys()) != set(required_options):
            raise ValueError(
                f"Question {index} must have exactly four options: A, B, C and D."
            )

        if not all(
            isinstance(options[key], str) and options[key].strip()
            for key in required_options
        ):
            raise ValueError(
                f"Question {index} contains an empty option."
            )

        if correct_answer not in required_options:
            raise ValueError(
                f"Question {index} has an invalid correct answer."
            )

        if not isinstance(explanation, str) or not explanation.strip():
            raise ValueError(
                f"Question {index} is missing its explanation."
            )

        if difficulty not in ["easy", "medium", "hard"]:
            raise ValueError(
                f"Question {index} has an invalid difficulty."
            )

        if not isinstance(source_pages, list):
            raise ValueError(
                f"Question {index} has invalid source page references."
            )

        validated_questions.append({
            "question_number": index,
            "question": question_text.strip(),
            "options": {
                key: options[key].strip()
                for key in required_options
            },
            "correct_answer": correct_answer,
            "explanation": explanation.strip(),
            "difficulty": difficulty,
            "source_pages": source_pages,
        })

    return validated_questions


def generate_quiz(
    document_id: str,
    student_id: str,
    num_questions: int = 10,
    difficulty: str = "mixed",
) -> dict:
    """
    Generate multiple-choice questions from a student's document.

    OpenAI is the only AI provider.
    Correct answers remain private in the backend.
    """

    if not document_id or not document_id.strip():
        raise ValueError("Document ID is required.")

    if not student_id or not student_id.strip():
        raise ValueError("Student ID is required.")

    if not 1 <= num_questions <= 30:
        raise ValueError(
            "Question count must be between 1 and 30."
        )

    allowed_difficulties = ["easy", "medium", "hard", "mixed"]

    if difficulty not in allowed_difficulties:
        raise ValueError(
            "Difficulty must be easy, medium, hard or mixed."
        )

    # Retrieve only this student's document chunks.
    chunks = get_document_content(
        document_id=document_id,
        student_id=student_id,
    )

    context_parts = []

    for chunk in chunks:
        page = chunk["page"] or "Unknown"

        context_parts.append(
            f"[Page {page}]\n{chunk['text']}"
        )

    context = "\n\n".join(context_parts)

    max_context_characters = 45000
    context_was_limited = len(context) > max_context_characters

    context = context[:max_context_characters]

    difficulty_instruction = (
        "Create a balanced mixture of easy, medium and hard questions."
        if difficulty == "mixed"
        else f"Make every question {difficulty} difficulty."
    )

    system_prompt = """
You are an expert academic assessment and question-generation assistant.

Your task is to generate high-quality multiple-choice questions
using ONLY the supplied document excerpts.

STRICT RULES:

1. Questions must be grounded in the supplied document.
2. Never invent facts, formulas, definitions or explanations.
3. Do not use outside knowledge to fill missing information.
4. If the document contains insufficient material for the requested
   number of meaningful questions, generate only the questions
   genuinely supported by the content and report that clearly.
5. Each question must have exactly four options: A, B, C and D.
6. Exactly one option must be correct.
7. Distractors must be plausible but clearly incorrect according
   to the supplied document.
8. Avoid duplicate or nearly identical questions.
9. Provide a clear explanation supported by the document.
10. Include the source page numbers for each question.
11. Use the requested difficulty.
12. Return valid JSON only. Do not use Markdown or code fences.

Required JSON structure:

{
  "questions": [
    {
      "question": "Question text",
      "options": {
        "A": "First option",
        "B": "Second option",
        "C": "Third option",
        "D": "Fourth option"
      },
      "correct_answer": "B",
      "explanation": "Explanation grounded in the document.",
      "difficulty": "easy",
      "source_pages": [1]
    }
  ]
}
"""

    user_prompt = f"""
Generate up to {num_questions} multiple-choice questions.

Difficulty requirement:
{difficulty_instruction}

Document material:

{context}

Return the JSON object using the exact structure requested.
"""

    try:
        model = get_ai_model()

        response = model.invoke([
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ])

        quiz_data = extract_json(response.content)

        questions = validate_quiz(
            quiz_data,
            len(quiz_data.get("questions", [])),
        )

        if not questions:
            raise ValueError(
                "The document does not contain enough material "
                "to generate meaningful questions."
            )

        return {
            "status": "success",
            "document_id": document_id,
            "provider": "openai",
            "requested_questions": num_questions,
            "generated_questions": len(questions),
            "difficulty": difficulty,
            "context_was_limited": context_was_limited,
            "questions": questions,
        }

    except ValueError:
        raise

    except Exception as error:
        logger.exception("Quiz generation failed.")

        raise RuntimeError(
            "Unable to generate the quiz. Please try again."
        ) from error
