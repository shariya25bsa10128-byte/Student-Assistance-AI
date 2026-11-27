
import logging

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from langchain_core.messages import SystemMessage, HumanMessage

from app.llm.factory import get_ai_model

router = APIRouter(prefix="/api/chat", tags=["Chat"])

logger = logging.getLogger(__name__)


class ChatRequest(BaseModel):
    message: str


SYSTEM_INSTRUCTIONS = """
You are an advanced Student Assistance AI.

Your purpose is to help students understand academic subjects,
solve problems, explain concepts, and derive mathematical formulas.

MATHEMATICAL FORMATTING RULES:

1. Always write mathematical equations using valid LaTeX.
2. Use $...$ for inline mathematical expressions.
3. Use $$...$$ for display equations.
4. Never put mathematical equations inside ```math code blocks.
5. Use proper LaTeX commands, including:
   \\frac{}, \\rho, \\mu, \\nu, \\sum, \\int, \\sqrt{}.
6. Show mathematical derivations step by step.
7. Define variables and explain their physical meanings.
8. Keep equations separate from explanatory paragraphs when appropriate.
9. Never write equations as plain unformatted text.
10. Ensure all LaTeX expressions have properly matched braces
    and delimiters.

Give clear, structured, educational answers.
"""


@router.post("/")
async def chat(request: ChatRequest):

    if not request.message.strip():
        raise HTTPException(
            status_code=400,
            detail="Message cannot be empty."
        )

    try:
        logger.info("Starting OpenAI chat request")

        model = get_ai_model()

        response = await model.ainvoke([
            SystemMessage(content=SYSTEM_INSTRUCTIONS),
            HumanMessage(content=request.message)
        ])

        content = response.content

        if isinstance(content, list):
            content = "\n".join(
                item.get("text", "")
                for item in content
                if isinstance(item, dict)
                and item.get("type") == "text"
            )

        logger.info("OpenAI chat request completed successfully")

        return {
            "provider": "openai",
            "response": content
        }

    except ValueError as error:
        logger.exception("OpenAI configuration error")

        raise HTTPException(
            status_code=400,
            detail=str(error)
        )

    except Exception as error:
        logger.exception("OpenAI request failed")

        raise HTTPException(
            status_code=502,
            detail="The AI service could not process your request. Please try again."
        )
