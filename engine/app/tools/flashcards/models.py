"""The seeded card pool and the record of the runs that filled it (#1002).

Three tables, and the reason for each:

* ``flashcard_cards`` — the pool. One row per card, keyed by where it belongs and which prompt
  wrote it. This is what makes a seeded topic open instantly and for nothing: ``build_deck``
  serves from here first and only asks the model when the pool is thin, exactly as Test Me's
  question pool has worked since #698.

  Keeping cards as rows rather than one JSON deck is what lets PostgreSQL do the work the tool
  needs — count a pool without loading it, exclude fronts the learner has already seen, and top
  up a thin topic without rewriting the rest.

* ``flashcard_seed_runs`` / ``flashcard_seed_topics`` — what a seeding run attempted and how it
  went. A run over the whole hub is thousands of topics and hours of model calls; it *will* be
  interrupted, and the only thing worse than that is starting again. One row per topic with a
  status is what makes a run resumable, re-runnable for failures only, and auditable afterwards
  when somebody asks why a particular topic has no cards.

The pool is the engine's, in the engine's database. Nothing here is Mongo's business: the server
still asks for a deck the way it always has, and a seeded topic simply answers without a
generation behind it.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import (
    DateTime,
    Index,
    Integer,
    String,
    Text,
    func,
    select,
    text,
    update,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


def _utcnow() -> datetime:
    return datetime.now(UTC)


class FlashcardRow(Base):
    """One pooled card.

    Keyed by topic **and year group** as well as band, style and prompt version: a hub topic can
    be taught in more than one year, and a Year 3 deck and a Year 6 deck on the same topic are not
    the same cards. The server's own deck key makes the same distinction (#937).
    """

    __tablename__ = "flashcard_cards"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    card_id: Mapped[str] = mapped_column(String(64), nullable=False)
    #: `topic` or `unit` (#1040).
    #:
    #: A deck can cover one topic or a whole unit, and both are filed under a hub id — but the
    #: two id spaces are separate tables, so unit 42 and topic 42 are different things. Without
    #: this they would share a pool row and serve each other's cards.
    scope: Mapped[str] = mapped_column(
        String(8), nullable=False, default="topic", server_default="topic"
    )
    topic_id: Mapped[int] = mapped_column(Integer, nullable=False)
    year_group: Mapped[str] = mapped_column(String(48), nullable=False, default="")
    band: Mapped[str] = mapped_column(String(16), nullable=False)
    style: Mapped[str] = mapped_column(String(24), nullable=False)
    prompt_version: Mapped[str] = mapped_column(String(64), nullable=False)
    model: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    #: The deck's title and cover travel with every card, so one row answers a cold request.
    deck_title: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    cover_key: Mapped[str | None] = mapped_column(String(64))
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    times_served: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow, server_default=func.now()
    )


Index(
    "ix_flashcard_cards_pool",
    FlashcardRow.scope,
    FlashcardRow.topic_id,
    FlashcardRow.year_group,
    FlashcardRow.band,
    FlashcardRow.style,
    FlashcardRow.prompt_version,
)
Index(
    "ix_flashcard_cards_unique",
    FlashcardRow.scope,
    FlashcardRow.topic_id,
    FlashcardRow.year_group,
    FlashcardRow.prompt_version,
    FlashcardRow.card_id,
    unique=True,
)


class SeedRun(Base):
    """One invocation of the seeder: what it was asked for, and how far it got."""

    __tablename__ = "flashcard_seed_runs"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    #: The filters this run was started with, as given. Empty means the whole hub.
    filters: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, default=dict)
    prompt_version: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="running")
    topics_total: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    topics_done: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    topics_failed: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    cards_written: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    covers_written: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    started_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow, server_default=func.now()
    )
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class SeedTopic(Base):
    """One topic inside a run: pending, done or failed, with the reason when it failed.

    The row is written **before** the model is called, not after. A run killed mid-topic then
    resumes knowing that topic was started and not finished, rather than silently skipping it.
    """

    __tablename__ = "flashcard_seed_topics"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    run_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), nullable=False)
    #: `topic` or `unit`, matching the pool row this seeded (#1040).
    scope: Mapped[str] = mapped_column(
        String(8), nullable=False, default="topic", server_default="topic"
    )
    topic_id: Mapped[int] = mapped_column(Integer, nullable=False)
    key_stage: Mapped[str] = mapped_column(String(32), nullable=False, default="")
    year_group: Mapped[str] = mapped_column(String(48), nullable=False, default="")
    subject: Mapped[str] = mapped_column(String(128), nullable=False, default="")
    unit: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    topic: Mapped[str] = mapped_column(String(255), nullable=False, default="")
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="pending")
    attempts: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    cards_written: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    cover_key: Mapped[str | None] = mapped_column(String(64))
    error: Mapped[str | None] = mapped_column(Text)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=_utcnow, server_default=func.now()
    )


Index("ix_flashcard_seed_topics_run", SeedTopic.run_id, SeedTopic.status)
Index("ix_flashcard_seed_topics_topic", SeedTopic.topic_id, SeedTopic.year_group)


# --------------------------------------------------------------------------- pool reads/writes


async def pool_size(
    session: AsyncSession,
    *,
    topic_id: int,
    scope: str = "topic",
    year_group: str,
    band: str,
    style: str,
    prompt_version: str,
) -> int:
    result = await session.execute(
        select(func.count())
        .select_from(FlashcardRow)
        .where(
            FlashcardRow.scope == scope,
            FlashcardRow.topic_id == topic_id,
            FlashcardRow.year_group == year_group,
            FlashcardRow.band == band,
            FlashcardRow.style == style,
            FlashcardRow.prompt_version == prompt_version,
        )
    )
    return int(result.scalar_one())


async def take_cards(
    session: AsyncSession,
    *,
    topic_id: int,
    scope: str = "topic",
    year_group: str,
    band: str,
    style: str,
    prompt_version: str,
    count: int,
    avoid: list[str],
) -> tuple[list[dict[str, Any]], str, str | None]:
    """`count` pooled cards, the deck's title and its cover key.

    Random order, preferring cards whose front the caller has not already got — a top-up should
    bring something new, and a learner re-opening a deck should not meet the same eight cards in
    the same order every time.
    """
    base = select(FlashcardRow).where(
        FlashcardRow.scope == scope,
        FlashcardRow.topic_id == topic_id,
        FlashcardRow.year_group == year_group,
        FlashcardRow.band == band,
        FlashcardRow.style == style,
        FlashcardRow.prompt_version == prompt_version,
    )
    rows = list((await session.execute(base.order_by(text("random()")).limit(count * 2))).scalars())
    if not rows:
        return [], "", None

    seen = {front.strip().lower() for front in avoid if front}
    fresh = [row for row in rows if str(row.payload.get("front", "")).strip().lower() not in seen]
    chosen = (fresh or rows)[:count]

    title = next((row.deck_title for row in rows if row.deck_title), "")
    cover = next((row.cover_key for row in rows if row.cover_key), None)
    await session.execute(
        update(FlashcardRow)
        .where(FlashcardRow.id.in_([row.id for row in chosen]))
        .values(times_served=FlashcardRow.times_served + 1)
    )
    return [row.payload for row in chosen], title, cover


async def add_cards(
    session: AsyncSession,
    *,
    topic_id: int,
    scope: str = "topic",
    year_group: str,
    band: str,
    style: str,
    prompt_version: str,
    model: str,
    deck_title: str,
    cover_key: str | None,
    cards: list[dict[str, Any]],
) -> int:
    """Stores new pool rows, skipping ids already present. Returns how many were added."""
    if not cards:
        return 0
    result = await session.execute(
        select(FlashcardRow.card_id).where(
            FlashcardRow.scope == scope,
            FlashcardRow.topic_id == topic_id,
            FlashcardRow.year_group == year_group,
            FlashcardRow.prompt_version == prompt_version,
        )
    )
    taken = set(result.scalars())
    added = 0
    for payload in cards:
        card_id = str(payload.get("id", ""))
        if not card_id or card_id in taken:
            continue
        session.add(
            FlashcardRow(
                card_id=card_id,
                scope=scope,
                topic_id=topic_id,
                year_group=year_group,
                band=band,
                style=style,
                prompt_version=prompt_version,
                model=model,
                deck_title=deck_title,
                cover_key=cover_key,
                payload=payload,
            )
        )
        taken.add(card_id)
        added += 1
    return added


__all__ = [
    "FlashcardRow",
    "SeedRun",
    "SeedTopic",
    "add_cards",
    "pool_size",
    "take_cards",
]
