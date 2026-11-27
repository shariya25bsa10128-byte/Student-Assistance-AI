
from app.rag.embedding_service import generate_embeddings


def test_embedding_service():

    sample_texts = [
        "Aerodynamics is the study of airflow around objects.",
        "Machine learning allows computers to learn from data.",
        "The Reynolds number determines the flow regime."
    ]

    embeddings = generate_embeddings(sample_texts)

    print("\nEmbedding generation successful!")

    print(f"Number of embeddings: {len(embeddings)}")
    print(f"Embedding dimensions: {len(embeddings[0])}")

    for index, embedding in enumerate(embeddings):
        print(
            f"Text {index + 1}: "
            f"{len(embedding)} numerical values"
        )


if __name__ == "__main__":
    test_embedding_service()
