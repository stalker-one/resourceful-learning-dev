"""Resource Hub integration (ADR-0002): client, mirror models, curriculum sync, scheduler, admin.

:func:`build_hub` assembles the pieces from settings; the application lifespan calls it once and
tears it down on shutdown. Nothing here is a tool: it is core infrastructure every tool reads
from through the ``/curriculum/*`` API (#42).
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import TYPE_CHECKING

from app.hub.client import HubClient, HubNotConfiguredError
from app.hub.resources import ResourceSync
from app.hub.scheduler import HubScheduler
from app.hub.sync import CurriculumSync

if TYPE_CHECKING:
    from app.core.db import Database
    from app.core.settings import Settings


@dataclass(slots=True)
class HubRuntime:
    client: HubClient
    curriculum_sync: CurriculumSync
    resource_sync: ResourceSync
    scheduler: HubScheduler | None

    async def aclose(self) -> None:
        if self.scheduler is not None:
            self.scheduler.shutdown()
        await self.client.aclose()


def build_hub(settings: Settings, db: Database | None) -> HubRuntime | None:
    """The hub runtime, or ``None`` when the URL, the key or the database is missing."""
    if db is None or not settings.resourcehub_api_url or settings.resourcehub_api_key is None:
        return None
    client = HubClient(
        settings.resourcehub_api_url,
        settings.resourcehub_api_key.get_secret_value(),
        timeout_seconds=settings.hub_timeout_seconds,
        max_retries=settings.hub_max_retries,
        concurrency=settings.hub_concurrency,
    )
    sync = CurriculumSync(client, db)
    resources = ResourceSync(client, db)
    scheduler = (
        HubScheduler(
            sync,
            start_delay_minutes=settings.sync_start_delay_minutes,
            curriculum_hours=settings.curriculum_sync_hours,
            resources=resources,
            resource_hours=settings.resource_sync_hours,
        )
        if settings.sync_enabled
        else None
    )
    return HubRuntime(
        client=client, curriculum_sync=sync, resource_sync=resources, scheduler=scheduler
    )


__all__ = ["HubClient", "HubNotConfiguredError", "HubRuntime", "ResourceSync", "build_hub"]
