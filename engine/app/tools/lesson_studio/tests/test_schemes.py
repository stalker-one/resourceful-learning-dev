"""``lesson-studio`` Schemes of Learning (#1240): plan a term, then rewrite one week."""

from __future__ import annotations

import asyncio
from typing import Any

from fastapi.testclient import TestClient

from app.core.llm import FakeProvider, LlmService
from app.tools.lesson_studio import prompts, schemes
from app.tools.lesson_studio.schemas import RegenerateWeekInput, SchemeInput, SchemePlan
from app.tools.lesson_studio.tests.test_planner import CONTEXT, HEADERS, client

__all__ = ["client"]


def scheme_json(**changes: Any) -> dict[str, Any]:
    return {
        "context": {**CONTEXT, "topic": "Number: fractions and ratio"},
        "layout": "term-overview",
        "units": [
            {"title": "Fractions", "topics": ["Equivalent fractions", "Adding fractions"]},
            {"title": "Ratio", "topics": []},
        ],
        "weeks": 3,
        "lessonsPerWeek": 2,
        "notes": "Mock exams in week 3.",
        **changes,
    }


def week(number: int, **changes: Any) -> dict[str, Any]:
    return {
        "number": number,
        "unit": "Fractions",
        "topic": f"Topic {number}",
        "objective": "Find equivalent fractions",
        "lessons": ["Scaling fractions", "Simplifying fractions"],
        "assessment": "Exit quiz",
        "support": "",
        "standards": [],
        **changes,
    }


def test_the_prompt_carries_the_class_units_layout_and_notes() -> None:
    inclusive = SchemeInput.model_validate(scheme_json(layout="inclusive"))
    text = prompts.scheme_prompt(inclusive)
    assert "SCHEME TITLE: Number: fractions and ratio" in text
    assert "1. Fractions: Equivalent fractions; Adding fractions" in text
    assert "2. Ratio (choose sensible topics)" in text
    assert "WEEKS: 3" in text and "LESSONS PER WEEK: 2" in text
    assert "INCLUSIVE LEARNING PLAN" in text and "Mock exams in week 3." in text
    assert "- EAL: Sentence starters" in text
    term = prompts.scheme_prompt(SchemeInput.model_validate(scheme_json()))
    assert "TERM OVERVIEW" in term and "INCLUSIVE" not in term


def test_the_plan_has_exactly_the_weeks_and_lessons_asked_for() -> None:
    payload = SchemeInput.model_validate(
        scheme_json(context={**CONTEXT, "teacherStandards": "MA3.1 Use equivalent fractions"})
    )
    provider = FakeProvider().queue_json(
        {
            "overview": "Fractions then ratio.",
            "weeks": [
                week(
                    7,
                    lessons=["One", "", "Two", "Three"],
                    standards=[
                        {"code": "MA3.1", "text": "Use equivalent fractions"},
                        {"code": "KS3.N4", "text": "Ratio notation"},
                        {"code": "ks3.n4", "text": "again"},
                    ],
                ),
                week(9, lessons=["Only one"], objective="x" * 900),
            ],
        }
    )
    plan = asyncio.run(schemes.plan_scheme(LlmService(provider), payload))
    assert [w.number for w in plan.weeks] == [1, 2, 3]
    first, second, third = plan.weeks
    assert first.lessons == ["One", "Two"]
    assert [(s.code, s.ai_suggested) for s in first.standards] == [
        ("MA3.1", False),
        ("KS3.N4", True),
    ]
    assert second.lessons == ["Only one", "Topic 9: lesson 2"]
    assert len(second.objective) == 300
    # A week the model left out stays empty: code does not make up teaching.
    assert (third.topic, third.lessons, third.objective) == ("", [], "")
    call = provider.calls[0]
    assert call.options.tags["prompt"] == "lesson-studio.plan-scheme@2"


def test_one_week_is_rewritten_in_the_light_of_the_others() -> None:
    payload = RegenerateWeekInput.model_validate(
        {
            "scheme": scheme_json(),
            "weeks": [week(1), week(2, unit="Ratio"), week(3)],
            "number": 2,
            "instruction": "More practical work",
        }
    )
    provider = FakeProvider().queue_json(
        {
            "number": 5,
            "unit": "",
            "topic": "Ratio in recipes",
            "lessons": ["Recipes"],
            "standards": [],
        }
    )
    rewritten = asyncio.run(schemes.regenerate_week(LlmService(provider), payload))
    assert rewritten.number == 2
    assert rewritten.unit == "Ratio"  # kept when the model leaves it out
    assert rewritten.lessons == ["Recipes", "Ratio in recipes: lesson 2"]
    text = provider.calls[0].messages[-1].content
    assert "WEEK TO REWRITE: 2" in text and "TEACHER'S REQUEST: More practical work" in text
    assert '"topic": "Topic 3"' in text


