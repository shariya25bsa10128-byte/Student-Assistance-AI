
from app.core.config import settings

# Load the embedding model only when first needed.
_embedding_model = None


def get_embedding_model():
    global _embedding_model

    if _embedding_model is None:
        # Import heavy libraries only when an embedding is requested.
        from sentence_transformers import SentenceTransformer

        model_name = settings.EMBEDDING_MODEL
        print(f"Loading embedding model: {model_name}")

        _embedding_model = SentenceTransformer(model_name)

        print("Embedding model loaded successfully.")

    return _embedding_model


def generate_embeddings(texts: list[str]) -> list[list[float]]:
    """Convert text chunks into numerical embeddings."""

    if not texts:
        raise ValueError("No text provided for embedding generation.")

    if not all(isinstance(text, str) and text.strip() for text in texts):
        raise ValueError("Every input must be a non-empty string.")

    model = get_embedding_model()

    embeddings = model.encode(
        texts,
        convert_to_numpy=True,
        normalize_embeddings=True,
        show_progress_bar=False,
    )

    return embeddings.tolist()


def generate_single_embedding(text: str) -> list[float]:
    """Generate an embedding for a single text."""

    return generate_embeddings([text])[0]
