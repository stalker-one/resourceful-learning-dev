"""Reading a drawn clock back off its own hands (#1128).

A Year 2 time sheet shipped with *"Which clock shows half past 7?"* over four option clocks that
all read 3:30, and a key naming one of them. The drawing and the answer were two independent
claims and nothing compared them.

These cover the reading itself. The worksheet validator's use of it is tested next to the other
figure checks.
"""

from __future__ import annotations

import math

import pytest

from app.core.validators.figure_reading import (
    clock_from_svg,
    clock_from_text,
    clocks_agree,
)


def face(hour: float, minute: float, *, radius: float = 50.0, size: float = 120.0) -> str:
    """A clock drawn the way the house renderer draws one."""
    cx = cy = size / 2
    minute_angle = math.radians(-90 + minute * 6)
    hour_angle = math.radians(-90 + (hour + minute / 60) * 30)
    return (
        f'<svg viewBox="0 0 {size:.0f} {size:.0f}">'
        f'<circle cx="{cx}" cy="{cy}" r="{radius}" fill="none"/>'
        f'<line x1="{cx}" y1="{cy}" x2="{cx + radius * 0.75 * math.cos(minute_angle):.1f}" '
        f'y2="{cy + radius * 0.75 * math.sin(minute_angle):.1f}"/>'
        f'<line x1="{cx}" y1="{cy}" x2="{cx + radius * 0.5 * math.cos(hour_angle):.1f}" '
        f'y2="{cy + radius * 0.5 * math.sin(hour_angle):.1f}"/>'
        "</svg>"
    )


@pytest.mark.parametrize(
    ("hour", "minute"),
    [(3, 0), (7, 30), (12, 0), (9, 15), (4, 45), (10, 0), (6, 30), (1, 5), (11, 55)],
)
def test_a_drawn_face_reads_back_as_the_time_it_was_drawn_at(hour: int, minute: int) -> None:
    """The hour hand is the awkward one: at half past seven it sits between the 7 and the 8."""
    read = clock_from_svg(face(hour, minute))

    assert read is not None
    assert (read.hour, read.minute) == (hour % 12 or 12, minute)


def test_a_drawing_that_is_not_a_clock_reads_as_nothing() -> None:
    """`None` is not a complaint. Most figures are not clocks and must not be reported wrong."""
    assert clock_from_svg('<svg viewBox="0 0 100 100"><rect width="40" height="20"/></svg>') is None
    face_only = '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="40"/></svg>'
    assert clock_from_svg(face_only) is None
    assert clock_from_svg("not markup at all") is None
    assert clock_from_svg(None) is None


@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("3 o'clock", (3, 0)),
        ("half past 7", (7, 30)),
        ("Half past 4", (4, 30)),
        ("quarter past 9", (9, 15)),
        ("quarter to 4", (3, 45)),
        ("7:30", (7, 30)),
        ("20 minutes past 6", (6, 20)),
        ("10 minutes to 5", (4, 50)),
    ],
)
def test_the_answer_text_says_a_time(text: str, expected: tuple[int, int]) -> None:
    read = clock_from_text(text)

    assert read is not None
    assert (read.hour, read.minute) == expected


@pytest.mark.parametrize("text", ["21 days", "1 hour", "Clock A", "120 minutes", ""])
def test_an_answer_about_something_else_states_no_time(text: str) -> None:
    """The negatives matter more than the positives.

    "How many days in 3 weeks?" answers "21 days". If that parsed as a time, every non-clock
    question on a time worksheet would be checked against a clock it does not have.
    """
    assert clock_from_text(text) is None


def test_a_few_minutes_of_slack_but_the_hour_is_exact() -> None:
    """The model places hands by hand; a degree either side of the six is still half past.

    The hour is not forgiven, because the hour is what the child is being asked.
    """
    from app.core.validators.figure_reading import ClockFace

    assert clocks_agree(ClockFace(7, 31), ClockFace(7, 30))
    assert clocks_agree(ClockFace(7, 28), ClockFace(7, 30))
    assert not clocks_agree(ClockFace(7, 45), ClockFace(7, 30))
    assert not clocks_agree(ClockFace(3, 30), ClockFace(7, 30))


def test_the_sheet_that_started_this() -> None:
    """Question 1b as it shipped: four option clocks, all 3:30, asked for half past 7."""
    wanted = clock_from_text("Which clock shows half past 7?")
    drawn = [clock_from_svg(face(3, 30)) for _ in range(4)]

    assert wanted is not None
    assert all(d is not None and str(d) == "3:30" for d in drawn)
    assert not [d for d in drawn if d and clocks_agree(d, wanted)]
