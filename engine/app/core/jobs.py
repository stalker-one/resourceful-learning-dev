"""Async job runner: long generations run as jobs with streamed progress (#49).

A job is an ``engine_jobs`` row plus an asyncio task in this process. Progress events from the
pipeline are appended to an in-memory, sequence-numbered buffer per job and pushed to every
subscriber; ``GET /jobs/{id}/events`` replays the buffer from ``Last-Event-ID`` and then follows
live, so a dropped connection resumes without losing events. The row carries status, stage,
percent, result and error, so a job can be inspected after this process forgot the buffer.

Concurrency is a semaphore (``JOBS_CONCURRENCY``); a Redis-backed multi-process queue (arq) is
a drop-in for the ``_execute`` step when one engine process is no longer enough.
"""

from __future__ import annotations

import asyncio
import contextlib
import logging
import uuid
from collections.abc import AsyncGenerator, Awaitable, Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import update

from app.core.auth import UserContext
from app.core.db import Database
from app.core.errors import EngineError, NotFoundError
from app.core.models import EngineJob
from app.core.pipeline import PipelineEvent, PipelineResult

log = logging.getLogger(__name__)

TERMINAL = frozenset({"succeeded", "failed", "cancelled"})


class JobNotFoundError(NotFoundError):
    code = "JOB_NOT_FOUND"


class JobsUnavailableError(EngineError):
    status_code = 503
    code = "JOBS_UNAVAILABLE"


@dataclass(slots=True)
class JobEvent:
    seq: int
    event: str  # progress | done | error | cancelled
    data: dict[str, Any]


@dataclass(slots=True)
class JobState:
    """In-process view of one job: the buffer subscribers replay, and the task to cancel."""

    id: uuid.UUID
    tool: str
    user_id: str | None
    events: list[JobEvent] = field(default_factory=list)
    status: str = "queued"
    task: asyncio.Task[None] | None = None
    changed: asyncio.Condition = field(default_factory=asyncio.Condition)

    async def push(self, event: str, data: dict[str, Any]) -> JobEvent:
        item = JobEvent(seq=len(self.events) + 1, event=event, data=data)
        self.events.append(item)
        async with self.changed:
            self.changed.notify_all()
        return item


Work = Callable[[Callable[[PipelineEvent], Awaitable[None]]], Awaitable[PipelineResult[Any]]]


