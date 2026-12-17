"""``/admin/sync`` — manual runs and status, service-secret protected.

The server relays ``POST /admin/sync`` for platform admins (#35). A run is started in the
background and the call returns 202 with the run id; ``GET /admin/sync/status`` shows the last
run, whether one is in flight, and when the scheduler fires next.
"""

from __future__ import annotations

import asyncio
import logging
from typing import Any, Literal

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse

from app.core.auth import ServiceAuth
from app.hub.client import HubNotConfiguredError
from app.hub.scheduler import HubScheduler
from app.hub.sync import JOB_CURRICULUM, CurriculumSync, SyncAlreadyRunningError

log = logging.getLogger(__name__)

router = APIRouter(prefix="/admin/sync", tags=["admin"])

Target = Literal["curriculum"]


def get_curriculum_sync(request: Request) -> CurriculumSync:
    sync: CurriculumSync | None = getattr(request.app.state, "curriculum_sync", None)
    if sync is None:
        raise HubNotConfiguredError(
            "The Resource Hub sync is not configured "
            "(needs RESOURCEHUB_API_URL, RESOURCEHUB_API_KEY and DATABASE_URL)"
        )
    return sync


@router.post("", status_code=202)
async def trigger_sync(
    request: Request, _: ServiceAuth, target: Target = "curriculum"
) -> JSONResponse:
    sync = get_curriculum_sync(request)
    if sync.running:
        raise SyncAlreadyRunningError("A curriculum sync is already running")

    task = asyncio.create_task(sync.run(trigger="manual"))
    task.add_done_callback(_log_outcome)
    _keep_alive(request, task)
    # Let the task take the lock before answering, so an immediate second call sees it running.
    await asyncio.sleep(0)
    return JSONResponse(
        status_code=202,
        content={"job": JOB_CURRICULUM, "status": "started", "trigger": "manual"},
    )


@router.get("/status")
async def sync_status(request: Request, _: ServiceAuth) -> dict[str, Any]:
    sync = get_curriculum_sync(request)
    scheduler: HubScheduler | None = getattr(request.app.state, "hub_scheduler", None)
    status = await sync.status()
    next_run = scheduler.next_run_at() if scheduler is not None else None
    return {
        "job": JOB_CURRICULUM,
        **status.as_dict(),
        "running": sync.running,
        "scheduler": {
            "enabled": scheduler is not None and scheduler.running,
            "next_run_at": next_run.isoformat() if next_run else None,
        },
    }


def _log_outcome(task: asyncio.Task[Any]) -> None:
    if task.cancelled():
        return
    exc = task.exception()
    if exc is not None and not isinstance(exc, SyncAlreadyRunningError):
        # The run record already holds the error; this is the manual trigger's own trace.
        log.warning("manual curriculum sync failed", extra={"error": str(exc)})


def _keep_alive(request: Request, task: asyncio.Task[Any]) -> None:
    """Holds a reference so the task is not garbage-collected mid-run."""
    tasks: set[asyncio.Task[Any]] = getattr(request.app.state, "background_tasks", set())
    tasks.add(task)
    task.add_done_callback(tasks.discard)
    request.app.state.background_tasks = tasks


__all__ = ["get_curriculum_sync", "router"]
