"""Curriculum alignment: the requested topic exists in the mirror and sits where the request says
(unit, subject, key stage / year group availability). Objective overlap is advisory when the
hub lists objectives (it currently does not)."""

from __future__ import annotations

from collections.abc import Sequence

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.pipeline.types import Finding, Item
from app.hub.models import RhAvailability, RhTopic, RhUnit


async def curriculum_alignment(
    session: AsyncSession,
    *,
    topic_id: int | None,
    unit_id: int | None = None,
    subject_id: int | None = None,
    key_stage: str | None = None,
    year_group: str | None = None,
    items: Sequence[Item] = (),
) -> list[Finding]:
    """Whether the work asked for sits where the request says it does.

    `topic_id` may be `None` when the work covers a whole unit (#1109). The unit then carries the
    checks the topic used to: it is the thing that must exist, belong to the stated subject, and
    be offered for the stated key stage and year. Everything below this point is about the unit
    anyway — the topic only ever supplied it.
    """
    findings: list[Finding] = []
    topic = None
    if topic_id is not None:
        topic = await session.get(RhTopic, topic_id)
        if topic is None:
            return [
                _f("CURRICULUM_TOPIC_UNKNOWN", f"topic {topic_id} is not in the curriculum mirror")
            ]
        if unit_id is not None and topic.unit_id != unit_id:
            findings.append(
                _f("CURRICULUM_UNIT_MISMATCH", f"topic {topic_id} belongs to unit {topic.unit_id}")
            )
    elif unit_id is None:
        return [_f("CURRICULUM_TOPIC_UNKNOWN", "neither a topic nor a unit was given")]

    unit = await session.get(RhUnit, topic.unit_id if topic is not None else unit_id)
    if unit is None and topic is None:
        return [_f("CURRICULUM_UNIT_UNKNOWN", f"unit {unit_id} is not in the curriculum mirror")]
    if unit is not None and subject_id is not None and unit.subject_id != subject_id:
        findings.append(
            _f(
                "CURRICULUM_SUBJECT_MISMATCH",
                f"unit {unit.id} belongs to subject {unit.subject_id}",
            )
        )
    if key_stage and year_group and unit is not None:
        offered = (
            await session.execute(
                select(RhAvailability.id).where(
                    RhAvailability.unit_id == unit.id,
                    RhAvailability.key_stage_code == key_stage,
                    RhAvailability.year_group_code == year_group,
                )
            )
        ).first()
        if offered is None:
            findings.append(
                _f(
                    "CURRICULUM_NOT_OFFERED",
                    f"unit {unit.id} is not offered for {key_stage} {year_group}",
                )
            )
    objectives = [o.lower() for o in topic.objectives] if topic is not None else []
    if objectives and items:
        words = {w for o in objectives for w in o.split() if len(w) > 4}
        hits = sum(1 for item in items if any(w in item.stem.lower() for w in words))
        if hits == 0:
            findings.append(
                Finding(
                    severity="advisory",
                    code="CURRICULUM_OBJECTIVES",
                    message="no item mentions any of the topic's objectives",
                    validator="curriculum",
                )
            )
    return findings


def _f(code: str, message: str) -> Finding:
    return Finding(severity="blocking", code=code, message=message, validator="curriculum")
