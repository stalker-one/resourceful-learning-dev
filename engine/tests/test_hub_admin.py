"""``/admin/sync`` routes, health reporting and settings — with a stand-in sync (no database)."""

from __future__ import annotations

import asyncio
from collections.abc import Iterator
from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient

from app.hub import build_hub
from app.hub.models import RhSyncRun
from app.hub.sync import SyncAlreadyRunningError, SyncStatus
from app.main import create_app
from tests.conftest import TEST_SECRET, make_settings


class StubSync:
    """Looks like CurriculumSync to the routes; runs complete when the test says so."""

    def __init__(self) -> None:
        self.release = asyncio.Event()
        self.runs: list[str] = []
        self._running = False
        self.result = SyncStatus(state="not_run")

    @property
    def running(self) -> bool:
        return self._running

    async def run(self, *, trigger: str = "schedule") -> RhSyncRun:
        if self._running:
            raise SyncAlreadyRunningError("busy")
        self._running = True
        self.runs.append(trigger)
        try:
            await self.release.wait()
        finally:
            self._running = False
        self.result = SyncStatus(
            state="ok",
            last_run_at=datetime(2026, 9, 19, 12, 0, tzinfo=UTC),
            last_status="ok",
            last_success_at=datetime(2026, 9, 19, 12, 0, tzinfo=UTC),
            counts={"topics": {"total": 7, "written": 7, "pruned": 0}},
        )
        return RhSyncRun(job="curriculum", status="ok", trigger=trigger)

    async def status(self) -> SyncStatus:
        if self._running:
            return SyncStatus(state="running")
        return self.result


@pytest.fixture
def stubbed() -> Iterator[tuple[TestClient, StubSync]]:
    """A running app whose curriculum sync is the stub (the lifespan resets state, so set after)."""
    app = create_app(make_settings())
    stub = StubSync()
    with TestClient(app) as client:
        app.state.curriculum_sync = stub
        yield client, stub


def test_sync_routes_require_the_service_secret(stubbed: tuple[TestClient, StubSync]) -> None:
    client, _ = stubbed
    assert client.post("/admin/sync").status_code == 401
    assert client.get("/admin/sync/status").status_code == 401


def test_sync_routes_are_503_when_the_hub_is_not_configured() -> None:
    with TestClient(create_app(make_settings())) as client:
        res = client.post("/admin/sync", headers={"x-service-secret": TEST_SECRET})
        assert res.status_code == 503
        assert res.json()["error"]["code"] == "HUB_NOT_CONFIGURED"
        body = client.get("/health").json()
        assert body["checks"]["hub_sync"] == "not_configured"
        assert body["sync"] == {"curriculum": None, "next_run_at": None}


def test_manual_trigger_runs_in_the_background_and_rejects_overlap(
    stubbed: tuple[TestClient, StubSync],
) -> None:
    client, stub = stubbed
    headers = {"x-service-secret": TEST_SECRET}
    res = client.post("/admin/sync?target=curriculum", headers=headers)
    assert res.status_code == 202
    assert res.json() == {"job": "curriculum", "status": "started", "trigger": "manual"}
    assert stub.runs == ["manual"]

    status = client.get("/admin/sync/status", headers=headers).json()
    assert status["running"] is True
    assert status["state"] == "running"
    assert status["scheduler"] == {"enabled": False, "next_run_at": None}
    assert client.get("/health").json()["checks"]["hub_sync"] == "running"

    again = client.post("/admin/sync", headers=headers)
    assert again.status_code == 409
    assert again.json()["error"]["code"] == "SYNC_ALREADY_RUNNING"

    client.portal.call(stub.release.set)  # let the background run finish
    for _ in range(50):
        status = client.get("/admin/sync/status", headers=headers).json()
        if not status["running"]:
            break
    assert status["state"] == "ok"
    assert status["counts"]["topics"]["total"] == 7
    assert status["last_success_at"] == "2026-09-19T12:00:00+00:00"

    health = client.get("/health").json()
    assert health["checks"]["hub_sync"] == "ok"
    assert health["sync"]["curriculum"]["last_success_at"] == "2026-09-19T12:00:00+00:00"
    assert health["sync"]["curriculum"]["counts"]["topics"]["total"] == 7


