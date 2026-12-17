"""Database layer: async SQLAlchemy over PostgreSQL 17 + pgvector.

One engine per process, created from ``DATABASE_URL`` (``postgresql+asyncpg://…``) at startup and
disposed at shutdown. Routes take a session through :func:`get_session`; everything else
(sync jobs, tools) opens one with :func:`session_scope`.

Embeddings use pgvector's ``Vector(EMBEDDING_DIM)`` column type. The dimension is fixed here —
``gemini-embedding-001`` is configured to 768 — and changing it is a migration, not a setting.
"""

from __future__ import annotations

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import Request
from sqlalchemy import text
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase

log = logging.getLogger(__name__)

EMBEDDING_DIM = 768


class Base(DeclarativeBase):
    """Declarative base every engine model extends (models live in ``app.core.models``)."""


class Database:
    """Owns the engine and session factory for the process."""

    def __init__(self, url: str, *, echo: bool = False, pool_size: int = 5) -> None:
        # asyncpg does its own statement caching; SQLAlchemy's pool handles connections.
        self.engine: AsyncEngine = create_async_engine(
            url, echo=echo, pool_size=pool_size, max_overflow=5, pool_pre_ping=True
        )
        self.sessions = async_sessionmaker(self.engine, expire_on_commit=False, class_=AsyncSession)

    @asynccontextmanager
    async def session(self) -> AsyncIterator[AsyncSession]:
        """A session that commits on success and rolls back on any exception."""
        async with self.sessions() as session:
            try:
                yield session
                await session.commit()
            except BaseException:
                await session.rollback()
                raise

    async def ping(self) -> bool:
        """``SELECT 1`` — the readiness check. False on any failure; never raises."""
        try:
            async with self.engine.connect() as conn:
                await conn.execute(text("SELECT 1"))
            return True
        except Exception:
            log.warning("database ping failed", exc_info=True)
            return False

    async def dispose(self) -> None:
        await self.engine.dispose()


def get_database(request: Request) -> Database:
    """FastAPI dependency: the process database, or a clear 503 when none is configured."""
    db: Database | None = getattr(request.app.state, "db", None)
    if db is None:
        from app.core.errors import ServiceUnavailableError

        raise ServiceUnavailableError("The engine has no database configured (DATABASE_URL)")
    return db


async def get_session(request: Request) -> AsyncIterator[AsyncSession]:
    """FastAPI dependency: one committed-on-success session per request."""
    async with get_database(request).session() as session:
        yield session


def masked_url(url: str) -> str:
    """The URL with its password hidden, for logs."""
    from sqlalchemy.engine import make_url

    try:
        return make_url(url).render_as_string(hide_password=True)
    except Exception:
        return "<unparseable DATABASE_URL>"


__all__: list[str] = [
    "EMBEDDING_DIM",
    "AsyncSession",
    "Base",
    "Database",
    "get_database",
    "get_session",
    "masked_url",
]
