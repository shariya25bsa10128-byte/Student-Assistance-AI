
from langchain_openai import ChatOpenAI

from app.core.config import settings


def get_ai_model(provider: str | None = None):

    if not settings.OPENAI_API_KEY:
        raise ValueError("OpenAI API key is missing.")

    return ChatOpenAI(
        model=settings.OPENAI_MODEL,
        api_key=settings.OPENAI_API_KEY,
    )