class JobRunner:
    def __init__(
        self,
        db: Database | None,
        *,
        concurrency: int = 4,
        stall: float = 120.0,
        ceiling: float = 1800.0,
    ) -> None:
        self._db = db
        self._semaphore = asyncio.Semaphore(max(1, concurrency))
        #: How long a job may go silent before it is treated as stuck (#250).
        self._stall = stall
        #: A backstop against a job that reports progress for ever.
        self._ceiling = ceiling
        self._jobs: dict[uuid.UUID, JobState] = {}

    @property
    def active(self) -> int:
        return sum(1 for j in self._jobs.values() if j.status in {"queued", "running"})

    # --- lifecycle -------------------------------------------------------------------------

    async def submit(
        self,
        tool: str,
        work: Work,
        *,
        request: dict[str, Any],
        user: UserContext | None = None,
    ) -> JobState:
        """Records the job, schedules ``work`` (which receives the event sink) and returns."""
        if self._db is None:
            raise JobsUnavailableError("Jobs need a database (DATABASE_URL)")
        row = EngineJob(
            tool=tool,
            status="queued",
            user_id=user.user_id if user else None,
            school_id=user.school_id if user else None,
            request=request,
        )
        async with self._db.session() as session:
            session.add(row)
        state = JobState(id=row.id, tool=tool, user_id=row.user_id)
        self._jobs[row.id] = state
        state.task = asyncio.create_task(self._execute(state, work), name=f"job:{row.id}")
        return state

    async def _execute(self, state: JobState, work: Work) -> None:
        #: Set while the work is running, so the sink can push the stall deadline back.
        watchdog: asyncio.Timeout | None = None

        async def sink(event: PipelineEvent) -> None:
            # Progress is proof of life: a sheet with forty questions and a dozen figures is slow
            # on purpose, and the clock has no business running while it is still reporting (#250).
            if watchdog is not None:
                watchdog.reschedule(asyncio.get_running_loop().time() + self._stall)
            await state.push(
                "progress",
                {
                    "stage": event.stage,
                    "percent": event.percent,
                    "message": event.message,
                    **event.data,
                },
            )
            await self._update(state.id, stage=event.stage, percent=event.percent)

        try:
            async with self._semaphore:
                state.status = "running"
                await self._update(state.id, status="running", started_at=datetime.now(UTC))
                # Two clocks, and neither punishes a sheet for being big (#250).
                #
                # The one that matters is **silence**: if nothing has been reported for
                # `_stall` seconds the generation is stuck, whatever it is doing. Every
                # progress event pushes it back, so a long sheet — more questions, a slower
                # model, more figures to draw — runs as long as it needs to.
                #
                # The outer one is a backstop against a job that reports progress for ever.
                # It is deliberately generous; it should never be the one that fires.
                async with asyncio.timeout(self._ceiling):
                    async with asyncio.timeout(self._stall) as cm:
                        watchdog = cm
                        try:
                            result = await work(sink)
                        finally:
                            watchdog = None
            payload = result.as_dict()
            state.status = "succeeded"
            await self._update(
                state.id,
                status="succeeded",
                percent=100,
                result=payload,
                finished_at=datetime.now(UTC),
            )
            await state.push("done", {"jobId": str(state.id), "result": payload})
        except asyncio.CancelledError:
            state.status = "cancelled"
            await self._update(state.id, status="cancelled", finished_at=datetime.now(UTC))
            await state.push("cancelled", {"jobId": str(state.id)})
            raise
        except TimeoutError:
            await self._fail(
                state,
                {
                    "code": "TIMEOUT",
                    "message": (
                        "The generation stopped responding and was ended. Nothing was lost — "
                        "try again."
                    ),
                },
                note="job stalled",
            )
        except Exception as exc:
            await self._fail(state, _describe(exc), note="job failed")

    async def _fail(self, state: JobState, error: dict[str, Any], *, note: str) -> None:
        """Record a terminal failure. Writing the row is the part that must not be skipped.

        This used to log first, spreading the error dict straight into ``extra`` — and an error
        carries a ``message``, which ``logging`` keeps for itself. Building the record raised
        ``KeyError`` *inside the except handler*, so the row was never written, the stream never
        got its ``error`` event, and the job sat at "running" until something restarted the
        engine. The learner watched a spinner for ever (#252).

        It only bit in production: a quiet logger short-circuits before the record is built, which
        is why every test passed. So the order is now row first, and the log is both correctly
        named and unable to take the rest down with it.
        """
        state.status = "failed"
        await self._update(state.id, status="failed", error=error, finished_at=datetime.now(UTC))
        await state.push("error", {"jobId": str(state.id), **error})
        with contextlib.suppress(Exception):
            log.warning(
                note,
                extra={
                    "job_id": str(state.id),
                    "tool": state.tool,
                    "error_code": error.get("code"),
                    "error_detail": error.get("message"),
                },
            )

    async def cancel(self, job_id: uuid.UUID) -> bool:
        state = self._jobs.get(job_id)
        if state is None or state.task is None or state.status in TERMINAL:
            return False
        state.task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await state.task
        return True

    async def shutdown(self) -> None:
        for state in list(self._jobs.values()):
            if state.status in {"queued", "running"}:
                await self.cancel(state.id)

    async def reap_orphans(self) -> int:
        """Fail the jobs a previous process was running (#217).

        A job is an asyncio task in one process. When that process goes — a deploy, a crash, a
        reload in development — the task goes with it, but the row stays ``running`` and whoever
        is watching waits for ever. At startup there is nothing running yet, so anything still
        ``queued`` or ``running`` belongs to a process that is gone.

        This assumes one engine process owns the table, which is what the stack runs. Scaling the
        engine out means keying rows by worker and reaping only this worker's own.
        """
        if self._db is None:
            return 0
        error = {
            "code": "ENGINE_RESTARTED",
            "message": "The engine restarted while this was running. Try again.",
        }
        try:
            async with self._db.session() as session:
                result = await session.execute(
                    update(EngineJob)
                    .where(EngineJob.status.in_(("queued", "running")))
                    .values(status="failed", error=error, finished_at=datetime.now(UTC))
                    .returning(EngineJob.id)
                )
                orphaned = [row[0] for row in result.all()]
                await session.commit()
        except Exception as exc:  # a database that is not answering is /ready's story, not ours
            log.warning("could not reap orphaned jobs: %s", exc)
            return 0
        if orphaned:
            log.warning(
                "jobs orphaned by a restart were failed",
                extra={"count": len(orphaned), "jobs": [str(job) for job in orphaned[:10]]},
            )
        return len(orphaned)

    # --- reads -------------------------------------------------------------------------------

    def state(self, job_id: uuid.UUID) -> JobState | None:
        return self._jobs.get(job_id)

    async def get(self, job_id: uuid.UUID) -> EngineJob:
        if self._db is None:
            raise JobsUnavailableError("Jobs need a database (DATABASE_URL)")
        async with self._db.session() as session:
            row = await session.get(EngineJob, job_id)
            if row is None:
                raise JobNotFoundError(f"Job {job_id} not found")
            session.expunge(row)
            return row

    async def events(self, job_id: uuid.UUID, *, since: int = 0) -> AsyncGenerator[JobEvent]:
        """Replays buffered events after ``since`` then follows live ones until a terminal event.

        A job this process does not hold (restart, or another process) yields one synthetic
        terminal/progress event built from the row, so the client always learns where it stands.
        """
        state = self._jobs.get(job_id)
        if state is None:
            row = await self.get(job_id)
            yield _event_from_row(row)
            return
        cursor = since
        while True:
            while cursor < len(state.events):
                event = state.events[cursor]
                cursor += 1
                yield event
                if event.event != "progress":
                    return
            if state.status in TERMINAL and cursor >= len(state.events):
                return
            async with state.changed:
                if cursor >= len(state.events):
                    await state.changed.wait()

    # --- persistence -------------------------------------------------------------------------

    async def _update(self, job_id: uuid.UUID, **fields: Any) -> None:
        if self._db is None:
            return
        try:
            async with self._db.session() as session:
                row = await session.get(EngineJob, job_id)
                if row is None:
                    return
                for name, value in fields.items():
                    setattr(row, name, value)
        except Exception:
            log.exception("could not update job row", extra={"job_id": str(job_id)})


