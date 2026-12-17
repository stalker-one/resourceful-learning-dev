"""Questions about the mirror that a tool asks before it generates anything.

The curriculum already knows where a topic sits. A caller that has a topic id but not the whole
position — Revision Roulette hands one over without a year group, because a learner can spin
without one — should not be refused for a fact the mirror can supply.
"""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.hub.models import RhAvailability, RhTopic, RhYearGroup


async def year_group_for_unit(
    session: AsyncSession, *, unit_id: int, key_stage: str
) -> str | None:
    """The year group this unit is taught in, for a whole-unit request (#1109).

    The same question `year_group_for_topic` answers, asked one level up: a unit-level test or
    worksheet has no topic to reach the availability rows through, but those rows are keyed on
    the unit anyway — the topic was only ever the way in.
    """
    row = (
        await session.execute(
            select(RhAvailability.year_group_code)
            .join(RhYearGroup, RhYearGroup.code == RhAvailability.year_group_code)
            .where(RhAvailability.unit_id == unit_id, RhAvailability.key_stage_code == key_stage)
            .order_by(RhYearGroup.sort_order)
            .limit(1)
        )
    ).first()
    return row[0] if row else None


async def year_group_for_topic(
    session: AsyncSession, *, topic_id: int, key_stage: str
) -> str | None:
    """The year group this topic is taught in, or ``None`` when the mirror cannot say.

    A unit can be offered to several years of the same key stage; the earliest one is the safest
    guess for difficulty, and the caller always sent the key stage, so the choice stays inside it.
    """
    row = (
        await session.execute(
            select(RhAvailability.year_group_code)
            .join(RhTopic, RhTopic.unit_id == RhAvailability.unit_id)
            .join(RhYearGroup, RhYearGroup.code == RhAvailability.year_group_code)
            .where(RhTopic.id == topic_id, RhAvailability.key_stage_code == key_stage)
            .order_by(RhYearGroup.sort_order)
            .limit(1)
        )
    ).first()
    return row[0] if row else None
