"""``lesson-studio`` evaluations (#1241): opted-in reflections reach every planner prompt."""

from __future__ import annotations

from app.tools.lesson_studio import prompts
from app.tools.lesson_studio.schemas import LessonContext
from app.tools.lesson_studio.tests.test_planner import CONTEXT


def test_reflections_are_stated_newest_first_when_there_are_some() -> None:
    context = LessonContext.model_validate(
        {
            **CONTEXT,
            "reflections": [
                {
                    "lesson": "Simplifying fractions",
                    "date": "2026-12-07",
                    "outcome": "revisit",
                    "nextTime": ["More worked examples", "Check prior knowledge"],
                    "notes": "Common factors\n were  shaky.",
                },
                {"lesson": "Equivalent fractions", "outcome": "achieved"},
            ],
        }
    )
    block = prompts.context_block(context)
    assert "REFLECTIONS ON RECENT LESSONS WITH THIS CLASS" in block
    assert (
        "- Simplifying fractions (2026-12-07), goal needs revisiting, next time: More worked "
        "examples; Check prior knowledge, notes: Common factors were shaky."
    ) in block
    assert "- Equivalent fractions, goal achieved" in block
    assert block.index("Simplifying") < block.index("- Equivalent")
    # The goals, shape and generate prompts all start from the same block.
    assert "goal needs revisiting" in prompts.goals_prompt(context, "")


def test_no_reflections_leaves_the_prompt_as_it_was() -> None:
    block = prompts.context_block(LessonContext.model_validate(CONTEXT))
    assert "REFLECTIONS" not in block
    assert block.endswith("TEACHER STANDARDS:\n(none supplied)")
