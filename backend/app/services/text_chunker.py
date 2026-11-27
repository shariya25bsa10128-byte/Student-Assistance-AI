
from typing import Any


def chunk_text(
    pages: list[dict[str, Any]],
    chunk_size: int = 1000,
    chunk_overlap: int = 200
) -> list[dict[str, Any]]:
    """
    Divide extracted PDF text into overlapping chunks.

    Each chunk preserves its source page number.
    """

    if chunk_size <= 0:
        raise ValueError("Chunk size must be greater than zero.")

    if chunk_overlap < 0:
        raise ValueError("Chunk overlap cannot be negative.")

    if chunk_overlap >= chunk_size:
        raise ValueError("Chunk overlap must be smaller than chunk size.")

    chunks = []
    step = chunk_size - chunk_overlap

    for page_data in pages:
        page_number = page_data["page"]
        page_text = page_data["text"].strip()

        if not page_text:
            continue

        start = 0

        while start < len(page_text):
            end = start + chunk_size
            chunk_content = page_text[start:end].strip()

            if chunk_content:
                chunks.append({
                    "chunk_id": len(chunks) + 1,
                    "text": chunk_content,
                    "metadata": {
                        "page": page_number,
                        "source": "uploaded_pdf"
                    }
                })

            start += step

    return chunks
