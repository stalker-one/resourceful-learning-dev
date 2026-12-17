"""HTTP surface of ``skill-quest-quiz`` (mounted at ``/tools/skill-quest-quiz``).

``POST /generate`` answers with questions **including their answers** — the server stores those for
marking and never forwards them to the browser. There is no ``/mark``: a four-option quiz is marked
by comparing an index, which the server does itself.
"""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Request

from app.core.auth import CurrentUser
from app.core.llm import LlmService, get_llm
from app.tools.skill_quest_quiz import service
from app.tools.skill_quest_quiz.schemas import QuizBatch, QuizInput

router = APIRouter()


@router.get("/info")
async def info(request: Request) -> dict[str, str]:
    return {"tool": service.KEY, "version": request.app.state.tools.specs[service.KEY].version}


@router.post("/generate", response_model=QuizBatch, response_model_by_alias=True)
async def generate(
    payload: QuizInput,
    user: CurrentUser,
    llm: Annotated[LlmService, Depends(get_llm)],
) -> QuizBatch:
    """A batch of questions for one topic. The caller decides what to keep and for how long."""
    return await service.build_batch(llm, payload)


__all__ = ["router"]
