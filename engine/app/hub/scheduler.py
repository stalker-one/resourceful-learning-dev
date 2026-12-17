"""APScheduler wrapper: first curriculum sync ``SYNC_START_DELAY_MINUTES`` after boot, then every
``CURRICULUM_SYNC_HOURS``. One instance at a time; a run that overlaps the next slot is coalesced
rather than queued, so a slow hub never builds a backlog.
"""

from __future__ import annotations

import logging
from datetime import UTC, datetime, timedelta

from apscheduler.schedulers.asyncio import AsyncIOScheduler
from apscheduler.triggers.interval import IntervalTrigger

from app.hub.resources import ResourceSync
from app.hub.sync import JOB_CURRICULUM, CurriculumSync

JOB_RESOURCES = "hub-resources"

log = logging.getLogger(__name__)


class HubScheduler:
    def __init__(
        self,
        sync: CurriculumSync,
        *,
        start_delay_minutes: int,
        curriculum_hours: int,
        resources: ResourceSync | None = None,
        resource_hours: int = 24,
    ) -> None:
        self._sync = sync
        self._start_delay = timedelta(minutes=max(0, start_delay_minutes))
        self._interval = timedelta(hours=max(1, curriculum_hours))
        #: The resource index (#399): the hub's own worksheets and slides, and their text. It
        #: runs on its own, slower cadence — the curriculum tree changes with a sync, the files
        #: behind it change far less often and cost a download each.
        self._resources = resources
        self._resource_interval = timedelta(hours=max(1, resource_hours))
        self._scheduler = AsyncIOScheduler(timezone=UTC)

    def start(self) -> None:
        first_run = datetime.now(UTC) + self._start_delay
        self._scheduler.add_job(
            self._sync.run_scheduled,
            trigger=IntervalTrigger(seconds=int(self._interval.total_seconds())),
            id=JOB_CURRICULUM,
            name="Resource Hub curriculum sync",
            next_run_time=first_run,
            max_instances=1,
            coalesce=True,
            misfire_grace_time=3600,
            replace_existing=True,
        )
        if self._resources is not None:
            self._scheduler.add_job(
                self._run_resources,
                trigger=IntervalTrigger(seconds=int(self._resource_interval.total_seconds())),
                id=JOB_RESOURCES,
                name="Resource Hub resource index",
                # A few minutes after the curriculum, so topics exist to link resources to.
                next_run_time=first_run + timedelta(minutes=3),
                max_instances=1,
                coalesce=True,
                misfire_grace_time=3600,
                replace_existing=True,
            )
        self._scheduler.start()
        log.info(
            "hub scheduler started",
            extra={
                "first_run_at": first_run.isoformat(),
                "interval_hours": self._interval.total_seconds() / 3600,
            },
        )

    async def _run_resources(self) -> None:
        """The index is a convenience, never a reason for the engine to fall over."""
        # Only ever scheduled with an index to run; the check is for the type checker.
        if self._resources is None:
            return
        try:
            await self._resources.run()
        except Exception:
            log.exception("hub resource index failed")

    def shutdown(self) -> None:
        if self._scheduler.running:
            self._scheduler.shutdown(wait=False)

    @property
    def running(self) -> bool:
        return bool(self._scheduler.running)

    def next_run_at(self, job: str = JOB_CURRICULUM) -> datetime | None:
        if not self._scheduler.running:
            return None
        scheduled = self._scheduler.get_job(job)
        next_run: datetime | None = getattr(scheduled, "next_run_time", None)
        return next_run


__all__ = ["HubScheduler"]
