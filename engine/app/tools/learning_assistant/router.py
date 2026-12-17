"""``/tools/learning-assistant`` routes (#1254).

``POST /reply`` — the assistant's reply to one message, picking only from the server's candidates.
Inline: one small call, well inside the server's read timeout.
"""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends

from app.core.auth import CurrentUser
from app.core.llm import LlmService, get_llm
from app.tools.learning_assistant import service
from app.tools.learning_assistant.schemas import Reply, ReplyInput

router = APIRouter()


@router.post("/reply", response_model=Reply, response_model_by_alias=True)
async def reply(
    payload: ReplyInput,
    user: CurrentUser,
    llm: Annotated[LlmService, Depends(get_llm)],
) -> Reply:
    _ = user
    return await service.reply(llm, payload)


__all__ = ["router"]
