"""``test_me_questions``: the validated question pool, one row per question.

The first test on a topic pays for a generation; every test after it samples from these rows,
which is what makes a warm start fast. Keeping questions as rows rather than a JSON blob lets
PostgreSQL do the work the tool actually needs:

* sample with ``ORDER BY random() LIMIT n`` while excluding what the learner just saw,
* count a pool (and spot a thin one) without loading it,
* keep ``times_served`` / ``times_correct`` per question, so a question nobody gets right can be
  retired and the weakness signal has something to stand on.

A row is keyed by topic, band and prompt version: a new prompt starts a new pool instead of
serving stale questions.
"""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

from sqlalchemy import DateTime, Index, Integer, String, delete, func, select, text, update
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


class TestMeQuestionRow(Base):
    __tablename__ = "test_me_questions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    question_id: Mapped[str] = mapped_column(String(64), nullable=False)
    #: Which id space `topic_id` is in (#1109): `topic` or `unit`.
    #:
    #: A whole-unit test pools its own questions, and unit 42 and topic 42 are rows in different
    #: tables — without this they would serve each other's questions. The column keeps its name
    #: because it is still "the thing this question is about", as in the flashcard pool (#1040).
    scope: Mapped[str] = mapped_column(String(16), nullable=False, default="topic")
    topic_id: Mapped[int] = mapped_column(Integer, nullable=False)
    band: Mapped[str] = mapped_column(String(16), nullable=False)
    prompt_version: Mapped[str] = mapped_column(String(64), nullable=False)
    model: Mapped[str] = mapped_column(String(64), nullable=False, default="")
    payload: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False)
    times_served: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    times_correct: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(UTC)
    )


Index(
    "ix_test_me_questions_pool",
    TestMeQuestionRow.scope,
    TestMeQuestionRow.topic_id,
    TestMeQuestionRow.band,
    TestMeQuestionRow.prompt_version,
)
Index(
    "ix_test_me_questions_unique",
    TestMeQuestionRow.scope,
    TestMeQuestionRow.topic_id,
    TestMeQuestionRow.prompt_version,
    TestMeQuestionRow.question_id,
    unique=True,
)


async def pool_size(
    session: AsyncSession,
    topic_id: int,
    band: str,
    prompt_version: str,
    *,
    scope: str = "topic",
) -> int:
    result = await session.execute(
        select(func.count())
        .select_from(TestMeQuestionRow)
        .where(
            TestMeQuestionRow.scope == scope,
        TestMeQuestionRow.topic_id == topic_id,
            TestMeQuestionRow.band == band,
            TestMeQuestionRow.prompt_version == prompt_version,
        )
    )
    return int(result.scalar_one())


async def existing_stems(
    session: AsyncSession,
    topic_id: int,
    band: str,
    prompt_version: str,
    limit: int = 20,
    *,
    scope: str = "topic",
) -> list[str]:
    """Stems already in the pool, so a top-up prompt can be told not to repeat them."""
    result = await session.execute(
        select(TestMeQuestionRow.payload["stem"].astext)
        .where(
            TestMeQuestionRow.scope == scope,
        TestMeQuestionRow.topic_id == topic_id,
            TestMeQuestionRow.band == band,
            TestMeQuestionRow.prompt_version == prompt_version,
        )
        .limit(limit)
    )
    return [row for row in result.scalars() if row]


async def unseen_size(
    session: AsyncSession,
    topic_id: int,
    band: str,
    prompt_version: str,
    exclude: list[str],
    *,
    scope: str = "topic",
) -> int:
    """How many pooled questions this learner has not been served yet."""
    stmt = (
        select(func.count())
        .select_from(TestMeQuestionRow)
        .where(
            TestMeQuestionRow.scope == scope,
        TestMeQuestionRow.topic_id == topic_id,
            TestMeQuestionRow.band == band,
            TestMeQuestionRow.prompt_version == prompt_version,
        )
    )
    if exclude:
        stmt = stmt.where(TestMeQuestionRow.question_id.notin_(exclude))
    return int((await session.execute(stmt)).scalar_one())


