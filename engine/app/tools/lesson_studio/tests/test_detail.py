"""#1269 and #1302: the length and chunks a teacher asks of each part, and room for them."""

from __future__ import annotations

import asyncio

from app.core.llm import FakeProvider, LlmService
from app.tools.lesson_studio import planner, prompts
from app.tools.lesson_studio.schemas import (
    GenerateLessonInput,
    LessonContext,
    PlanSection,
    ShapedLesson,
    ShapeInput,
)
from app.tools.lesson_studio.tests.test_planner import CONTEXT, SECTIONS, plan_json

PARTS = [("starter", "Starter", 10), ("main", "Main activity", 40), ("plenary", "Plenary", 10)]


def sections(**main: object) -> list[PlanSection]:
    return [
        PlanSection.model_validate({**s, **(main if s["phase"] == "main" else {})})
        for s in SECTIONS
    ]


def test_a_long_main_part_gets_ten_minute_chunks_and_no_word_cap_by_default() -> None:
    text = prompts.detail_block(sections(), PARTS)
    assert text.startswith("DETAIL THE TEACHER ASKED FOR")
    assert (
        "- Part 2, Main activity (main, minutes 10\u201350): "
        "timed chunks: 10\u201320 min, 20\u201330 min, 30\u201340 min, 40\u201350 min"
    ) in text
    # No length set: the AI writes the detail the lesson needs, with no number to stop at.
    assert "words" not in text
    # A short starter or plenary with nothing asked of it has no line.
    assert "Part 1" not in text and "Part 3" not in text


def test_the_teachers_words_and_breakdown_win() -> None:
    five = prompts.detail_block(sections(words=300, breakdown="every-5"), PARTS)
    assert "about 300 words" in five
    assert "10\u201315 min, 15\u201320 min" in five and "45\u201350 min" in five
    minute = prompts.detail_block(sections(breakdown="minute"), PARTS)
    assert "one line per minute from 10 to 50 min" in minute
    none = prompts.detail_block(sections(breakdown="none"), PARTS)
    assert none == ""
    long = prompts.detail_block(sections(words=5000, breakdown="none"), PARTS)
    assert "about 5000 words" in long and "timed chunks" not in long


def test_a_short_main_part_has_no_default_but_keeps_what_was_asked() -> None:
    short = [("starter", "Starter", 5), ("main", "Main", 15), ("plenary", "Plenary", 5)]
    assert prompts.detail_block(sections(), short) == ""
    asked = prompts.detail_block(sections(words=150), short)
    assert "Part 2, Main (main, minutes 5\u201320): about 150 words" in asked


def test_a_reshaped_lesson_matches_requests_by_phase() -> None:
    parts = [
        ("starter", "Recap", 10),
        ("main", "Model", 20),
        ("main", "Practice", 20),
        ("plenary", "Exit", 10),
    ]
    text = prompts.detail_block(sections(words=250, breakdown="every-5"), parts)
    assert (
        "Part 2, Model (main, minutes 10\u201330): about 250 words; timed chunks: 10\u201315 min"
        in text
    )
    # The second main part had no request of its own: it gets the default chunks.
    assert "Part 3, Practice (main, minutes 30\u201350): timed chunks: 30\u201340 min" in text


def test_the_shape_and_lesson_prompts_carry_the_detail_and_the_rules() -> None:
    shape = ShapeInput.model_validate(
        {
            "context": CONTEXT,
            "goal": "Find equivalent fractions",
            "sections": [s.model_dump(by_alias=True) for s in sections(words=300)],
        }
    )
    assert "about 300 words" in prompts.shape_prompt(shape)
    assert "TEACHER'S INSTRUCTIONS are requirements" in prompts.SHAPE_SYSTEM
    assert "never shorten it" in prompts.QA_SYSTEM
    assert "that stage's `chunks`" in prompts.LESSON_SYSTEM
    assert "one line per chunk" in prompts.SHAPE_SYSTEM
    assert "timed breakdown in full" in prompts.FILL_SYSTEM


def test_shaping_and_writing_keep_a_long_main_part_whole() -> None:
    long_text = "\n".join(f"{n}\u2013{n + 5} min: " + "word " * 80 for n in range(10, 50, 5))
    assert len(long_text) > 3000
    provider = FakeProvider().queue_json(
        {
            "sections": [
                {"phase": "starter", "title": "Starter", "minutes": 10, "activity": "Recap"},
                {"phase": "main", "title": "Main", "minutes": 40, "activity": long_text},
                {"phase": "plenary", "title": "Plenary", "minutes": 10, "activity": "Exit"},
            ]
        }
    )
    payload = ShapeInput.model_validate(
        {"context": CONTEXT, "goal": "Find equivalent fractions", "sections": SECTIONS}
    )
    shape = asyncio.run(planner.shape_lesson(LlmService(provider), payload))
    assert shape.sections[1].activity == long_text.strip()

    plan = plan_json(minutes=(10, 40, 10))
    plan["sequence"][1]["teacherDoes"] = long_text
    plan["teacherScript"] = [{"phase": "main", "minutes": 40, "script": long_text}]
    tidied = planner.tidy_plan(
        planner.LessonPlan.model_validate(plan),
        LessonContext.model_validate(CONTEXT).duration_minutes,
    )
    assert tidied.sequence[1].teacher_does == long_text.strip()
    assert tidied.teacher_script[0].script == long_text.strip()


def test_writing_the_lesson_sends_the_teachers_detail() -> None:
    provider = FakeProvider().queue_json(plan_json(minutes=(10, 40, 10))).queue_json({"issues": []})
    shape = ShapedLesson.model_validate(
        {"sections": [{"phase": p, "title": t, "minutes": m, "activity": "x"} for p, t, m in PARTS]}
    )
    payload = GenerateLessonInput(
        context=LessonContext.model_validate(CONTEXT),
        goal="Find equivalent fractions",
        shape=shape,
        sections=sections(words=350, breakdown="every-5"),
    )
    asyncio.run(planner.generate_lesson(LlmService(provider), payload))
    sent = provider.calls[0].messages[-1].content
    assert "about 350 words; timed chunks: 10\u201315 min" in sent
    # The quality check sees the same request, so it never trims the detail away.
    assert "about 350 words" in provider.calls[1].messages[-1].content