def test_unknown_target_is_a_validation_error(stubbed: tuple[TestClient, StubSync]) -> None:
    client, _ = stubbed
    res = client.post("/admin/sync?target=resources", headers={"x-service-secret": TEST_SECRET})
    assert res.status_code == 422


def test_failed_sync_degrades_health_but_keeps_ready(
    stubbed: tuple[TestClient, StubSync],
) -> None:
    client, stub = stubbed
    stub.result = SyncStatus(state="failed", last_status="failed", error="HUB_UNAVAILABLE: down")
    assert client.get("/health").json()["checks"]["hub_sync"] == "failed"
    ready = client.get("/ready")
    assert ready.status_code == 200
    assert ready.json()["checks"]["hub_sync"] == "failed"


# --- settings / wiring ---------------------------------------------------------------------------


def test_hub_settings_parse_and_validate() -> None:
    settings = make_settings(
        resourcehub_api_url="https://hub.example/api/", resourcehub_api_key="k" * 10
    )
    assert settings.resourcehub_api_url == "https://hub.example/api"
    assert settings.hub_configured
    assert settings.curriculum_sync_hours == 12
    assert settings.sync_start_delay_minutes == 2
    assert not make_settings(resourcehub_api_key="   ").hub_configured
    with pytest.raises(ValueError, match="http"):
        make_settings(resourcehub_api_url="hub.example/api")


def test_build_hub_needs_url_key_and_database() -> None:
    assert build_hub(make_settings(), db=None) is None
    assert build_hub(make_settings(resourcehub_api_key="k"), db=None) is None
    configured = make_settings(
        resourcehub_api_url="https://hub.example/api", resourcehub_api_key="k"
    )
    assert build_hub(configured, db=None) is None


def test_scheduler_is_created_only_when_enabled() -> None:
    from app.core.db import Database

    db = Database("postgresql+asyncpg://rl:rl@localhost:1/none")  # never connected
    base = {"resourcehub_api_url": "https://hub.example/api", "resourcehub_api_key": "k"}
    with_scheduler = build_hub(make_settings(**base), db=db)
    without = build_hub(make_settings(**base, sync_enabled=False), db=db)
    assert with_scheduler is not None and with_scheduler.scheduler is not None
    assert without is not None and without.scheduler is None
    assert not with_scheduler.scheduler.running


def test_scheduler_first_run_is_delayed_then_repeats() -> None:
    from app.core.db import Database
    from app.hub.client import HubClient
    from app.hub.scheduler import HubScheduler
    from app.hub.sync import CurriculumSync

    async def run() -> tuple[float, bool]:
        db = Database("postgresql+asyncpg://rl:rl@localhost:1/none")
        client = HubClient("https://hub.example/api", "k")
        scheduler = HubScheduler(
            CurriculumSync(client, db), start_delay_minutes=5, curriculum_hours=6
        )
        scheduler.start()
        try:
            next_run = scheduler.next_run_at()
            assert next_run is not None
            delay = (next_run - datetime.now(UTC)).total_seconds()
            return delay, scheduler.running
        finally:
            scheduler.shutdown()
            await client.aclose()

    delay, running = asyncio.run(run())
    assert running
    assert 290 <= delay <= 300


def test_curriculum_routes_need_a_database_before_anything_else() -> None:
    """No DATABASE_URL → 503 SERVICE_UNAVAILABLE (after the secret check, never before)."""
    with TestClient(create_app(make_settings())) as client:
        assert client.get("/curriculum/keystages").status_code == 401
        res = client.get("/curriculum/keystages", headers={"x-service-secret": TEST_SECRET})
        assert res.status_code == 503
        assert res.json()["error"]["code"] == "SERVICE_UNAVAILABLE"
