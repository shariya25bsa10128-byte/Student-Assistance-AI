
from pathlib import Path
from typing import Any

from app.core.config import settings


# ============================================
# PERSISTENT CHROMADB CLIENT
# ============================================

_chroma_client = None


def get_chroma_client():
    global _chroma_client

    if _chroma_client is None:
        # Import ChromaDB only when vector storage is needed.
        import chromadb

        database_path = Path(settings.CHROMA_DB_DIR)
        database_path.mkdir(parents=True, exist_ok=True)

        _chroma_client = chromadb.PersistentClient(
            path=str(database_path)
        )

    return _chroma_client


# ============================================
# GET DOCUMENT COLLECTION
# ============================================

def get_collection():
    client = get_chroma_client()

    return client.get_or_create_collection(
        name=settings.COLLECTION_NAME,
        metadata={"hnsw:space": "cosine"}
    )


# ============================================
# INPUT VALIDATION
# ============================================

def _validate_identifier(value: str, field_name: str):
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{field_name} cannot be empty.")


def _validate_embedding(
    embedding: list[float],
    field_name: str = "Embedding"
):
    import math

    if not isinstance(embedding, list) or not embedding:
        raise ValueError(f"{field_name} cannot be empty.")

    for value in embedding:
        if (
            isinstance(value, bool)
            or not isinstance(value, (int, float))
            or not math.isfinite(value)
        ):
            raise ValueError(
                f"{field_name} contains an invalid numeric value."
            )


# ============================================
# STORE DOCUMENT CHUNKS
# ============================================

def store_document_chunks(
    chunks: list[dict[str, Any]],
    embeddings: list[list[float]],
    document_id: str,
    filename: str,
    student_id: str,
) -> int:

    if not chunks:
        raise ValueError("No chunks provided.")

    if len(chunks) != len(embeddings):
        raise ValueError(
            "Number of chunks and embeddings must match."
        )

    _validate_identifier(document_id, "Document ID")
    _validate_identifier(filename, "Filename")
    _validate_identifier(student_id, "Student ID")

    for embedding in embeddings:
        _validate_embedding(embedding)

    dimensions = {len(embedding) for embedding in embeddings}

    if len(dimensions) != 1:
        raise ValueError(
            "All embeddings must have the same dimension."
        )

    for chunk in chunks:
        if not isinstance(chunk, dict):
            raise ValueError("Invalid chunk format.")

        if (
            not isinstance(chunk.get("text"), str)
            or not chunk["text"].strip()
        ):
            raise ValueError("Chunk text cannot be empty.")

        metadata = chunk.get("metadata")

        if not isinstance(metadata, dict):
            raise ValueError("Chunk metadata is invalid.")

        if "page" not in metadata:
            raise ValueError("Chunk page metadata is missing.")

        if "chunk_id" not in chunk:
            raise ValueError("Chunk ID is missing.")

    collection = get_collection()

    existing = collection.get(
        where={
            "$and": [
                {"document_id": document_id},
                {"student_id": student_id}
            ]
        }
    )

    if existing["ids"]:
        collection.delete(ids=existing["ids"])

    ids = [
        f"{student_id}_{document_id}_chunk_{chunk['chunk_id']}"
        for chunk in chunks
    ]

    documents = [
        chunk["text"]
        for chunk in chunks
    ]

    metadatas = [
        {
            "document_id": document_id,
            "student_id": student_id,
            "filename": filename,
            "page": int(chunk["metadata"]["page"]),
            "chunk_id": int(chunk["chunk_id"])
        }
        for chunk in chunks
    ]

    collection.add(
        ids=ids,
        documents=documents,
        embeddings=embeddings,
        metadatas=metadatas
    )

    return len(ids)


# ============================================
# SEARCH DOCUMENTS
# ============================================

def search_documents(
    query_embedding: list[float],
    document_id: str,
    student_id: str,
    top_k: int = 5
) -> list[dict[str, Any]]:

    _validate_identifier(document_id, "Document ID")
    _validate_identifier(student_id, "Student ID")
    _validate_embedding(query_embedding, "Query embedding")

    if type(top_k) is not int or not 1 <= top_k <= 10:
        raise ValueError("top_k must be between 1 and 10.")

    collection = get_collection()

    if collection.count() == 0:
        return []

    results = collection.query(
        query_embeddings=[query_embedding],
        n_results=top_k,
        where={
            "$and": [
                {"document_id": document_id},
                {"student_id": student_id}
            ]
        },
        include=[
            "documents",
            "metadatas",
            "distances"
        ]
    )

    matches = []

    result_ids = results.get("ids") or []

    if not result_ids:
        return []

    for index, chunk_id in enumerate(result_ids[0]):
        matches.append({
            "chunk_id": chunk_id,
            "text": results["documents"][0][index],
            "metadata": results["metadatas"][0][index],
            "distance": results["distances"][0][index]
        })

    return matches


# ============================================
# DELETE STUDENT DOCUMENT
# ============================================

def delete_student_document(
    document_id: str,
    student_id: str,
) -> int:

    _validate_identifier(document_id, "Document ID")
    _validate_identifier(student_id, "Student ID")

    collection = get_collection()

    existing = collection.get(
        where={
            "$and": [
                {"document_id": document_id},
                {"student_id": student_id}
            ]
        },
        include=["metadatas"],
    )

    chunk_ids = existing.get("ids") or []

    if not chunk_ids:
        return 0

    collection.delete(ids=chunk_ids)

    return len(chunk_ids)
