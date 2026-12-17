"""``lesson-studio`` planner: goals, shape, the lesson with its QA pass, section rewrites."""

from __future__ import annotations

import asyncio
from collections.abc import Iterator
from typing import Any

import pytest
from fastapi.testclient import TestClient
from tests.conftest import TEST_SECRET, make_settings

from app.core.llm import FakeProvider, LlmService
from app.core.pipeline import PipelineEvent
from app.main import create_app
from app.tools.lesson_studio import planner, prompts
from app.tools.lesson_studio.schemas import (
    GeneratedLesson,
    GenerateLessonInput,
    GoalSuggestions,
    LessonContext,
    LessonPlan,
    QaReport,
    RegenerateInput,
    ShapedLesson,
    ShapeInput,
    SuggestGoalsInput,
)

HEADERS = {
    "x-service-secret": TEST_SECRET,
    "x-user-context": '{"user_id": "t1", "role": "teacher", "school_id": "s1"}',
}

CONTEXT: dict[str, Any] = {
    "subject": "Mathematics",
    "yearGroup": "Year 9",
    "curriculumName": "England National Curriculum",
    "className": "9X",
    "attainment": "mixed",
    "needs": ["EAL"],
    "supportGroups": [{"name": "EAL", "strategy": "Sentence starters"}],
    "topic": "Equivalent fractions",
    "durationMinutes": 60,
}

SECTIONS = [
    {"phase": "starter", "title": "Starter", "minutes": 10, "teacherNotes": "Recap halves"},
    {"phase": "main", "title": "Main activity", "minutes": 40, "teacherNotes": ""},
    {"phase": "plenary", "title": "Plenary", "minutes": 10, "teacherNotes": ""},
]


def plan_json(
    minutes: tuple[int, int, int] = (5, 45, 10), title: str = "Fractions"
) -> dict[str, Any]:
    phases = ("starter", "main", "plenary")
    return {
        "overview": {
            "title": title,
            "summary": "Pupils find equivalent fractions.",
            "learningObjectives": ["Find equivalent fractions", "Find equivalent fractions"],
            "successCriteria": ["I can scale a fraction"],
            "keyVocabulary": ["numerator", "denominator"],
        },
        "sequence": [
            {
                "phase": phase,
                "title": phase.title(),
                "minutes": length,
                "teacherDoes": "Model it",
                "pupilsDo": "Practise",
                "checkForUnderstanding": "Mini whiteboards",
            }
            for phase, length in zip(phases, minutes, strict=True)
        ],
        "teacherScript": [{"phase": "starter", "minutes": 5, "script": "Good morning"}],
        "pupilActivities": [{"title": "Task", "instructions": "Complete the table"}],
        "resources": [{"name": "Mini whiteboards", "purpose": "Checks"}],
        "differentiation": {
            "support": ["Fraction wall"],
            "challenge": ["Simplify"],
            "adaptations": [{"need": "EAL", "adaptation": "Sentence starters"}],
        },
        "assessment": {
            "questions": [
                {"question": "1/2 = ?/4", "answer": "2", "kind": "recall"},
                {"question": "Blank answer", "answer": " "},
            ],
            "misconceptions": [{"misconception": "Add tops", "correction": "Multiply both"}],
            "exitTicket": "Write 3/4 another way",
        },
        "standards": [{"code": "", "text": "Use equivalent fractions"}],
    }


def lesson_input() -> GenerateLessonInput:
    shape = ShapedLesson.model_validate(
        {
            "sections": [
                {"phase": s["phase"], "title": s["title"], "minutes": s["minutes"], "activity": "x"}
                for s in SECTIONS
            ]
        }
    )
    return GenerateLessonInput(
        context=LessonContext.model_validate(CONTEXT), goal="Find equivalent fractions", shape=shape
    )


def test_output_schemas_carry_no_bounds_gemini_would_refuse() -> None:
    for model in (GoalSuggestions, ShapedLesson, LessonPlan, QaReport, GeneratedLesson):
        text = str(model.model_json_schema())
        for bound in ("maxLength", "maxItems", "minLength", "minItems"):
            assert bound not in text, (model.__name__, bound)


def test_fit_minutes_adds_up_to_the_lesson() -> None:
    assert planner.fit_minutes([5, 45, 10], 60) == [5, 45, 10]
    assert sum(planner.fit_minutes([10, 10, 10], 50)) == 50
    assert sum(planner.fit_minutes([0, 0], 45)) == 45
    assert all(m >= 1 for m in planner.fit_minutes([1, 200, 1], 30))


def test_goals_are_three_unique_and_clipped() -> None:
    provider = FakeProvider().queue_json(
        {"goals": ["Explain A", "explain a", "Compare B", "x" * 500, "Extra"], "standards": []}
    )
    result = asyncio.run(
        planner.suggest_goals(
            LlmService(provider),
            SuggestGoalsInput(
                context=LessonContext.model_validate(CONTEXT), current_goal="my goal"
            ),
        )
    )
    assert len(result.goals) == 3
    assert result.goals[0] == "Explain A"
    assert len(result.goals[2]) == 300


def test_goal_prompt_carries_the_class_and_the_teachers_goal() -> None:
    text = prompts.goals_prompt(LessonContext.model_validate(CONTEXT), "pupils learn fractions")
    assert "Year 9" in text and "EAL: Sentence starters" in text
    assert "pupils learn fractions" in text
    assert "(none supplied)" in text  # no teacher standards → the model is told so
    assert "UNIT:" not in text  # no unit given → no unit line at all


def test_a_unit_the_teacher_named_reaches_every_prompt() -> None:
    context = LessonContext.model_validate({**CONTEXT, "unit": "Picasso and portraiture"})
    text = prompts.context_block(context)
    assert "UNIT: Picasso and portraiture\nTOPIC: Equivalent fractions" in text