#: The school tester's own SOL headings (#1320).
SCHOOL_COLUMNS = [
    {"heading": "Week", "field": "week"},
    {"heading": "Task", "field": None, "words": 40},
    {"heading": "Learning/Skills focus", "field": "topic", "words": 30},
    {"heading": "Links to marking criteria/AOs", "field": "standards"},
    {"heading": "School focus", "field": None},
    {"heading": "Going for Gold", "field": None, "words": 100},
]


def test_the_teachers_headings_and_words_go_to_the_ai() -> None:
    payload = SchemeInput.model_validate(scheme_json(columns=SCHOOL_COLUMNS))
    text = prompts.scheme_prompt(payload)
    assert "TABLE HEADINGS THE TEACHER CHOSE" in text
    own = '- "Task": a column of its own: in `cells`, {"heading": "Task", "text": ...}'
    assert own + ", about 40 words." in text
    assert '- "Learning/Skills focus": the week\'s focus (`topic`), about 30 words.' in text
    assert '- "Links to marking criteria/AOs": the week\'s `standards`.' in text
    assert '"Week"' not in text  # code numbers the weeks
    # Without headings of their own the prompt is as before.
    assert "TABLE HEADINGS" not in prompts.scheme_prompt(SchemeInput.model_validate(scheme_json()))
    rewrite = RegenerateWeekInput.model_validate(
        {"scheme": scheme_json(columns=SCHOOL_COLUMNS), "weeks": [week(1)], "number": 1}
    )
    assert '"Going for Gold"' in prompts.week_prompt(rewrite)


def test_every_own_heading_gets_a_cell_sized_to_its_words() -> None:
    payload = SchemeInput.model_validate(scheme_json(weeks=2, columns=SCHOOL_COLUMNS))
    provider = FakeProvider().queue_json(
        {
            "overview": "Observation to outcome.",
            "weeks": [
                week(
                    1,
                    topic="Observation drawing " * 10,
                    cells=[
                        {"heading": "going for gold", "text": "g" * 2000},
                        {"heading": "Task", "text": "Draw four buildings."},
                        {"heading": "Made up", "text": "dropped"},
                    ],
                )
            ],
        }
    )
    plan = asyncio.run(schemes.plan_scheme(LlmService(provider), payload))
    first, second = plan.weeks
    assert [cell.heading for cell in first.cells] == ["Task", "School focus", "Going for Gold"]
    assert first.cells[0].text == "Draw four buildings."
    assert first.cells[1].text == ""  # missed: left for the teacher
    # 100 words is room for about 800 characters; 30 words lets the focus run past 160.
    assert 790 <= len(first.cells[2].text) <= 800
    assert len(first.topic) > 160
    assert [cell.text for cell in second.cells] == ["", "", ""]


def test_output_schemas_have_no_bounds() -> None:
    schema = str(SchemePlan.model_json_schema())
    assert "maxLength" not in schema and "maxItems" not in schema


def test_scheme_routes(client: tuple[TestClient, FakeProvider]) -> None:
    test_client, provider = client
    provider.queue_json({"overview": "o", "weeks": [week(1), week(2), week(3)]})
    planned = test_client.post(
        "/tools/lesson-studio/plan-scheme", headers=HEADERS, json=scheme_json()
    )
    assert planned.status_code == 200
    assert len(planned.json()["weeks"]) == 3
    assert planned.json()["weeks"][0]["standards"] == []

    provider.queue_json(week(1, topic="New"))
    again = test_client.post(
        "/tools/lesson-studio/regenerate-week",
        headers=HEADERS,
        json={"scheme": scheme_json(), "weeks": [week(1)], "number": 1},
    )
    assert again.status_code == 200 and again.json()["topic"] == "New"

    too_many = test_client.post(
        "/tools/lesson-studio/plan-scheme", headers=HEADERS, json=scheme_json(weeks=40)
    )
    assert too_many.status_code == 422
