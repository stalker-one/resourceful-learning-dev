"""The worksheet's blocks (#222): what the palette holds, what a set of questions is classified
as, and which blocks ask for the whole row."""

from __future__ import annotations

from typing import Any

import pytest

from app.core.render.blocks import (
    BLOCK_ORDER,
    BLOCKS,
    arrange,
    catalogue,
    classify,
    shows,
    span_for,
)


def q(**fields: Any) -> dict[str, Any]:
    """A question with only the fields a classifier looks at."""
    return {"stem": "4 + 5 = ?", "answer": "9", **fields}


def test_the_palette_is_the_fifteen_blocks_the_design_names() -> None:
    assert set(BLOCKS) == set(BLOCK_ORDER)
    # The design's twelve, and the table, true-or-false and tick-two question blocks after them.
    assert len(BLOCKS) == 15
    labels = [block["label"] for block in catalogue()]
    assert labels == [
        "Title / Header",
        "Worked Example",
        "Tip / Hint Box",
        "Short Questions",
        "Picture Question",
        "Fill in the Blanks",
        "Multiple Choice",
        "Matching",
        "Complete the Table",
        "True or False",
        "Tick Two",
        "Word Problem",
        "Challenge Box",
        "Well Done Panel",
        "Feedback",
    ]


def test_every_block_is_filed_under_a_palette_tab() -> None:
    """The designer filters by All / Questions / Support / Fun, so each block needs a group."""
    groups = {block["group"] for block in catalogue()}
    assert groups == {"questions", "support", "fun"}
    assert BLOCKS["short-questions"].group == "questions"
    assert BLOCKS["worked-example"].group == "support"
    assert BLOCKS["well-done"].group == "fun"


@pytest.mark.parametrize(
    ("questions", "expected"),
    [
        ([q()], "short-questions"),
        ([q(options=["4", "5", "6"], correct_index=1)], "multiple-choice"),
        ([q(figure={"type": "counters", "count": 5})], "picture-question"),
        ([q(stem="6 + ___ = 10")], "fill-in-the-blanks"),
        ([q(stem="Sam has 6 balls. " + "He gets 4 more. " * 8)], "word-problem"),
        ([], "short-questions"),
    ],
)
def test_a_block_is_named_after_the_shape_of_its_questions(
    questions: list[dict[str, Any]], expected: str
) -> None:
    assert classify(questions) == expected


def test_options_win_over_everything_else() -> None:
    """A multiple choice question with a picture is still multiple choice: the options are what
    the learner does, the picture is decoration."""
    assert classify([q(options=["a", "b"], figure={"type": "counters"})]) == "multiple-choice"


def test_half_a_row_is_the_default_and_wide_content_takes_the_whole_one() -> None:
    assert span_for("short-questions", [q()]) == "half"
    assert span_for("picture-question", [q(figure={"type": "counters"})]) == "half"
    assert span_for("picture-question", [q(figure={"type": "bar-chart"})]) == "full"
    assert span_for("matching", [q()]) == "full"
    assert (
        span_for("word-problem", [q(stem="Sam has 6 balls. " + "He gets 4 more. " * 8)]) == "full"
    )


def test_a_worked_example_grows_up_with_the_learner() -> None:
    """At primary the example is short and sits beside the first questions, as the KS1 sheet in
    the design shows; past that the method runs long enough to need the measure."""
    assert span_for("worked-example", is_primary=True) == "half"
    assert span_for("worked-example", is_primary=False) == "full"


def test_a_question_reads_the_same_as_a_model_or_as_plain_json() -> None:
    """Documents come back from the database as JSON and from the pipeline as models."""

    class Model:
        stem = "6 + ___ = 10"
        options = None
        figure = None

    assert classify([Model()]) == "fill-in-the-blanks"
    assert classify([{"stem": "6 + ___ = 10"}]) == "fill-in-the-blanks"


# --- a school's arrangement (#224) ---------------------------------------------------------------


def section(id_: str, title: str, **fields: Any) -> dict[str, Any]:
    return {"id": id_, "title": title, "questions": [q(**fields)]}


SHEET = [
    section("A", "Quick start"),
    section("B", "Picture problems", figure={"type": "counters", "count": 3}),
    section("C", "Choose one", options=["a", "b", "c", "d"], correct_index=0),
]


def test_without_a_template_the_sheet_keeps_the_order_it_was_planned_in() -> None:
    arranged = arrange(SHEET)
    assert [entry["kind"] for entry in arranged] == [
        "short-questions",
        "picture-question",
        "multiple-choice",
    ]
    assert [entry["title"] for entry in arranged] == [
        "Quick start",
        "Picture problems",
        "Choose one",
    ]


