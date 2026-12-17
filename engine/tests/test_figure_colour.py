"""Colour on a drawn figure, and the places it must not go (#402).

A page of black outlines is duller than it needs to be, and for Years 1 to 6 colour is most of
what makes a drawing inviting. But a fill is not decoration everywhere: on a fraction it *is*
the answer, so the tint stops at the shapes whose meaning does not turn on what is shaded.
"""

from __future__ import annotations

import pytest

from app.core.render.figures import render_figure
from app.tools.worksheet_builder.prompts import FIGURES

TINT = 'fill-opacity="0.16"'


@pytest.mark.parametrize(
    "figure",
    [
        {"kind": "rectangle", "width": 7, "height": 3},
        {"kind": "triangle", "base": 6, "height": 4},
        {"kind": "symmetry", "name": "hexagon"},
    ],
)
def test_a_plain_shape_is_drawn_with_a_wash_of_the_sheets_accent(figure: dict) -> None:
    assert TINT in str(render_figure(figure))


@pytest.mark.parametrize(
    "figure",
    [
        {"kind": "fraction_circle", "parts": 8, "shaded": 1},
        {"kind": "fraction_bar", "parts": 4, "shaded": 3},
        {"kind": "shape", "name": "circle", "parts": 4, "shaded": 1},
        {"kind": "number_line", "min": 0, "max": 10},
        {"kind": "angle", "degrees": 47},
    ],
)
def test_nothing_whose_answer_is_what_is_shaded_gets_a_tint(figure: dict) -> None:
    """A wash across a fraction circle reads as shading, and the shading is the question."""
    assert TINT not in str(render_figure(figure))


def test_the_model_is_given_a_palette_and_told_not_to_answer_with_it() -> None:
    """Four shapes in four colours asks a six year old to pick the odd colour out."""
    assert "#2f6bb3" in FIGURES
    assert "COLOUR MUST BE TRUE" in FIGURES
    assert "COLOUR MUST NOT ANSWER THE QUESTION" in FIGURES


def test_every_sheet_is_asked_for_visuals_without_licensing_clutter() -> None:
    """A worksheet of nothing but sentences is the one a child puts down — but the rule that
    a figure must earn its place has to survive being asked for more of them."""
    assert "HOW MANY" in FIGURES
    assert "None of this overrides the rule above" in FIGURES
    assert "WHEN NOT TO DRAW" in FIGURES
