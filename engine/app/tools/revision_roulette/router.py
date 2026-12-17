"""HTTP surface of ``revision-roulette`` (mounted at ``/tools/revision-roulette``).

``POST /spin`` answers from PostgreSQL alone. When the topic it lands on has no cached
"Did you know?" line yet, the learner gets one built from the curriculum and the model is asked
for a better one **after** the response has gone out, so no spin ever waits for a generation.
"""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, BackgroundTasks, Depends, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import CurrentUser
from app.core.db import get_database, get_session
from app.core.llm import LlmService, get_llm
from app.tools.revision_roulette import service
from app.tools.revision_roulette.schemas import SpinInput, SpinResult

router = APIRouter()


@router.get("/info")
async def info(request: Request) -> dict[str, str]:
    return {"tool": service.KEY, "version": request.app.state.tools.specs[service.KEY].version}


async def _warm(
    request: Request, llm: LlmService, candidate: service.Candidate, key_stage: str
) -> None:
    """Background top-up: its own session, because the request's is already closed."""
    database = get_database(request)
    async with database.session() as session:
        await service.warm_blurb(session, llm, candidate, key_stage)


@router.post("/spin", response_model=SpinResult, response_model_by_alias=True)
async def spin(
    payload: SpinInput,
    request: Request,
    background: BackgroundTasks,
    user: CurrentUser,
    session: Annotated[AsyncSession, Depends(get_session)],
    llm: Annotated[LlmService, Depends(get_llm)],
) -> SpinResult:
    result, candidate, needs_blurb = await service.spin(session, payload, user)
    if needs_blurb:
        background.add_task(_warm, request, llm, candidate, payload.key_stage)
    return result
