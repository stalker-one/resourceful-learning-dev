"""The model writing "null" must not reach the page (#402).

Structured output cannot leave a required string out. Asked for a `scaffold` on a question
that needs no sentence starter, Gemini writes the word it would have used in JSON, and a Year 4
money sheet printed a small grey "null" under every stem — in the PDF and on screen alike.
"""

from __future__ import annotations

import re

import pytest

from app.core.schemas.figure import QuestionFigure
from app.core.schemas.question import Question
from app.core.schemas.text import all_said, said, said_or_none
from app.tools.worksheet_builder import render


@pytest.mark.parametrize("word", ["null", "NULL", " none ", "N/A", "nil", "-", "undefined"])
def test_the_words_a_model_reaches_for_when_it_has_nothing_count_as_nothing(word: str) -> None:
    assert said(word) == ""
    assert said_or_none(word) is None


@pytest.mark.parametrize("text", ["Start with: 'The coin worth least is…'", "None of the above"])
def test_real_prose_is_left_alone(text: str) -> None:
    """ "None of the above" is a sentence, not a placeholder; only the bare word is dropped."""
    assert said(text) == text


def test_a_question_drops_the_placeholder_it_was_forced_to_invent() -> None:
    question = Question(
        id="q1",
        type="mcq",
        stem="Which coin has the smallest value?",
        answer="A one pence coin",
        scaffold="null",
        hint="null",
        solution=["null", "Compare the values."],
    )
    assert question.scaffold == ""
    assert question.hint is None
    assert question.solution == ["Compare the values."]


def test_a_figure_never_asks_the_image_libraries_for_null() -> None:
    """A `picture` of "null" is worse than a printed word: it sends the chain looking for one."""
    figure = QuestionFigure(picture="null", shows="N/A", alt="-", caption="none")
    assert figure.picture is None
    assert (figure.shows, figure.alt, figure.caption) == (None, None, None)


def test_a_sheet_stored_before_this_stops_printing_it_too() -> None:
    """The fix has to reach the documents already in the database, which are plain dicts and
    never pass through the model again."""
    document = {
        "id": "t",
        "title": "Money",
        "meta": {"keyStage": "KS2", "yearGroup": "Year 4"},
        "sections": [
            {
                "title": "Multiple Choice",
                "block": "multiple-choice",
                "questions": [
                    {
                        "id": "q1",
                        "type": "mcq",
                        "stem": "Which coin has the smallest value?",
                        "marks": 1,
                        "options": ["A two pence coin", "A one pence coin"],
                        "answer": "A one pence coin",
                        "correctIndex": 1,
                        "scaffold": "null",
                    }
                ],
            }
        ],
    }
    html, _ = render.render_html_and_count(
        document, answers=False, theme="colourful", hints=False, template=None, base_url=""
    )
    body = re.search(r'<li class="question.*?</li>', html, re.S)
    assert body is not None
    assert "null" not in re.sub(r"<[^>]+>", " ", body.group(0))
    assert 'class="scaffold"' not in body.group(0)


def test_a_real_scaffold_still_prints() -> None:
    assert all_said(["Step 1: line them up.", "null"]) == ["Step 1: line them up."]