def test_a_template_moves_the_blocks_it_names() -> None:
    arranged = arrange(SHEET, [{"kind": "multiple-choice"}, {"kind": "short-questions"}])
    assert [entry["kind"] for entry in arranged][:2] == ["multiple-choice", "short-questions"]


def test_a_block_the_template_never_placed_is_not_on_the_sheet() -> None:
    """#263 turned this around. It used to keep an unnamed block, on the grounds that rearranging
    three was not a request to delete the fourth — but then a teacher who placed one block got
    the whole key-stage sheet, and the editor looked broken. The arrangement is the sheet now,
    and nothing is lost by it: the plan is built from the same list, so the sections that arrive
    are the ones that were placed."""
    arranged = arrange(SHEET, [{"kind": "multiple-choice"}])
    assert [entry["kind"] for entry in arranged] == ["multiple-choice"]


def test_switching_a_placed_block_off_leaves_the_others() -> None:
    arranged = arrange(
        SHEET, [{"kind": "picture-question", "show": False}, {"kind": "short-questions"}]
    )
    assert [entry["kind"] for entry in arranged] == ["short-questions"]


def test_a_block_placed_twice_takes_two_sections() -> None:
    """The same kind may be placed more than once, each its own panel (#263)."""
    sheet = [section("A", "Warm up"), section("B", "Now try these"), section("C", "Think")]
    arranged = arrange(
        sheet,
        [
            {"id": "one", "kind": "short-questions", "title": "Warm up"},
            {"id": "two", "kind": "short-questions", "title": "Now try these"},
        ],
    )
    assert [entry["id"] for entry in arranged] == ["one", "two"]
    assert [entry["title"] for entry in arranged] == ["Warm up", "Now try these"]
    # Two panels, two different sets of questions — not the same section printed twice.
    assert arranged[0]["section"] is not arranged[1]["section"]


def test_a_section_goes_to_the_block_it_was_generated_for() -> None:
    """A section records its block (#263), so a sheet re-rendered later still lines up."""
    sheet = [
        {**section("A", "First"), "blockId": "two"},
        {**section("B", "Second"), "blockId": "one"},
    ]
    arranged = arrange(
        sheet,
        [
            {"id": "one", "kind": "short-questions"},
            {"id": "two", "kind": "short-questions"},
        ],
    )
    assert [entry["section"]["title"] for entry in arranged] == ["Second", "First"]


def test_a_school_can_overrule_the_width_and_the_heading() -> None:
    arranged = arrange(
        SHEET,
        [
            {"kind": "short-questions", "span": "full", "title": "Warm up"},
            {"kind": "picture-question"},
        ],
    )
    first = arranged[0]
    assert first["kind"] == "short-questions"
    assert first["span"] == "full"
    assert first["title"] == "Warm up"
    # The others keep the width their content earned.
    assert arranged[1]["span"] in {"full", "half"}


def test_furniture_prints_because_it_was_placed() -> None:
    """With no arrangement the key stage decides; with one, the sheet is what was laid out."""
    assert shows(None, "well-done") is True
    assert shows([], "well-done") is True
    assert shows([{"kind": "well-done"}], "well-done") is True
    assert shows([{"kind": "challenge"}], "well-done") is False
    assert shows([{"kind": "well-done", "show": False}], "well-done") is False


def test_a_block_carries_its_own_settings() -> None:
    """The frame is the school's; the questions are not (#242)."""
    arranged = arrange(
        SHEET,
        [
            {
                "kind": "short-questions",
                "columns": 3,
                "colour": "success",
                "images": False,
                "source": "static",
                "content": "Read each question twice.",
            }
        ],
    )
    first = arranged[0]
    assert first["kind"] == "short-questions"
    assert first["columns"] == 3
    assert first["colour"] == "success"
    assert first["images"] is False
    assert first["source"] == "static"
    assert first["content"] == "Read each question twice."


def test_a_placed_block_the_template_says_nothing_about_keeps_every_default() -> None:
    # Placing a block is not configuring it; silence still means the default.
    (_, plain) = arrange(
        SHEET, [{"kind": "short-questions", "columns": 2}, {"kind": "picture-question"}]
    )
    assert plain["columns"] is None
    assert plain["colour"] is None
    assert plain["images"] is True
    assert plain["source"] == "dynamic"


def test_pictures_are_on_unless_a_school_turns_them_off() -> None:
    # `images` absent has to mean yes, or every existing template would lose its figures.
    arranged = arrange(SHEET, [{"kind": "picture-question"}])
    (only,) = [e for e in arranged if e["kind"] == "picture-question"]
    assert only["images"] is True
