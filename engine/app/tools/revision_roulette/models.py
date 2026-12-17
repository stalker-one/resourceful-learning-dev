"""``roulette_blurbs``: one cached "Did you know?" line per topic and prompt version.

A spin has to answer in well under a second, so the model is never called while the learner
waits. The first spin on a topic serves a plain line built from the curriculum itself and asks
the model for a better one in the background; every spin after that reads this table.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import DateTime, Index, Integer, String, Text, select
from sqlalchemy.dialects.postgresql import UUID, insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class RouletteBlurbRow(Base):
    __tablename__ = "roulette_blurbs"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    topic_id: Mapped[int] = mapped_column(Integer, nullable=False)
    prompt_version: Mapped[str] = mapped_column(String(64), nullable=False)
    blurb: Mapped[str] = mapped_column(Text, nullable=False)
    model: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(UTC)
    )


Index(
    "ix_roulette_blurbs_topic",
    RouletteBlurbRow.topic_id,
    RouletteBlurbRow.prompt_version,
    unique=True,
)


async def read_blurb(session: AsyncSession, topic_id: int, prompt_version: str) -> str | None:
    stmt = select(RouletteBlurbRow.blurb).where(
        RouletteBlurbRow.topic_id == topic_id,
        RouletteBlurbRow.prompt_version == prompt_version,
    )
    return (await session.execute(stmt)).scalar_one_or_none()


async def write_blurb(
    session: AsyncSession, *, topic_id: int, prompt_version: str, blurb: str, model: str
) -> None:
    """Idempotent: two spins racing on a cold topic must not fight over the row."""
    stmt = (
        insert(RouletteBlurbRow)
        .values(topic_id=topic_id, prompt_version=prompt_version, blurb=blurb, model=model)
        .on_conflict_do_nothing(index_elements=["topic_id", "prompt_version"])
    )
    await session.execute(stmt)
    await session.commit()
