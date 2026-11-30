
from app.core.config import settings


# ============================================
# LAZY-LOADED EMBEDDING MODEL
# ============================================

_embedding_model = None


def get_embedding_model():
    """
    Load the SentenceTransformer model only when
    embeddings are actually required.
    """
    global _embedding_model

    if _embedding_model is None:
        print("Loading embedding model...")

        # Import heavy dependency only when needed
        from sentence_transformers import SentenceTransformer

        model_name = settings.EMBEDDING_MODEL

        _embedding_model = SentenceTransformer(model_name)

        print("Embedding model loaded successfully.")

    return _embedding_model


# ============================================
# GENERATE MULTIPLE EMBEDDINGS
# ============================================

def generate_embeddings(texts: list[str]) -> list[list[float]]:
    """
    Convert a list of text chunks into numerical embeddings.
    """

    if not texts:
        raise ValueError("No text provided for embedding generation.")

    if not all(
        isinstance(text, str) and text.strip()
        for text in texts
    ):
        raise ValueError(
            "Every input must be a non-empty string."
        )

    model = get_embedding_model()

    embeddings = model.encode(
        texts,
        convert_to_numpy=True,
        normalize_embeddings=True,
        show_progress_bar=False
    )

    return embeddings.tolist()


# ============================================
# GENERATE SINGLE EMBEDDING
# ============================================

def generate_single_embedding(text: str) -> list[float]:
    """
    Generate an embedding for a single text.
    """

    if not isinstance(text, str) or not text.strip():
        raise ValueError("Text cannot be empty.")

    return generate_embeddings([text])[0]
