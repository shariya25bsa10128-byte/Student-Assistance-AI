
import pymupdf
from pathlib import Path
from typing import Any


def extract_pdf_text(file_path: str) -> list[dict[str, Any]]:
    """
    Extract text from a PDF while preserving page numbers.
    """

    path = Path(file_path)

    if not path.exists():
        raise FileNotFoundError(
            f"PDF file not found: {file_path}"
        )

    if path.suffix.lower() != ".pdf":
        raise ValueError("Only PDF files are supported.")

    extracted_pages = []

    try:
        with pymupdf.open(path) as document:

            if document.is_encrypted:
                raise ValueError(
                    "Password-protected PDFs are not supported yet."
                )

            if document.page_count == 0:
                raise ValueError("The PDF contains no pages.")

            for page_number, page in enumerate(document, start=1):
                page_text = page.get_text("text").strip()

                if page_text:
                    extracted_pages.append({
                        "page": page_number,
                        "text": page_text
                    })

        if not extracted_pages:
            raise ValueError(
                "No readable text found. This may be a scanned PDF."
            )

        return extracted_pages

    except pymupdf.FileDataError as error:
        raise ValueError(
            "The uploaded file is not a valid readable PDF."
        ) from error
