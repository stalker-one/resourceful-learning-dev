"""FastAPI application factory and entry point.

``uvicorn app.main:app`` serves the engine. Everything is assembled in :func:`create_app` so tests
can build an application with overridden settings instead of relying on module import side effects.
"""

from __future__ import annotations

import logging
import time
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, Request, Response
from fastapi.responses import JSONResponse

from app import __version__
from app.core.auth import (
    USER_CONTEXT_HEADER,
    USER_SIGNATURE_HEADER,
    parse_user_context,
    verify_user_signature,
)
from app.core.context import set_user_context
from app.core.covers_api import router as covers_router
from app.core.db import Database, masked_url
from app.core.errors import EngineError, NotFoundError, install_error_handlers
from app.core.jobs import JobRunner
from app.core.jobs_api import router as jobs_router
from app.core.llm import build_llm_service
from app.core.logging import (
    REQUEST_ID_HEADER,
    configure_logging,
    new_request_id,
    set_request_id,
)
from app.core.metrics import Metrics, install_http_metrics, metrics_response
from app.core.settings import Settings, get_settings
from app.hub import HubRuntime, build_hub
from app.hub.admin import router as hub_admin_router
from app.hub.router import router as curriculum_router
from app.tools.registry import MountReport, mount

log = logging.getLogger(__name__)