def test_shape_keeps_the_teachers_order_and_fills_the_lesson() -> None:
    provider = FakeProvider().queue_json(
        {
            "sections": [
                {"phase": "plenary", "title": "Exit", "minutes": 20, "activity": "Exit ticket"},
                {"phase": "starter", "title": "Recap", "minutes": 20, "activity": "Recap halves"},
            ],
            "keyVocabulary": ["numerator"],
            "improvements": ["Too much content for 60 minutes"],
        }
    )
    payload = ShapeInput.model_validate(
        {"context": CONTEXT, "goal": "Find equivalent fractions", "sections": SECTIONS}
    )
    shape = asyncio.run(planner.shape_lesson(LlmService(provider), payload))
    assert [s.phase for s in shape.sections] == ["starter", "main", "plenary"]
    assert shape.sections[0].title == "Recap"
    # The main section the model left out keeps the teacher's own title and a share of the time.
    assert shape.sections[1].title == "Main activity"
    assert sum(s.minutes for s in shape.sections) == 60
    assert shape.improvements == ["Too much content for 60 minutes"]


def test_lesson_runs_the_quality_check_and_applies_its_corrections() -> None:
    corrected = plan_json(title="Equivalent fractions")
    provider = (
        FakeProvider()
        .queue_json(plan_json(minutes=(10, 30, 10)))
        .queue_json(
            {
                "issues": [
                    {
                        "section": "assessment",
                        "severity": "major",
                        "problem": "Answer missing",
                        "correction": "Add the answer",
                    }
                ],
                "plan": corrected,
            }
        )
    )
    events: list[PipelineEvent] = []

    async def sink(event: PipelineEvent) -> None:
        events.append(event)

    result = asyncio.run(planner.generate_lesson(LlmService(provider), lesson_input(), sink))
    plan = result.lesson.plan
    assert plan.overview.title == "Equivalent fractions"
    assert sum(step.minutes for step in plan.sequence) == 60
    assert plan.overview.learning_objectives == ["Find equivalent fractions"]
    # A question without an answer is dropped, never shown with a blank.
    assert [q.answer for q in plan.assessment.questions] == ["2"]
    assert result.lesson.qa[0].severity == "major"
    assert [e.stage for e in events] == ["draft", "validate", "done"]
    assert result.as_dict()["output"]["plan"]["overview"]["title"] == "Equivalent fractions"


def test_a_clean_check_keeps_the_draft_and_a_failed_check_never_loses_it() -> None:
    provider = FakeProvider().queue_json(plan_json()).queue_json({"issues": [], "plan": None})
    result = asyncio.run(planner.generate_lesson(LlmService(provider), lesson_input()))
    assert result.lesson.plan.overview.title == "Fractions"
    assert result.lesson.qa == []

    failing = FakeProvider().queue_json(plan_json()).queue_error(RuntimeError("model down"))
    kept = asyncio.run(planner.generate_lesson(LlmService(failing), lesson_input()))
    assert kept.lesson.plan.overview.title == "Fractions"


def test_regenerating_one_section_leaves_the_rest_alone() -> None:
    plan = LessonPlan.model_validate(plan_json())
    provider = FakeProvider().queue_json(
        {
            "assessment": {
                "questions": [{"question": "2/3 = ?/6", "answer": "4"}],
                "exitTicket": "New ticket",
            }
        }
    )
    payload = RegenerateInput(
        context=LessonContext.model_validate(CONTEXT),
        goal="Find equivalent fractions",
        plan=plan,
        section="assessment",
        instructions="Harder questions",
    )
    result = asyncio.run(planner.regenerate_section(LlmService(provider), payload))
    assert result.assessment.exit_ticket == "New ticket"
    assert result.overview.title == plan.overview.title
    assert result.pupil_activities == plan.pupil_activities


@pytest.fixture
def client() -> Iterator[tuple[TestClient, FakeProvider]]:
    app = create_app(make_settings(features_enabled="lesson-studio", llm_provider="fake"))
    with TestClient(app) as test_client:
        assert isinstance(app.state.llm, LlmService)
        yield test_client, app.state.llm.provider


def test_planner_routes(client: tuple[TestClient, FakeProvider]) -> None:
    test_client, provider = client
    provider.queue_json({"goals": ["Explain equivalence"], "standards": []})
    goals = test_client.post(
        "/tools/lesson-studio/suggest-goals", headers=HEADERS, json={"context": CONTEXT}
    )
    assert goals.status_code == 200
    assert goals.json()["goals"] == ["Explain equivalence"]

    provider.queue_json({"sections": [], "keyVocabulary": []})
    shape = test_client.post(
        "/tools/lesson-studio/shape-lesson",
        headers=HEADERS,
        json={"context": CONTEXT, "goal": "Find equivalent fractions", "sections": SECTIONS},
    )
    assert shape.status_code == 200
    assert sum(s["minutes"] for s in shape.json()["sections"]) == 60

    provider.queue_json(plan_json()).queue_json({"issues": []})
    lesson = test_client.post(
        "/tools/lesson-studio/generate-lesson?wait=true",
        headers=HEADERS,
        json=lesson_input().model_dump(mode="json", by_alias=True),
    )
    assert lesson.status_code == 200
    assert lesson.json()["plan"]["overview"]["title"] == "Fractions"

    bad = test_client.post(
        "/tools/lesson-studio/shape-lesson",
        headers=HEADERS,
        json={"context": {**CONTEXT, "durationMinutes": 5}, "goal": "x", "sections": []},
    )
    assert bad.status_code == 422
