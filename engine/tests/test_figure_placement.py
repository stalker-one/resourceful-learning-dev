"""Where a figure sits beside its question, and that it never floats (#243)."""

from __future__ import annotations

from typing import Any, get_args

from app.core.render.figures import _DRAWERS, place_for, render_figure
from app.core.schemas.figure import FigureKind

CHART: dict[str, Any] = {"kind": "bars", "values": [3, 5], "labels": ["a", "b"]}
COUNTERS: dict[str, Any] = {"kind": "counters", "count": 4}

SHORT = {"stem": "4 + 5 ="}
WORDY = {
    "stem": (
        "Sam has 6 red balls and 4 blue ones. He gives three of them to his friend on the way "
        "home. How many balls does Sam have left?"
    )
}
CHOICES = {"stem": "Which is bigger?", "options": ["12", "21"]}


def test_a_chart_is_read_so_it_takes_the_width() -> None:
    # A bar chart is the question, not an illustration of it — true at every key stage.
    assert place_for(CHART, SHORT) == "across"
    assert place_for(CHART, WORDY) == "across"
    assert place_for(CHART, SHORT, columns=3) == "across"


def test_a_small_picture_sits_beside_a_short_question() -> None:
    assert place_for(COUNTERS, SHORT) == "beside"


def test_a_word_problem_reads_under_its_picture() -> None:
    assert place_for(COUNTERS, WORDY) == "above"


def test_options_leave_no_room_alongside() -> None:
    assert place_for(COUNTERS, CHOICES) == "above"


def test_a_narrow_column_stacks_whatever_the_question() -> None:
    # #242 lets a block ask for two or three columns; a picture cannot sit beside text in a third
    # of a page, so the rule gives way to the column rather than overflowing it.
    assert place_for(COUNTERS, SHORT, columns=2) == "above"
    assert place_for(COUNTERS, SHORT, columns=3) == "above"
    assert place_for(COUNTERS, SHORT, columns=1) == "beside"


def test_no_figure_is_not_an_error() -> None:
    assert place_for(None, SHORT) == "beside"
    assert place_for({}, SHORT) == "beside"


def test_the_placement_reaches_the_markup() -> None:
    drawn = str(render_figure(COUNTERS, "above"))
    assert 'data-place="above"' in drawn
    # Without one it is simply absent rather than guessed at.
    assert "data-place" not in str(render_figure(COUNTERS))


def test_every_kind_the_schema_names_can_be_drawn() -> None:
    # A kind the model may return but nothing can draw prints as an empty gap on a real sheet.
    for kind in get_args(FigureKind):
        assert kind in _DRAWERS, f"no drawer for {kind}"