@asynccontextmanager
async def _lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Startup and shutdown: database and Redis connections live for the process lifetime.

    Neither is mandatory to boot — ``/ready`` reports 503 until they answer — so a misconfigured
    dependency is visible in ``/health`` rather than hidden behind a crash loop.
    """
    settings: Settings = app.state.settings
    app.state.started_at = time.monotonic()

    app.state.db = None
    if settings.database_url:
        app.state.db = Database(
            settings.database_url, echo=settings.db_echo, pool_size=settings.db_pool_size
        )
        log.info("database configured", extra={"url": masked_url(settings.database_url)})

    app.state.redis = None
    if settings.redis_url:
        from redis.asyncio import Redis

        app.state.redis = Redis.from_url(settings.redis_url, socket_connect_timeout=2)
        log.info("redis configured")

    # The model client is process-wide; calls are recorded to ``llm_calls`` when a database is
    # configured, otherwise kept in memory (development without PostgreSQL).
    app.state.llm = build_llm_service(settings, db=app.state.db, metrics=app.state.metrics)
    log.info("llm configured", extra={"provider": settings.resolved_llm_provider})

    # Long generations run as jobs in this process (events streamed from memory, rows in Postgres).
    app.state.jobs = (
        JobRunner(
            app.state.db,
            concurrency=settings.jobs_concurrency,
            stall=settings.jobs_stall_seconds,
            ceiling=settings.jobs_ceiling_seconds,
        )
        if app.state.db is not None
        else None
    )
    if app.state.jobs is not None:
        # Nothing is running yet, so anything the table still calls running belongs to a process
        # that is gone: fail it rather than leave someone watching a job for ever (#217).
        await app.state.jobs.reap_orphans()

    # Resource Hub mirror: client + sync job + scheduler (needs the URL, the key and a database).
    hub: HubRuntime | None = build_hub(settings, app.state.db)
    app.state.hub = hub
    app.state.curriculum_sync = hub.curriculum_sync if hub else None
    app.state.hub_scheduler = hub.scheduler if hub else None
    if hub is not None and hub.scheduler is not None:
        hub.scheduler.start()
    log.info(
        "hub configured",
        extra={"enabled": hub is not None, "scheduler": bool(hub and hub.scheduler)},
    )

    report: MountReport = app.state.tools
    log.info(
        "engine started",
        extra={"version": __version__, "env": settings.engine_env, "tools": report.mounted},
    )
    try:
        yield
    finally:
        log.info("engine stopping")
        if app.state.jobs is not None:
            await app.state.jobs.shutdown()
        if app.state.hub is not None:
            await app.state.hub.aclose()
        if app.state.redis is not None:
            await app.state.redis.aclose()
        if app.state.db is not None:
            await app.state.db.dispose()


def _uptime_seconds(app: FastAPI) -> float:
    started: float | None = getattr(app.state, "started_at", None)
    return round(time.monotonic() - started, 3) if started is not None else 0.0


def create_app(settings: Settings | None = None) -> FastAPI:
    """Builds the application. ``settings`` is injectable for tests."""
    settings = settings or get_settings()
    configure_logging(settings.log_level)

    app = FastAPI(
        title="Resourceful Learning Engine",
        version=__version__,
        lifespan=_lifespan,
        # No public docs: the engine is internal, and an OpenAPI page is a map for anyone who does
        # reach it. Route contracts are documented in ``docs/tools/<feature>.md`` instead.
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
    )
    app.state.settings = settings
    app.state.metrics = Metrics()
    app.state.db = None
    app.state.redis = None
    app.state.llm = None
    app.state.hub = None
    app.state.curriculum_sync = None
    app.state.hub_scheduler = None
    app.state.jobs = None

    # Ensure the dependency resolves to *this* app's settings even when the cached global differs
    # (tests build several apps with different configurations in one process).
    app.dependency_overrides[get_settings] = lambda: settings

    install_error_handlers(app)
    # Middleware runs in reverse registration order: metrics wrap the context middleware.
    _install_request_context(app)
    install_http_metrics(app, app.state.metrics)
    _install_health_routes(app)
    app.include_router(hub_admin_router)
    app.include_router(curriculum_router)
    app.include_router(jobs_router)
    app.include_router(covers_router)
    app.state.tools = mount(app, settings)

    return app


def _install_request_context(app: FastAPI) -> None:
    @app.middleware("http")
    async def request_context_middleware(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        # Honour a caller-supplied id so a request can be traced from the server's log into ours;
        # mint one otherwise. Either way it goes on the response so the caller can quote it.
        request_id = request.headers.get(REQUEST_ID_HEADER) or new_request_id()
        set_request_id(request_id)

        # Bind the asserted user for logging and budgets. The auth dependency still decides whether
        # the request is allowed; a malformed header here is simply not bound (and the dependency
        # will reject it on protected routes).
        raw_user = request.headers.get(USER_CONTEXT_HEADER)
        if raw_user:
            try:
                secret = request.app.state.settings.engine_service_secret.get_secret_value()
                verify_user_signature(raw_user, request.headers.get(USER_SIGNATURE_HEADER), secret)
                set_user_context(parse_user_context(raw_user))
            except EngineError:
                set_user_context(None)
        try:
            response = await call_next(request)
        finally:
            set_user_context(None)
            set_request_id(None)
        response.headers[REQUEST_ID_HEADER] = request_id
        return response


async def _dependency_checks(app: FastAPI) -> dict[str, str]:
    """``ok`` / ``unavailable`` / ``not_configured`` per dependency, never raising."""
    checks: dict[str, str] = {}
    db: Database | None = app.state.db
    checks["db"] = "not_configured" if db is None else ("ok" if await db.ping() else "unavailable")

    redis = app.state.redis
    if redis is None:
        checks["redis"] = "not_configured"
    else:
        try:
            checks["redis"] = "ok" if await redis.ping() else "unavailable"
        except Exception:
            checks["redis"] = "unavailable"
    # No network call: a health probe must not spend tokens. "ok" means a provider is built.
    checks["llm"] = "not_configured" if app.state.llm is None else "ok"
    checks["jobs"] = "not_configured" if app.state.jobs is None else "ok"
    # Last sync outcome from rh_sync_runs (cached after the first run); never calls the hub.
    sync = app.state.curriculum_sync
    if sync is None:
        checks["hub_sync"] = "not_configured"
    else:
        state = (await sync.status()).state
        checks["hub_sync"] = state if state in {"ok", "failed", "running"} else "not_run"
    return checks


def _install_health_routes(app: FastAPI) -> None:
    """``/health``, ``/ready`` and ``/metrics`` — the only routes without the service secret.

    Docker healthchecks and a Prometheus scraper cannot present the secret, and none of these
    routes returns anything sensitive.
    """

    @app.get("/health", include_in_schema=False)
    async def health(request: Request) -> dict[str, Any]:
        report: MountReport = request.app.state.tools
        settings: Settings = request.app.state.settings
        checks = await _dependency_checks(request.app)
        sync = request.app.state.curriculum_sync
        scheduler = request.app.state.hub_scheduler
        next_run = scheduler.next_run_at() if scheduler is not None else None
        sync_report = (await sync.status()).as_dict() if sync is not None else None
        return {
            "status": "ok" if checks["db"] != "unavailable" else "degraded",
            "version": __version__,
            "env": settings.engine_env,
            "uptime_seconds": _uptime_seconds(request.app),
            "tools": {
                "mounted": report.mounted,
                "disabled": report.disabled,
                "broken": report.broken,
            },
            "checks": checks,
            "sync": {
                "curriculum": sync_report,
                "next_run_at": next_run.isoformat() if next_run else None,
            },
            "models": {
                "provider": settings.resolved_llm_provider,
                "generate": settings.gemini_model_generate,
                "validate": settings.gemini_model_validate,
                "embed": settings.gemini_model_embed,
                "api_key": "set" if settings.gemini_api_key else "missing",
            },
        }

    @app.get("/ready", include_in_schema=False)
    async def ready(request: Request) -> Response:
        """200 only when every configured dependency answers; the compose healthcheck target."""
        checks = await _dependency_checks(request.app)
        # A failed sync degrades health but does not take the engine out of rotation.
        ready = all(state != "unavailable" for key, state in checks.items() if key != "hub_sync")
        body = {"ready": ready, "checks": checks}
        return JSONResponse(status_code=200 if ready else 503, content=body)

    @app.get("/metrics", include_in_schema=False)
    async def metrics(request: Request) -> Response:
        settings: Settings = request.app.state.settings
        if not settings.metrics_enabled:
            raise NotFoundError("Metrics are disabled")
        return metrics_response(request.app.state.metrics)


app = create_app()
