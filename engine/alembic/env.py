"""Alembic environment: async migrations against DATABASE_URL.

Runs online only (the engine has no offline SQL workflow). The URL is taken from the application
settings so ``.env`` is the single source; ``alembic -x url=...`` overrides it for ad-hoc runs.
"""

from __future__ import annotations

import asyncio
from logging.config import fileConfig

from alembic import context
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import async_engine_from_config

from app.core import models as _models  # noqa: F401 — registers every table on Base.metadata
from app.core.db import Base
from app.core.settings import get_settings
from app.hub import models as _hub_models  # noqa: F401 — the rh_* mirror tables
from app.tools.test_me import models as _test_me_models  # noqa: F401
from app.tools.worksheet_builder import models as _worksheet_models  # noqa: F401

config = context.config
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def _database_url() -> str:
    override = context.get_x_argument(as_dictionary=True).get("url")
    if override:
        return override
    url = get_settings().database_url
    if not url:
        msg = "DATABASE_URL is not set; alembic has nothing to migrate"
        raise RuntimeError(msg)
    return url


def _run_migrations(connection: Connection) -> None:
    context.configure(connection=connection, target_metadata=target_metadata, compare_type=True)
    with context.begin_transaction():
        context.run_migrations()


async def _run_async() -> None:
    section = config.get_section(config.config_ini_section, {})
    section["sqlalchemy.url"] = _database_url()
    engine = async_engine_from_config(section, prefix="sqlalchemy.")
    async with engine.connect() as connection:
        await connection.run_sync(_run_migrations)
    await engine.dispose()


if context.is_offline_mode():
    msg = "offline migrations are not supported for the engine"
    raise RuntimeError(msg)

asyncio.run(_run_async())
