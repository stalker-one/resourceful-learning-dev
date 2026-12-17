"""Option drawings have to survive both renderers (#402).

The options printed in the PDF and vanished on screen, which read as the browser dropping
them. It was neither: the markup was identical and correct in both. The sanitiser emits each
drawing as a bare ``<svg viewBox>`` with no width or height attribute, and a root ``<svg>``
with no width defaults to ``width: 100%``. In the options grid its parent is a shrink-to-fit
box in a centred flex column, so that 100% resolves against a parent whose own width depends
on the svg. WeasyPrint breaks the circle with the viewBox; a browser settles it at zero.

So the rule needs a *definite* width. This guards that, because the failure is invisible to
every test that only looks at markup — the markup was never the problem.
"""

from __future__ import annotations

import re
from pathlib import Path

from app.tools.worksheet_builder import render

CSS = Path(__file__).resolve().parents[1] / "app" / "core" / "render" / "templates" / "print.css"


def option_figure_rule() -> str:
    rule = r"\.options\.options-drawn \.option-fig svg \{(.*?)\}"
    body = re.search(rule, CSS.read_text(encoding="utf-8"), re.S)
    assert body is not None, "the drawn-option svg rule is gone"
    return body.group(1)


def test_an_option_drawing_is_given_a_definite_width() -> None:
    """`auto` resolves to zero in a browser here; only a definite length works in both."""
    rule = option_figure_rule()
    assert re.search(r"(?<!max-)width:\s*\d", rule), rule
    assert not re.search(r"(?<!max-)width:\s*auto", rule), rule


def test_the_drawing_keeps_its_shape_rather_than_being_squashed() -> None:
    """A square option must not print as a rectangle because the height was pinned too."""
    assert re.search(r"(?<!max-)height:\s*auto", option_figure_rule())


def test_an_option_drawing_still_has_a_ceiling_so_it_cannot_fill_the_page() -> None:
    rule = option_figure_rule()
    assert "max-width" in rule
    assert "max-height" in rule


# --- the drawing is the option, so the word is not printed ------------------------------------

SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40">{}</svg>'
SQUARE = SVG.format('<rect x="6" y="6" width="28" height="28" fill="none" stroke="#0b1220"/>')
CIRCLE = SVG.format('<circle cx="20" cy="20" r="15" fill="none" stroke="#0b1220"/>')
WORDS = ["Square", "Circle", "Triangle", "Rectangle"]


def sheet(option_figures: list[str] | None) -> str:
    question: dict = {
        "id": "q1",
        "type": "mcq",
        "stem": "Which shape is a square?",
        "marks": 1,
        "options": WORDS,
        "answer": "Square",
        "correctIndex": 0,
    }
    if option_figures is not None:
        question["optionFigures"] = option_figures
    document = {
        "id": "t",
        "title": "Shapes",
        "meta": {"keyStage": "KS2", "yearGroup": "Year 3"},
        "sections": [
            {"title": "Multiple Choice", "block": "multiple-choice", "questions": [question]}
        ],
    }
    html, _ = render.render_html_and_count(
        document, answers=False, theme="colourful", hints=False, template=None, base_url=""
    )
    return html


def options_markup(html: str) -> str:
    found = re.search(r'<ul class="options[^"]*">(.*?)</ul>', html, re.S)
    assert found is not None
    return found.group(1)


def is_drawn(html: str) -> bool:
    """Read the list's own class, not the whole page: the stylesheet names the class too."""
    found = re.search(r'<ul class="(options[^"]*)"', html)
    assert found is not None
    return "options-drawn" in found.group(1)


def visible_text(markup: str) -> str:
    return re.sub(r"<[^>]+>", "", markup).strip()


def test_a_drawn_option_is_not_also_named() -> None:
    """ "Square" printed under a drawn square answers the question before the child looks."""
    html = sheet([SQUARE, CIRCLE, SQUARE, CIRCLE])
    assert is_drawn(html)
    markup = options_markup(html)
    assert visible_text(markup) == ""
    assert markup.count("<svg") == 4


def test_the_word_survives_as_the_accessible_name() -> None:
    """Nothing is printed, but a pupil on a screen reader still has something to hear."""
    markup = options_markup(sheet([SQUARE, CIRCLE, SQUARE, CIRCLE]))
    for word in WORDS:
        assert f'aria-label="{word}"' in markup


def test_one_refused_drawing_falls_back_to_plain_words_rather_than_a_gappy_row() -> None:
    """A row of two shapes and two blanks is worse than four words. The sanitiser refuses the
    third and fourth here — an empty string and a drawing carrying an event handler."""
    html = sheet([SQUARE, CIRCLE, "", '<svg onload="steal()"/>'])
    assert not is_drawn(html)
    assert visible_text(options_markup(html)).split() == WORDS


def test_a_question_with_no_drawings_is_untouched() -> None:
    html = sheet(None)
    assert not is_drawn(html)
    assert visible_text(options_markup(html)).split() == WORDS
