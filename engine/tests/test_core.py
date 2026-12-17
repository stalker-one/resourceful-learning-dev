"""Engine core without a database: context binding, metrics, health/ready, auth-before-db."""

from __future__ import annotations

import json
import logging
from typing import Annotated

import pytest
from fastapi import APIRouter, Depends, FastAPI
from fastapi.testclient import TestClient

from app.core.auth import CurrentUser
from app.core.context import current_context, get_user_context
from app.core.db import AsyncSession, get_session
from app.core.logging import JsonFormatter
from app.core.settings import Settings
from app.main import create_app
from tests.conftest import TEST_SECRET, make_settings

USER = {"user_id": "u1", "role": "teacher", "school_id": "s1"}


def _probe_app(settings: Settings) -> FastAPI:
    app = create_app(settings)
    router = APIRouter()

    @router.get("/ctx")
    async def ctx() -> dict[str, object]:
        c = current_context()
        return {"request_id": c.request_id, "user_id": c.user_id, "school_id": c.school_id}

    @router.get("/needs-db")
    async def needs_db(
        user: CurrentUser, _session: Annotated[AsyncSession, Depends(get_session)]
    ) -> dict[str, str]:
        return {"user": user.user_id}

    app.include_router(router, prefix="/t")
    return app


# --- request context ---------------------------------------------------------------------------


def test_user_context_is_bound_for_the_request_and_cleared_after(settings: Settings) -> None:
    with TestClient(_probe_app(settings)) as client:
        res = client.get("/t/ctx", headers={"x-user-context": json.dumps(USER)})
        assert res.status_code == 200
        body = res.json()
        assert body["user_id"] == "u1"
        assert body["school_id"] == "s1"
        assert body["request_id"] == res.headers["x-request-id"]
    assert get_user_context() is None


def test_a_malformed_user_header_is_simply_not_bound(settings: Settings) -> None:
    with TestClient(_probe_app(settings)) as client:
        res = client.get("/t/ctx", headers={"x-user-context": "not json"})
        assert res.status_code == 200
        assert res.json()["user_id"] is None


def test_log_lines_carry_request_id_and_user(settings: Settings) -> None:
    formatter = JsonFormatter()
    captured: list[str] = []

    class Capture(logging.Handler):
        def emit(self, record: logging.LogRecord) -> None:
            captured.append(formatter.format(record))

    handler = Capture()
    log = logging.getLogger("app.core.context")
    log.addHandler(handler)
    log.setLevel(logging.INFO)
    app = _probe_app(settings)
    router = APIRouter()

    @router.get("/log")
    async def emit() -> dict[str, bool]:
        log.info("inside request")
        return {"ok": True}

    app.include_router(router, prefix="/t")
    try:
        with TestClient(app) as client:
            res = client.get("/t/log", headers={"x-user-context": json.dumps(USER)})
        line = json.loads(next(item for item in captured if "inside request" in item))
        assert line["request_id"] == res.headers["x-request-id"]
        assert line["user_id"] == "u1"
        assert line["role"] == "teacher"
        assert line["school_id"] == "s1"
    finally:
        log.removeHandler(handler)


# --- metrics -----------------------------------------------------------------------------------


def test_metrics_expose_engine_and_request_counters(client: TestClient) -> None:
    client.get("/health")
    res = client.get("/metrics")
    assert res.status_code == 200
    text = res.text
    assert "engine_up 1" in text
    assert 'engine_requests_total{method="GET",path="/health",status="200"}' in text
    assert "engine_request_seconds_bucket" in text
    assert "llm_calls_total" in text or "# HELP llm_calls_total" in text
    # The scrape itself is not counted, so the metric cannot grow just by being read.
    assert 'path="/metrics"' not in text


def test_metrics_registry_is_per_app() -> None:
    a = create_app(make_settings())
    b = create_app(make_settings())
    with TestClient(a) as ca, TestClient(b) as cb:
        ca.get("/health")
        assert 'path="/health"' in ca.get("/metrics").text
        assert 'path="/health"' not in cb.get("/metrics").text


def test_llm_call_recording_updates_counters(app: FastAPI) -> None:
    metrics = app.state.metrics
    metrics.record_llm_call(
        tool="worksheet-builder",
        model="gemini-2.5-flash",
        status="ok",
        input_tokens=120,
        output_tokens=80,
    )
    text = metrics.exposition().decode()
    assert (
        'llm_calls_total{model="gemini-2.5-flash",status="ok",tool="worksheet-builder"} 1.0' in text
    )
    assert 'llm_tokens_total{direction="input"} 120.0' in text
    assert 'llm_tokens_total{direction="output"} 80.0' in text


# --- health / ready without dependencies -------------------------------------------------------


def test_health_reports_unconfigured_dependencies_and_model_config(client: TestClient) -> None:
    body = client.get("/health").json()
    assert body["status"] == "ok"
    assert body["checks"] == {
        "db": "not_configured",
        "redis": "not_configured",
        "llm": "not_configured",
        "jobs": "not_configured",
        "hub_sync": "not_configured",
    }
    assert body["models"]["provider"] == "none"
    assert body["models"]["generate"] == "gemini-2.5-flash"
    assert body["models"]["api_key"] == "missing"


def test_ready_is_200_when_nothing_configured_is_unavailable(client: TestClient) -> None:
    res = client.get("/ready")
    assert res.status_code == 200
    assert res.json()["ready"] is True


def test_ready_is_503_when_the_database_does_not_answer() -> None:
    # A valid URL to a port nobody listens on: configured, but unavailable.
    settings = make_settings(database_url="postgresql+asyncpg://rl:rl@127.0.0.1:1/rl")
    with TestClient(create_app(settings)) as client:
        res = client.get("/ready")
        assert res.status_code == 503
        assert res.json()["checks"]["db"] == "unavailable"
        assert client.get("/health").json()["status"] == "degraded"


def test_settings_reject_a_non_asyncpg_database_url() -> None:
    with pytest.raises(ValueError, match="postgresql\\+asyncpg"):
        make_settings(database_url="postgresql://rl:rl@localhost/rl")


# --- auth runs before any database work --------------------------------------------------------


def test_a_request_without_the_secret_never_reaches_the_database(settings: Settings) -> None:
    with TestClient(_probe_app(settings)) as client:
        res = client.get("/t/needs-db", headers={"x-user-context": json.dumps(USER)})
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "UNAUTHORIZED"


def test_a_db_route_without_a_database_is_a_clear_503(settings: Settings) -> None:
    with TestClient(_probe_app(settings)) as client:
        res = client.get(
            "/t/needs-db",
            headers={"x-service-secret": TEST_SECRET, "x-user-context": json.dumps(USER)},
        )
    assert res.status_code == 503
    assert res.json()["error"]["code"] == "SERVICE_UNAVAILABLE"