def serialize(row: EngineJob) -> dict[str, Any]:
    return {
        "id": str(row.id),
        "tool": row.tool,
        "status": row.status,
        "stage": row.stage,
        "percent": row.percent,
        "userId": row.user_id,
        "result": row.result,
        "error": row.error,
        "createdAt": row.created_at.isoformat(),
        "startedAt": row.started_at.isoformat() if row.started_at else None,
        "finishedAt": row.finished_at.isoformat() if row.finished_at else None,
    }


def _event_from_row(row: EngineJob) -> JobEvent:
    if row.status == "succeeded":
        return JobEvent(0, "done", {"jobId": str(row.id), "result": row.result})
    if row.status == "failed":
        return JobEvent(0, "error", {"jobId": str(row.id), **(row.error or {})})
    if row.status == "cancelled":
        return JobEvent(0, "cancelled", {"jobId": str(row.id)})
    return JobEvent(0, "progress", {"stage": row.stage, "percent": row.percent, "message": None})


def _describe(exc: BaseException) -> dict[str, Any]:
    if isinstance(exc, EngineError):
        out: dict[str, Any] = {"code": exc.code, "message": exc.message}
        if exc.details is not None:
            out["details"] = exc.details
        return out
    return {"code": "INTERNAL_ERROR", "message": "The generation failed unexpectedly"}


__all__ = [
    "TERMINAL",
    "JobEvent",
    "JobNotFoundError",
    "JobRunner",
    "JobState",
    "JobsUnavailableError",
    "serialize",
]
