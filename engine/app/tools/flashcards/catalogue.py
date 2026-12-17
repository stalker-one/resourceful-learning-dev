"""What the seeded pool actually holds, as something a learner can browse (#1009).

18,786 cards across 1,622 topics went into the pool in #1002, and until now nothing could reach
them: the deck list shows the decks a learner has already made, so a new account saw an empty page
in front of a full library.

This is the other half of that. It does not generate anything and it does not hand over any
cards — it answers "which topics already have a deck waiting, and what are they called", so the
client can show them and the learner can open one. Opening it goes through `build_deck` exactly as
it always did, which serves from the pool, costs nothing and arrives instantly.

The names come from the hub mirror rather than from the pool rows, because the pool is keyed on
ids and a topic that has been renamed upstream should show its new name.
"""

from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy import Select, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.hub.models import RhAvailability, RhKeyStage, RhSubject, RhTopic, RhUnit, RhYearGroup
from app.tools.flashcards.models import FlashcardRow
from app.tools.flashcards.naming import strip_ordering

#: Never hand back the whole library in one response: 1,622 rows is nobody's idea of a page.
MAX_LIMIT = 60

#: Topics that are a test rather than something to learn. The hub carries an end-of-unit test as a
#: topic in its own right, and #1002 seeded those too, so the pool holds a few hundred decks
#: called "Unit test" — accurate, useless to browse, and all identical at a glance.
TEST_TOPIC_WORDS = ("unit test", "end of unit test", "end-of-unit test", "unit assessment")


@dataclass(frozen=True)
class CatalogueEntry:
    """One pre-built deck, as a browser would show it."""

    topic_id: int
    key_stage: str
    year_group: str
    subject: str
    unit: str
    topic: str
    cards: int
    cover_key: str | None


def _base() -> Select[tuple]:
    """Pools that exist, named from the mirror.

    Driven from `rh_availability` for the same reason the seeder is: a unit exists once but is
    *offered* to particular (key stage, year) pairs, and a pool belongs to the year it was written
    for. `RhYearGroup.name` is matched against the pool's own `year_group` so a Year 3 pool is not
    labelled Year 6 by a second row of the same unit.

    **Deliberately not filtered by prompt version (#1052).**

    It used to be, and the cost was severe: bumping the prompt made the *entire library* vanish
    from Explore until a full re-seed — thousands of model calls — had finished. That is exactly
    what happened at `@3`, and the shelf showed "nothing written yet" over a pool holding 1,355
    perfectly good cards.

    Browsing an older deck is safe. The card shapes only ever gain fields, and the screen is
    built to read well without them; and opening one goes through `build_deck`, which *does* key
    on the exact version, so it is regenerated at the current prompt on its way to the learner.
    What the version decides is what gets written, not what may be looked at.
    """
    return (
        select(
            FlashcardRow.topic_id,
            RhKeyStage.code.label("key_stage"),
            RhYearGroup.name.label("year_group"),
            RhSubject.name.label("subject"),
            RhUnit.name.label("unit"),
            RhTopic.name.label("topic"),
            func.count(FlashcardRow.id).label("cards"),
            func.min(FlashcardRow.cover_key).label("cover_key"),
        )
        .join(RhTopic, RhTopic.id == FlashcardRow.topic_id)
        .join(RhUnit, RhUnit.id == RhTopic.unit_id)
        .join(RhAvailability, RhAvailability.unit_id == RhUnit.id)
        .join(RhKeyStage, RhKeyStage.code == RhAvailability.key_stage_code)
        .join(
            RhYearGroup,
            (RhYearGroup.code == RhAvailability.year_group_code)
            & (RhYearGroup.name == FlashcardRow.year_group),
        )
        .join(RhSubject, RhSubject.id == RhAvailability.subject_id)
        .group_by(
            FlashcardRow.topic_id,
            RhKeyStage.code,
            RhYearGroup.name,
            RhSubject.name,
            RhUnit.name,
            RhTopic.name,
        )
    )


async def browse(
    session: AsyncSession,
    *,
    key_stage: str | None = None,
    year_group: str | None = None,
    subject: str | None = None,
    limit: int = 24,
    seed: int | None = None,
) -> list[CatalogueEntry]:
    """Decks already written, shuffled.

    Shuffled rather than ordered, because 1,622 topics sorted by name is the same twenty every
    time somebody opens the page, and the twenty that happen to start with A are not the twenty
    worth showing. A `seed` makes a shuffle repeatable, which is what a test needs and what a
    second page of the same browse would need.
    """
    stmt = _base()
    if key_stage:
        stmt = stmt.where(RhKeyStage.code.ilike(key_stage))
    if year_group:
        stmt = stmt.where(RhYearGroup.name.ilike(year_group))
    if subject:
        stmt = stmt.where(RhSubject.name.ilike(f"%{subject}%"))

    # An end-of-unit test is a topic in the hub and was seeded like one; it is not something to
    # browse, and a page of twenty decks all called "Unit test" is worse than nothing.
    for phrase in TEST_TOPIC_WORDS:
        stmt = stmt.where(~RhTopic.name.ilike(f"%{phrase}%"))

    # A pool with a handful of cards in it is a failed seed, not a deck worth offering.
    stmt = stmt.having(func.count(FlashcardRow.id) >= 6)

    shuffle = func.random() if seed is None else func.md5(func.concat(seed, RhTopic.name))
    stmt = stmt.order_by(shuffle)
    stmt = stmt.limit(max(1, min(limit, MAX_LIMIT)))

    rows = (await session.execute(stmt)).all()
    return [
        CatalogueEntry(
            topic_id=int(row.topic_id),
            key_stage=row.key_stage or "",
            year_group=row.year_group or "",
            subject=row.subject or "",
            unit=row.unit or "",
            # The shelf shows these as deck names, so they lose the hub's ordering prefix the
            # same way a generated deck's title does (#1039).
            topic=strip_ordering(row.topic or ""),
            cards=int(row.cards),
            cover_key=row.cover_key,
        )
        for row in rows
    ]


__all__ = ["MAX_LIMIT", "CatalogueEntry", "browse"]
