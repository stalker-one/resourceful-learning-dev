"""The sanitiser is the only thing between a model's markup and a printed PDF (#398)."""

from __future__ import annotations

import pytest

from app.core.render.svg import MAX_CHARS, sanitise

STRUCTURAL_FORMULA = (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 80">'
    '<line x1="40" y1="40" x2="90" y2="40" stroke="currentColor" stroke-width="2"/>'
    '<text x="30" y="45" font-size="14">C</text>'
    '<text x="95" y="45" font-size="14">C</text>'
    "</svg>"
)


def test_a_real_drawing_survives_with_its_labels() -> None:
    clean = sanitise(STRUCTURAL_FORMULA)
    assert clean is not None
    assert clean.elements == 3
    assert clean.labels == ("C", "C")
    assert "<line" in clean.markup and "<text" in clean.markup
    # The sheet sizes the figure, not the model: the coordinate system stays, the pixels go.
    assert 'viewBox="0 0 200 80"' in clean.markup
    root = clean.markup[: clean.markup.index(">") + 1]
    assert " width=" not in root and " height=" not in root, root
    assert 'class="fig-svg"' in clean.markup


@pytest.mark.parametrize(
    ("label", "svg", "forbidden"),
    [
        (
            "script",
            '<svg viewBox="0 0 10 10"><script>alert(1)</script><rect width="5" height="5"/></svg>',
            "script",
        ),
        (
            "foreignObject",
            '<svg viewBox="0 0 10 10"><foreignObject><b>x</b></foreignObject>'
            '<rect width="5" height="5"/></svg>',
            "foreignObject",
        ),
        (
            "external image",
            '<svg viewBox="0 0 10 10"><image href="http://example.invalid/x.png"/>'
            '<rect width="5" height="5"/></svg>',
            "image",
        ),
        (
            "use with xlink",
            '<svg xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 10 10">'
            '<use xlink:href="#x"/><rect width="5" height="5"/></svg>',
            "use",
        ),
        (
            "event handlers",
            '<svg viewBox="0 0 10 10" onload="x()">'
            '<rect width="5" height="5" onclick="y()"/></svg>',
            "onload",
        ),
        (
            "a stylesheet",
            '<svg viewBox="0 0 10 10"><style>*{display:none}</style>'
            '<rect width="5" height="5"/></svg>',
            "<style",
        ),
        (
            "an off-document reference",
            '<svg viewBox="0 0 10 10"><rect width="5" height="5" '
            'fill="url(http://example.invalid/x)"/></svg>',
            "example.invalid",
        ),
    ],
)
def test_dangerous_markup_never_reaches_the_page(label: str, svg: str, forbidden: str) -> None:
    """Each of these keeps the harmless shape and loses the dangerous part entirely."""
    clean = sanitise(svg)
    assert clean is not None, f"{label}: the safe remainder should still print"
    assert forbidden not in clean.markup, f"{label}: {forbidden!r} survived sanitising"
    assert "alert" not in clean.markup and "javascript:" not in clean.markup


@pytest.mark.parametrize(
    ("label", "svg"),
    [
        ("a doctype", '<!DOCTYPE svg><svg viewBox="0 0 10 10"><rect width="5" height="5"/></svg>'),
        (
            "an entity declaration",
            '<!DOCTYPE s [<!ENTITY a "aa">]><svg viewBox="0 0 1 1">'
            '<rect width="1" height="1"/></svg>',
        ),
        ("a drawing with nothing in it", '<svg viewBox="0 0 10 10"></svg>'),
        ("markup that is not an svg", "<html><body>no</body></html>"),
        ("something that will not parse", "<svg><rect"),
        ("nothing at all", ""),
    ],
)
def test_what_cannot_be_made_safe_is_dropped(label: str, svg: str) -> None:
    assert sanitise(svg) is None, f"{label} should not produce a figure"


def test_an_oversized_drawing_is_refused_before_parsing() -> None:
    assert sanitise("<svg viewBox='0 0 1 1'>" + "<rect/>" * MAX_CHARS + "</svg>") is None


def test_a_drawing_with_no_viewbox_keeps_its_coordinate_system() -> None:
    clean = sanitise('<svg width="120" height="60"><rect width="10" height="10"/></svg>')
    assert clean is not None
    assert 'viewBox="0 0 120 60"' in clean.markup


def test_an_internal_marker_reference_is_allowed() -> None:
    """An arrowhead points inside its own drawing, which is the one url() worth keeping."""
    clean = sanitise(
        '<svg viewBox="0 0 50 20"><defs><marker id="a" refX="5" refY="5">'
        '<path d="M0,0 L10,5 L0,10"/></marker></defs>'
        '<line x1="0" y1="10" x2="40" y2="10" marker-end="url(#a)" stroke="currentColor"/></svg>'
    )
    assert clean is not None
    assert "url(#a)" in clean.markup
