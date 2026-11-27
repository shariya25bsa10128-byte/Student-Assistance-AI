
from app.rag.embedding_service import generate_embeddings
from app.rag.vector_store import (
    store_document_chunks,
    search_documents
)


def test_vector_store():

    document_id = "test_document_001"

    chunks = [
        {
            "chunk_id": 1,
            "text": "Aerodynamics studies airflow around objects.",
            "metadata": {"page": 1}
        },
        {
            "chunk_id": 2,
            "text": "Reynolds number determines whether airflow is laminar or turbulent.",
            "metadata": {"page": 2}
        },
        {
            "chunk_id": 3,
            "text": "Machine learning allows computers to learn from data.",
            "metadata": {"page": 3}
        }
    ]

    texts = [chunk["text"] for chunk in chunks]

    embeddings = generate_embeddings(texts)

    stored_count = store_document_chunks(
        chunks=chunks,
        embeddings=embeddings,
        document_id=document_id,
        filename="test_aerodynamics.pdf"
    )

    print("\nVector storage successful!")
    print(f"Chunks stored: {stored_count}")

    query = "What determines laminar and turbulent airflow?"

    query_embedding = generate_embeddings([query])[0]

    results = search_documents(
        query_embedding=query_embedding,
        document_id=document_id,
        top_k=2
    )

    print("\nSemantic search results:")

    for result in results:
        print("\n-------------------------")
        print(f"Page: {result['metadata']['page']}")
        print(f"Distance: {result['distance']:.4f}")
        print(f"Text: {result['text']}")

    assert stored_count == 3
    assert len(results) > 0

    print("\nVector database test passed!")


if __name__ == "__main__":
    test_vector_store()
