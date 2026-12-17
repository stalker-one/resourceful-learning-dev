"""#1302: lessons that use the class profile, written in timed chunks."""

from __future__ import annotations

from typing import Any

import pytest
from pydantic import ValidationError

from app.tools.lesson_studio import document, planner, prompts
from app.tools.lesson_studio.schemas import (
    LessonChunk,
    LessonContext,
    LessonPlan,
    PlanSection,
)
from app.tools.lesson_studio.tests.test_my_lessons import meta, text_of
from app.tools.lesson_studio.tests.test_planner import CONTEXT, lesson_input, plan_json

PUPILS: list[dict[str, Any]] = [
    {"code": "P1", "groups": ["EAL"], "note": "New to English,  strong at number"},
    {"code": "P2", "groups": [], "note": ""},
]


def chunk(start: int, end: int, **fields: Any) -> dict[str, Any]:
    return {
        "start": start,
        "end": end,
        "title": f"Chunk {start}",
        "teacherDoes": "Models 2/4 on the fraction wall",
        "pupilsDo": "Find two more",
        **fields,
    }


def chunked_plan() -> dict[str, Any]:
    plan = plan_json(minutes=(10, 40, 10))
    plan["sequence"][1]["chunks"] = [
        chunk(
            10,
            20,
            modelling="Shade 1/2, then 2/4 on the same bar",
            questions=[
                {"question": "Is 2/4 bigger than 1/2?", "expectedAnswer": "No, they are equal"},
                {"question": " ", "expectedAnswer": "dropped"},
            ],
            checkForUnderstanding="Mini whiteboards: show 3/6",
            support=[
                {"who": "EAL", "how": "Sentence starter: '... is equal to ...'"},
                {"who": "P1", "how": "Works with a number-confident partner"},
                {"who": "", "how": "dropped"},
            ],
            extension="Find a fraction equal to 1/2 with denominator 100",
            taGuidance="Sits with the EAL group for the first task",
            contingency="If pupils struggle, return to the wall; if they finish, extension",
        ),
        chunk(20, 50),
        {"start": 30, "end": 40, "teacherDoes": " ", "pupilsDo": ""},
    ]
    plan["recommendations"] = ["Print fraction walls (not confirmed as available)"]
    return plan


def test_the_class_pupils_reach_every_prompt_by_code() -> None:
    context = LessonContext.model_validate({**CONTEXT, "pupils": PUPILS})
    block = prompts.context_block(context)
    assert "PUPILS (codes only, as recorded by the teacher):" in block
    assert "- P1 (groups: EAL): New to English, strong at number" in block
    assert "- P2\n" in block or block.endswith("- P2")
    empty = prompts.context_block(LessonContext.model_validate(CONTEXT))
    assert "PUPILS (codes only, as recorded by the teacher):\n- none" in empty


def test_the_lesson_prompts_ask_for_chunks_and_never_invent() -> None:
    assert prompts.LESSON_SYSTEM.startswith(prompts.PERSONA)
    assert "head of department" not in prompts.LESSON_SYSTEM
    for system in (prompts.LESSON_SYSTEM, prompts.QA_SYSTEM):
        assert "Never invent pupil characteristics, previous learning" in system
        assert "distinguish recommendations from confirmed information" in system
    for part in ("`modelling`", "`expectedAnswer`", "`support`", "`taGuidance`", "`contingency`"):
        assert part in prompts.LESSON_SYSTEM
    assert "`recommendations`" in prompts.LESSON_SYSTEM
    # The class's pupils reach the lesson and its quality check.
    payload = lesson_input()
    payload.context.pupils = LessonContext.model_validate({**CONTEXT, "pupils": PUPILS}).pupils
    assert "- P1 (groups: EAL)" in prompts.lesson_prompt(payload)
    assert "- P1 (groups: EAL)" in prompts.qa_prompt(
        payload, LessonPlan.model_validate(plan_json())
    )


def test_chunks_are_tidied_inside_their_stage() -> None:
    plan = planner.tidy_plan(LessonPlan.model_validate(chunked_plan()), 60)
    main = plan.sequence[1]
    # The empty chunk goes, the rest stay in order with their parts.
    assert [(c.start, c.end) for c in main.chunks] == [(10, 20), (20, 50)]
    first = main.chunks[0]
    assert [q.expected_answer for q in first.questions] == ["No, they are equal"]
    assert [s.who for s in first.support] == ["EAL", "P1"]
    assert first.ta_guidance.startswith("Sits with the EAL group")
    assert plan.recommendations == ["Print fraction walls (not confirmed as available)"]
    # Older lessons have no chunks and still tidy.
    assert planner.tidy_plan(LessonPlan.model_validate(plan_json()), 60).sequence[0].chunks == []


def test_chunks_counted_from_the_stage_move_with_it() -> None:
    chunks = [LessonChunk.model_validate(chunk(0, 20)), LessonChunk.model_validate(chunk(20, 40))]
    moved = planner.tidy_chunks(chunks, 10, 50)
    assert [(c.start, c.end) for c in moved] == [(10, 30), (30, 50)]
    # A chunk past the stage's end is cut at the end.
    long = planner.tidy_chunks([LessonChunk.model_validate(chunk(10, 70))], 10, 50)
    assert [(c.start, c.end) for c in long] == [(10, 50)]


def test_the_word_file_shows_every_chunk_in_every_layout() -> None:
    plan = planner.tidy_plan(LessonPlan.model_validate(chunked_plan()), 60)
    for layout in document.LAYOUTS:
        data = document.build_lesson_docx(
            document.ExportInput(meta=meta(), plan=plan, layout=layout)
        )
        text = text_of(data)
        assert "10\u201320 min" in text and "Chunk 10" in text, layout
        assert "20\u201350 min" in text, layout
        assert "Modelling: Shade 1/2, then 2/4 on the same bar" in text, layout
        assert "Is 2/4 bigger than 1/2? Expected answer: No, they are equal" in text, layout
        assert "EAL: Sentence starter" in text and "P1: Works with" in text, layout
        assert "TA: Sits with the EAL group" in text, layout
        assert "If pupils struggle or finish early: If pupils struggle" in text, layout
        assert "Recommendations to check" in text, layout

    # A lesson from before #1302 has no detail section and no empty headings.
    old = planner.tidy_plan(LessonPlan.model_validate(plan_json()), 60)
    text = text_of(document.build_lesson_docx(document.ExportInput(meta=meta(), plan=old)))
    assert "The lesson in detail" not in text and "Recommendations to check" not in text


def test_the_teacher_can_ask_for_up_to_5000_words() -> None:
    assert PlanSection(phase="main", words=5000).words == 5000
    with pytest.raises(ValidationError):
        PlanSection(phase="main", words=5001)
