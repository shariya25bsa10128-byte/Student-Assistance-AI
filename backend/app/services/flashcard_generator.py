
import json
import logging
import re
from typing import Any

from app.llm.factory import get_ai_model
from app.rag.vector_store import get_collection

logger = logging.getLogger(__name__)


# ============================================
# RETRIEVE DOCUMENT CONTENT
# ============================================

def get_flashcard_document_content(
    document_id: str,
    student_id: str,
) -> list[dict[str, Any]]:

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
        raise ValueError("No content found for this document.")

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


# ============================================
# EXTRACT JSON FROM AI RESPONSE
# ============================================

def extract_flashcard_json(response_content: Any) -> dict:

    if isinstance(response_content, list):
        response_content = "\n".join(
            item.get("text", "")
            for item in response_content
            if isinstance(item, dict)
            and item.get("type") == "text"
        )

    if not isinstance(response_content, str):
        raise ValueError("AI returned an unsupported response format.")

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
            raise ValueError("AI did not return valid JSON.")

        try:
            return json.loads(content[start:end + 1])

        except json.JSONDecodeError as error:
            raise ValueError(
                "AI returned malformed flashcard JSON."
            ) from error


# ============================================
# VALIDATE FLASHCARDS
# ============================================

def validate_flashcards(
    flashcard_data: dict,
    num_cards: int,
) -> list[dict]:

    cards = flashcard_data.get("flashcards")

    if not isinstance(cards, list):
        raise ValueError("AI response does not contain flashcards.")

    if len(cards) != num_cards:
        raise ValueError(
            f"Expected {num_cards} flashcards, received {len(cards)}."
        )

    validated_cards = []

    for index, card in enumerate(cards, start=1):

        if not isinstance(card, dict):
            raise ValueError(f"Flashcard {index} has an invalid format.")

        front = card.get("front")
        back = card.get("back")
        difficulty = card.get("difficulty")
        source_pages = card.get("source_pages", [])

        if not isinstance(front, str) or not front.strip():
            raise ValueError(
                f"Flashcard {index} has an empty question."
            )

        if not isinstance(back, str) or not back.strip():
            raise ValueError(
                f"Flashcard {index} has an empty answer."
            )

        if difficulty not in ["easy", "medium", "hard"]:
            raise ValueError(
                f"Flashcard {index} has invalid difficulty."
            )

        if not isinstance(source_pages, list):
            raise ValueError(
                f"Flashcard {index} has invalid source pages."
            )

        if not all(
            isinstance(page, int) and page > 0
            for page in source_pages
        ):
            raise ValueError(
                f"Flashcard {index} has invalid page numbers."
            )

        validated_cards.append({
            "card_number": index,
            "front": front.strip(),
            "back": back.strip(),
            "difficulty": difficulty,
            "source_pages": sorted(set(source_pages)),
        })

    return validated_cards


# ============================================
# GENERATE FLASHCARDS
# ============================================

def generate_flashcards(
    document_id: str,
    student_id: str,
    num_cards: int = 10,
    difficulty: str = "mixed",
) -> dict:

    if not document_id or not document_id.strip():
        raise ValueError("Document ID is required.")

    if not student_id or not student_id.strip():
        raise ValueError("Student ID is required.")

    if not 1 <= num_cards <= 40:
        raise ValueError("Flashcard count must be between 1 and 40.")

    allowed_difficulties = [
        "easy",
        "medium",
        "hard",
        "mixed",
    ]

    if difficulty not in allowed_difficulties:
        raise ValueError(
            "Difficulty must be easy, medium, hard or mixed."
        )

    # Retrieve only the authenticated student's document.
    chunks = get_flashcard_document_content(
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
        "Create a balanced mixture of easy, medium and hard cards."
        if difficulty == "mixed"
        else f"Make every flashcard {difficulty} difficulty."
    )

    system_prompt = """
You are an expert academic flashcard generation assistant.

Generate useful revision flashcards using ONLY the supplied
document material.

STRICT RULES:

1. Every card must be grounded in the supplied document.
2. Never invent facts, formulas or definitions.
3. Do not use outside knowledge.
4. Each front must contain one clear question or concept.
5. Each back must contain its accurate, concise answer.
6. Answers should be useful for exam revision.
7. Avoid duplicate and nearly identical cards.
8. Preserve important technical terminology and formulas.
9. Assign the correct source page numbers.
10. Follow the requested difficulty.
11. Return valid JSON only.
12. Generate exactly the requested number of cards.
13. If the document does not support enough meaningful cards,
    return fewer cards rather than inventing content.

Required JSON structure:

{
  "flashcards": [
    {
      "front": "What is Reynolds number?",
      "back": "A dimensionless quantity representing the ratio of inertial forces to viscous forces.",
      "difficulty": "easy",
      "source_pages": [2]
    }
  ]
}
"""

    user_prompt = f"""
Generate up to {num_cards} academic flashcards.

Difficulty requirement:
{difficulty_instruction}

Document material:

{context}

Return only the requested JSON structure.
"""

    try:
        model = get_ai_model()

        response = model.invoke([
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ])

        flashcard_data = extract_flashcard_json(
            response.content
        )

        raw_cards = flashcard_data.get("flashcards", [])

        if not isinstance(raw_cards, list) or not raw_cards:
            raise ValueError(
                "The document does not contain enough material "
                "to generate useful flashcards."
            )

        cards = validate_flashcards(
            flashcard_data,
            len(raw_cards),
        )

        return {
            "status": "success",
            "document_id": document_id,
            "provider": "openai",
            "requested_cards": num_cards,
            "generated_cards": len(cards),
            "difficulty": difficulty,
            "context_was_limited": context_was_limited,
            "flashcards": cards,
        }

    except ValueError:
        raise

    except Exception as error:
        logger.exception("Flashcard generation failed.")

        raise RuntimeError(
            "Unable to generate flashcards. Please try again."
        ) from error