async def sample_questions(
    session: AsyncSession,
    *,
    topic_id: int,
    band: str,
    prompt_version: str,
    count: int,
    exclude: list[str],
    scope: str = "topic",
) -> list[dict[str, Any]]:
    """`count` random questions, preferring ones the learner has not just seen.

    Two passes rather than one clever query: the first excludes what they saw, the second tops up
    from the rest only when the pool is too small to avoid a repeat.
    """
    base = select(TestMeQuestionRow.payload).where(
        TestMeQuestionRow.scope == scope,
        TestMeQuestionRow.topic_id == topic_id,
        TestMeQuestionRow.band == band,
        TestMeQuestionRow.prompt_version == prompt_version,
    )
    fresh = base
    if exclude:
        fresh = fresh.where(TestMeQuestionRow.question_id.notin_(exclude))
    result = await session.execute(fresh.order_by(text("random()")).limit(count))
    chosen: list[dict[str, Any]] = list(result.scalars())
    if len(chosen) >= count:
        return chosen

    taken = {str(q.get("id")) for q in chosen}
    remainder = base.order_by(text("random()")).limit(count * 2)
    result = await session.execute(remainder)
    for payload in result.scalars():
        if str(payload.get("id")) in taken:
            continue
        chosen.append(payload)
        taken.add(str(payload.get("id")))
        if len(chosen) == count:
            break
    return chosen


async def add_questions(
    session: AsyncSession,
    *,
    topic_id: int,
    band: str,
    prompt_version: str,
    model: str,
    questions: list[dict[str, Any]],
    scope: str = "topic",
) -> int:
    """Stores new pool rows, skipping ids already present. Returns how many were added."""
    if not questions:
        return 0
    result = await session.execute(
        select(TestMeQuestionRow.question_id).where(
            TestMeQuestionRow.scope == scope,
            TestMeQuestionRow.topic_id == topic_id,
            TestMeQuestionRow.prompt_version == prompt_version,
        )
    )
    taken = set(result.scalars())
    added = 0
    for payload in questions:
        question_id = str(payload.get("id", ""))
        if not question_id or question_id in taken:
            continue
        session.add(
            TestMeQuestionRow(
                question_id=question_id,
                # Without this the row takes the column default, `topic` — so a whole-unit
                # batch was written into the topic pool and never read back (#1109).
                scope=scope,
                topic_id=topic_id,
                band=band,
                prompt_version=prompt_version,
                model=model,
                payload=payload,
            )
        )
        taken.add(question_id)
        added += 1
    return added


async def record_outcomes(
    session: AsyncSession, outcomes: dict[str, bool], *, prompt_version: str
) -> None:
    """Counts how often each question was served and answered correctly (one UPDATE per verdict)."""
    for correct in (True, False):
        ids = [qid for qid, was_correct in outcomes.items() if was_correct is correct]
        if not ids:
            continue
        await session.execute(
            update(TestMeQuestionRow)
            .where(
                TestMeQuestionRow.question_id.in_(ids),
                TestMeQuestionRow.prompt_version == prompt_version,
            )
            .values(
                times_served=TestMeQuestionRow.times_served + 1,
                times_correct=TestMeQuestionRow.times_correct + (1 if correct else 0),
            )
        )


async def clear_pool(
    session: AsyncSession, topic_id: int, prompt_version: str, *, scope: str = "topic"
) -> None:
    await session.execute(
        delete(TestMeQuestionRow).where(
            TestMeQuestionRow.scope == scope,
        TestMeQuestionRow.topic_id == topic_id,
            TestMeQuestionRow.prompt_version == prompt_version,
        )
    )


__all__ = [
    "TestMeQuestionRow",
    "add_questions",
    "clear_pool",
    "existing_stems",
    "pool_size",
    "record_outcomes",
    "sample_questions",
]
