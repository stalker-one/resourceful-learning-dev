"""Schemes of Learning (#1240, slide 22): a term planned week by week, refined a week at a time.

The model plans; code makes the result fit what was asked: exactly the weeks requested, numbered
from 1, the right number of lessons in each, text clipped to the table, and every standard the
teacher did not supply marked AI-suggested.
"""

from __future__ import annotations

import re

from app.core.llm import LlmService
from app.tools.lesson_studio import planner, prompts
from app.tools.lesson_studio.schemas import (
    MAX_COLUMN_WORDS,
    RegenerateWeekInput,
    SchemeCell,
    SchemeInput,
    SchemePlan,
    SchemeStandard,
    SchemeWeek,
)

_LINE = 160
_TEXT = 600
_STANDARDS = 4
#: Characters a word takes, roughly, so a column asked for N words is clipped well past it.
_CHARS_PER_WORD = 8
#: The longest a column may be: the most words a teacher may ask for (#1320).
MAX_COLUMN_CHARS = MAX_COLUMN_WORDS * _CHARS_PER_WORD


def _squash(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip().lower()


def _clip(text: str, limit: int) -> str:
    return planner._clip(text, limit)


def _standards(items: list[SchemeStandard], teacher: str) -> list[SchemeStandard]:
    """At most four per week, without repeats; the teacher's own are not marked AI-suggested."""
    given = _squash(teacher)
    kept: list[SchemeStandard] = []
    seen: set[str] = set()
    for item in items:
        code, text = _clip(item.code, 40), _clip(item.text, 300)
        key = _squash(code or text)
        if not key or key in seen:
            continue
        seen.add(key)
        mine = bool(given) and (
            (bool(code) and _squash(code) in given) or (bool(text) and _squash(text) in given)
        )
        kept.append(SchemeStandard(code=code, text=text, ai_suggested=not mine))
        if len(kept) == _STANDARDS:
            break
    return kept


def _key(heading: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", heading.lower()).strip()


def _room(words: int, default: int) -> int:
    """Characters a column may have: its own default, or room for the words asked for."""
    if not words:
        return default
    return min(max(default, words * _CHARS_PER_WORD), MAX_COLUMN_CHARS)


def _field_words(payload: SchemeInput, field: str) -> int:
    return next((column.words for column in payload.columns if column.field == field), 0)


def tidy_cells(cells: list[SchemeCell], payload: SchemeInput) -> list[SchemeCell]:
    """One cell per heading of the teacher's own, in the table's order, clipped to its words.

    A heading the model missed is an empty cell for the teacher to write or regenerate, and one
    it made up is dropped.
    """
    given: dict[str, str] = {}
    for cell in cells:
        key = _key(cell.heading)
        if key and key not in given and cell.text.strip():
            given[key] = cell.text.strip()
    return [
        SchemeCell(
            heading=column.heading.strip(),
            text=_clip(given.get(_key(column.heading), ""), _room(column.words, _TEXT)),
        )
        for column in payload.columns
        if column.field is None
    ]


def tidy_week(week: SchemeWeek, number: int, payload: SchemeInput) -> SchemeWeek:
    """One row as the table shows it: its number, the lessons asked for, every field clipped."""
    topic = _clip(week.topic, _room(_field_words(payload, "topic"), _LINE))
    unit = _clip(week.unit, _LINE)
    lessons = [_clip(title, _LINE) for title in week.lessons if title.strip()]
    lessons = lessons[: payload.lessons_per_week]
    focus = topic or unit
    while focus and len(lessons) < payload.lessons_per_week:
        lessons.append(f"{focus}: lesson {len(lessons) + 1}")
    return SchemeWeek(
        number=number,
        unit=unit,
        topic=topic,
        objective=_clip(week.objective, _room(_field_words(payload, "objective"), 300)),
        lessons=lessons,
        assessment=_clip(week.assessment, _room(_field_words(payload, "assessment"), 300)),
        support=_clip(week.support, _room(_field_words(payload, "support"), _TEXT)),
        standards=_standards(week.standards, payload.context.teacher_standards),
        cells=tidy_cells(week.cells, payload),
    )


def tidy_scheme(plan: SchemePlan, payload: SchemeInput) -> SchemePlan:
    """Exactly ``payload.weeks`` rows. A week the model left out stays empty for the teacher to
    write or regenerate: code never makes up teaching content."""
    weeks = [
        tidy_week(week, index, payload) for index, week in enumerate(plan.weeks[: payload.weeks], 1)
    ]
    for number in range(len(weeks) + 1, payload.weeks + 1):
        weeks.append(SchemeWeek(number=number, cells=tidy_cells([], payload)))
    return SchemePlan(overview=_clip(plan.overview, _TEXT), weeks=weeks)


async def plan_scheme(llm: LlmService, payload: SchemeInput) -> SchemePlan:
    value, _ = await planner._ask(
        llm,
        SchemePlan,
        prompts.SCHEME_SYSTEM,
        prompts.scheme_prompt(payload),
        name=prompts.SCHEME_NAME,
        version=prompts.SCHEME_VERSION,
        temperature=0.5,
    )
    return tidy_scheme(value, payload)


async def regenerate_week(llm: LlmService, payload: RegenerateWeekInput) -> SchemeWeek:
    value, _ = await planner._ask(
        llm,
        SchemeWeek,
        prompts.WEEK_SYSTEM,
        prompts.week_prompt(payload),
        name=prompts.WEEK_NAME,
        version=prompts.WEEK_VERSION,
        temperature=0.6,
    )
    week = tidy_week(value, payload.number, payload.scheme)
    if not week.unit:
        current = next((w for w in payload.weeks if w.number == payload.number), None)
        week.unit = current.unit if current else ""
    return week
