"""HTTP surface of ``test-me`` (mounted at ``/tools/test-me``).

``POST /generate`` answers with the five questions **including their answers** — the server keeps
those for marking and never forwards them to the browser. ``POST /mark`` is the fallback judge for
a short answer the server could not mark by comparing text.
"""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import CurrentUser
from app.core.db import get_session
from app.core.llm import LlmService, get_llm
from app.core.validators import curriculum_alignment
from app.hub.lookup import year_group_for_topic, year_group_for_unit
from app.tools.test_me import service
from app.tools.test_me.schemas import MarkRequest, MarkResult, TestMeInput, TestMeSession

router = APIRouter()


@router.get("/info")
async def info(request: Request) -> dict[str, str]:
    return {"tool": service.KEY, "version": request.app.state.tools.specs[service.KEY].version}


@router.post("/generate", response_model=TestMeSession, response_model_by_alias=True)
async def generate(
    payload: TestMeInput,
    user: CurrentUser,
    session: Annotated[AsyncSession, Depends(get_session)],
    llm: Annotated[LlmService, Depends(get_llm)],
) -> TestMeSession:
    if payload.mode == "topic":
        if payload.curriculum is None:
            raise service.TestMeCurriculumError("Choose a topic to be tested on")
        ref = payload.curriculum
        if not ref.year_group:
            # The curriculum knows where the topic sits, so a caller that only has the topic is
            # not refused for a fact the mirror can supply (#282). A whole-unit test asks the
            # same question of the unit, which is where the availability rows hang anyway
            # (#1109).
            resolved = (
                await year_group_for_topic(
                    session, topic_id=ref.topic_id, key_stage=ref.key_stage
                )
                if ref.topic_id is not None
                else await year_group_for_unit(
                    session, unit_id=ref.unit_id, key_stage=ref.key_stage
                )
            )
            if resolved:
                ref = ref.model_copy(update={"year_group": resolved})
                payload = payload.model_copy(update={"curriculum": ref})
        # The topic is the position; the unit and subject it carries are the caller's copy of
        # what the mirror already knows, and go stale when a hub sync moves a topic. Checking
        # them refused requests the mirror could answer perfectly well — a Revision Roulette
        # link saved before a sync came back as a bare 422 (#282). The topic's own existence and
        # its availability at this key stage and year are still checked.
        problems = await curriculum_alignment(
            session,
            topic_id=ref.topic_id,
            # Passed only for a whole-unit request (#1109), where it is the thing being checked.
            # For a topic it stays out, because the caller's copy of the unit goes stale when a
            # hub sync moves a topic — that is the #282 refusal this comment describes.
            unit_id=ref.unit_id if ref.topic_id is None else None,
            key_stage=ref.key_stage,
            year_group=ref.year_group,
        )
        if problems:
            raise service.TestMeCurriculumError(
                "The requested curriculum position is not in the mirror",
                details={"findings": [f.model_dump() for f in problems]},
            )
    return await service.build_session(session, llm, payload, user)


class Outcomes(BaseModel):
    """Which questions the learner got right, so the pool can learn from real answers."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    outcomes: dict[str, bool] = Field(default_factory=dict, max_length=50)


@router.post("/outcomes", status_code=204)
async def outcomes(
    payload: Outcomes,
    user: CurrentUser,
    session: Annotated[AsyncSession, Depends(get_session)],
) -> None:
    """The server posts a finished session's verdicts; counters live with the questions."""
    await service.record_results(session, payload.outcomes)


@router.post("/mark", response_model=MarkResult, response_model_by_alias=True)
async def mark(
    payload: MarkRequest,
    user: CurrentUser,
    llm: Annotated[LlmService, Depends(get_llm)],
) -> MarkResult:
    return await service.mark(llm, payload)


__all__ = ["router"]
