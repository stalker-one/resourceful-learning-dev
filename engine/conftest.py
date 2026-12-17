"""Shared fixtures, at the engine root so the ``tests/`` suite and every tool suite under
``app/tools/<tool>/tests`` see the same settings, app client and migrated database.

Every test builds its own application through :func:`app.main.create_app` with explicit settings,
so no test depends on a ``.env`` file or on environment variables leaking in from the developer's
shell. That is also why ``Settings`` is constructed with ``_env_file=None`` here.
"""

from __future__ import annotations

import os
from collections.abc import Iterator
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import SecretStr

from app.core.settings import Settings, get_settings
from app.main import create_app

TEST_SECRET = "test-service-secret-0123456789"
ENGINE_ROOT = Path(__file__).resolve().parent


def make_settings(**overrides: object) -> Settings:
    """A ``Settings`` that ignores ``.env`` and the process environment."""
    values: dict[str, object] = {
        "engine_env": "test",
        "engine_service_secret": SecretStr(TEST_SECRET),
        "log_level": "WARNING",
        "features_enabled": "",
    }
    values.update(overrides)
    return Settings(_env_file=None, **values)  # type: ignore[call-arg]


@pytest.fixture(autouse=True)
def _isolate_settings_cache() -> Iterator[None]:
    """Stops one test's cached global settings from leaking into the next."""
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


@pytest.fixture
def settings() -> Settings:
    return make_settings()


@pytest.fixture
def app(settings: Settings) -> FastAPI:
    return create_app(settings)


@pytest.fixture
def client(app: FastAPI) -> Iterator[TestClient]:
    # As a context manager so the lifespan runs and ``started_at`` exists for uptime.
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def auth_headers() -> dict[str, str]:
    return {"x-service-secret": TEST_SECRET}


# --- PostgreSQL for the ``db`` suite ------------------------------------------------------------
#
# ``TEST_DATABASE_URL`` (``postgresql+asyncpg://…``) when set, otherwise a throwaway
# ``pgvector/pgvector:pg17`` container via testcontainers when Docker is reachable; without either
# the ``db``-marked tests skip with a reason. Session-scoped: one container, migrated once.


def _docker_reachable() -> bool:
    try:
        import docker

        docker.from_env().ping()
        return True
    except Exception:
        return False


@pytest.fixture(scope="session")
def database_url() -> Iterator[str]:
    url = os.environ.get("TEST_DATABASE_URL")
    if url:
        yield url
        return
    if not _docker_reachable():
        pytest.skip("no TEST_DATABASE_URL and Docker is not reachable for testcontainers")
    from testcontainers.postgres import PostgresContainer

    with PostgresContainer("pgvector/pgvector:pg17", driver="asyncpg") as pg:
        yield pg.get_connection_url()


@pytest.fixture(scope="session")
def migrated_url(database_url: str) -> str:
    """Runs ``alembic upgrade head`` once per session on a fresh schema."""
    from alembic import command
    from alembic.config import Config

    config = Config(str(ENGINE_ROOT / "alembic.ini"))
    config.set_main_option("script_location", str(ENGINE_ROOT / "alembic"))
    # alembic reads -x url=... through get_x_argument; emulate the CLI option.
    config.cmd_opts = type("Opts", (), {"x": [f"url={database_url}"]})()
    command.upgrade(config, "head")
    return database_url
