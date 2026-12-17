"""``/jobs`` routes and the helper tools use to run a pipeline as a job.

``GET /jobs/{id}`` — the row; ``GET /jobs/{id}/events`` — SSE (``id:`` = sequence number, so
``Last-Event-ID`` resumes; ``: ping`` heartbeat); ``DELETE /jobs/{id}`` — cancel. Service secret
required; when a user context is present the job must belong to that user (platform admins see
every job).
"""

from __future__ import annotations

import asyncio
import contextlib
import json
import uuid
from collections.abc import AsyncIterator
from typing import Annotated, Any

from fastapi import APIRouter, Header, Request
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel

from app.core.auth import USER_CONTEXT_HEADER, ServiceAuth, UserContext, parse_user_context
from app.core.errors import EngineError
from app.core.jobs import JobNotFoundError, JobRunner, JobsUnavailableError, serialize
from app.core.llm import LlmService
from app.core.models import EngineJob
from app.core.pipeline import RunOptions, ToolDefinition, run
from app.core.pipeline.types import ContextT, InputT, OutputT

router = APIRouter(prefix="/jobs", tags=["jobs"])


class JobForbiddenError(EngineError):
    status_code = 403
    code = "JOB_FORBIDDEN"


def get_runner(request: Request) -> JobRunner:
    runner: JobRunner | None = getattr(request.app.state, "jobs", None)
    if runner is None:
        raise JobsUnavailableError("The job runner is not configured (needs DATABASE_URL)")
    return runner


def _job_id(raw: str) -> uuid.UUID:
    try:
        return uuid.UUID(raw)
    except ValueError as exc:
        raise JobNotFoundError(f"Job {raw} not found") from exc


def _authorise(row: EngineJob, request: Request) -> None:
    raw = request.headers.get(USER_CONTEXT_HEADER)
    if not raw:
        return  # the server on its own behalf
    user = parse_user_context(raw)
    if user.role == "platform_admin" or row.user_id in (None, user.user_id):
        return
    raise JobForbiddenError("This job belongs to another user")


@router.get("/{job_id}")
async def get_job(request: Request, _: ServiceAuth, job_id: str) -> dict[str, Any]:
    row = await get_runner(request).get(_job_id(job_id))
    _authorise(row, request)
    return serialize(row)


@router.delete("/{job_id}")
async def cancel_job(request: Request, _: ServiceAuth, job_id: str) -> JSONResponse:
    runner = get_runner(request)
    identity = _job_id(job_id)
    row = await runner.get(identity)
    _authorise(row, request)
    cancelled = await runner.cancel(identity)
    return JSONResponse(
        status_code=200 if cancelled else 409,
        content={
            "id": job_id,
            "cancelled": cancelled,
            "status": "cancelled" if cancelled else row.status,
        },
    )


@router.get("/{job_id}/events")
async def job_events(
    request: Request,
    _: ServiceAuth,
    job_id: str,
    last_event_id: Annotated[str | None, Header(alias="Last-Event-ID")] = None,
) -> StreamingResponse:
    runner = get_runner(request)
    identity = _job_id(job_id)
    row = await runner.get(identity)
    _authorise(row, request)
    since = int(last_event_id) if last_event_id and last_event_id.isdigit() else 0
    heartbeat = float(getattr(request.app.state.settings, "jobs_heartbeat_seconds", 15.0))
    return StreamingResponse(
        _sse(runner, identity, since, heartbeat),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no"},
    )


async def _sse(
    runner: JobRunner, job_id: uuid.UUID, since: int, heartbeat: float
) -> AsyncIterator[str]:
    events = runner.events(job_id, since=since)
    pending = asyncio.ensure_future(anext(events, None))
    try:
        while True:
            done, _ = await asyncio.wait({pending}, timeout=heartbeat)
            if not done:
                yield ": ping\n\n"
                continue
            event = pending.result()
            if event is None:
                return
            yield f"id: {event.seq}\nevent: {event.event}\ndata: {json.dumps(event.data)}\n\n"
            if event.event != "progress":
                return
            pending = asyncio.ensure_future(anext(events, None))
    finally:
        # `cancel()` only asks; it does not wait. The generator is suspended *inside* `pending`,
        # and closing a running async generator raises "aclose(): asynchronous generator is
        # already running" — which is what every ordinary client disconnect used to log (#249).
        # Let the cancellation land first, then close.
        pending.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await pending
        await events.aclose()


# --- helper for tool routes --------------------------------------------------------------------


class JobAccepted(BaseModel):
    """202 body of a tool route running as a job: ``{"jobId": …, "status": "queued"}``."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)

    job_id: str
    status: str = "queued"


async def run_as_job(
    runner: JobRunner,
    tool: ToolDefinition[InputT, OutputT, ContextT],
    payload: InputT,
    *,
    db_session_factory: Any,
    llm: LlmService,
    metrics: Any,
    user: UserContext | None,
    max_repairs: int = 2,
) -> JobAccepted:
    """Schedules ``run(tool, payload)`` as a job; the tool route answers 202 with the id."""

    async def work(sink: Any) -> Any:
        async with db_session_factory() as session:
            return await run(
                tool,
                payload,
                session=session,
                llm=llm,
                metrics=metrics,
                options=RunOptions(max_repairs=max_repairs, user=user, on_event=sink),
            )

    state = await runner.submit(
        tool.key, work, request=payload.model_dump(mode="json", by_alias=True), user=user
    )
    return JobAccepted(job_id=str(state.id))


__all__ = ["JobAccepted", "JobForbiddenError", "get_runner", "router", "run_as_job"]
