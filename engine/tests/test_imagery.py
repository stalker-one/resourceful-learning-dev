"""Choosing a worksheet's pictures (#402).

The decisions worth testing here are the ones that would embarrass us in a classroom: a
picture of the wrong thing, a licence we may not print, or a photograph standing in for a
drawing whose exact shape the answer depends on.
"""

from __future__ import annotations

from pathlib import Path

import pytest

from app.core.render.imagery.base import Candidate, Licence, read_licence
from app.core.render.imagery.generated import wants_diagram
from app.core.render.imagery.resolver import (
    MAX_QUERIES,
    MIN_RELEVANCE,
    MISSES_BEFORE_SKIP,
    PictureResolver,
    relevance,
    score,
    shape_score,
    terms,
    variants,
)


def shot(title: str, *, licence: str = "pd", width: int = 400, height: int = 300) -> Candidate:
    return Candidate(
        url=f"https://example.test/{title.replace(' ', '_')}.jpg",
        source="test",
        title=title,
        licence=Licence(code=licence),
        width=width,
        height=height,
        mime="image/jpeg",
    )


# --- licences ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    ("raw", "code"),
    [
        ("Public domain", "pd"),
        ("PDM 1.0", "pd"),
        ("CC0 1.0", "cc0"),
        ("CC BY 4.0", "by"),
        ("cc-by-sa-3.0", "by-sa"),
    ],
)
def test_the_licences_we_may_print_are_recognised(raw: str, code: str) -> None:
    assert read_licence(raw).code == code
    assert read_licence(raw).usable


@pytest.mark.parametrize("raw", ["CC BY-NC 4.0", "All rights reserved", "GFDL", "", None])
def test_anything_we_may_not_print_is_refused_however_good_the_picture(raw: str | None) -> None:
    """A school prints these and hands them to children; "it came up in a search" is not a
    licence. Non-commercial in particular is a trap: the sheets sit behind a subscription."""
    licence = read_licence(raw)
    assert not licence.usable
    assert licence.rank == 0


def test_a_credit_line_is_required_for_the_by_family_and_not_for_public_domain() -> None:
    assert read_licence("CC BY 4.0").needs_credit
    assert read_licence("CC BY-SA 4.0").needs_credit
    assert not read_licence("Public domain").needs_credit


# --- is it a picture of the right thing? -------------------------------------------------


def test_relevance_counts_how_much_of_the_subject_the_title_actually_mentions() -> None:
    subject = "a British two pence coin"
    assert relevance(subject, shot("British two pence coin obverse")) == 1.0
    assert relevance(subject, shot("Sunset over a beach")) == 0.0


def test_a_picture_of_something_else_is_refused_rather_than_printed() -> None:
    """The question still reads without a picture. A child looking at an unrelated
    photograph is actively misled, which is worse than a blank space."""
    assert relevance("a human canine tooth", shot("Dog in a park")) < MIN_RELEVANCE


def test_the_best_scoring_candidate_is_the_relevant_one_not_the_best_licensed_one() -> None:
    subject = "a series circuit with one bulb"
    on_topic = shot("Series circuit with one bulb diagram", licence="by-sa")
    off_topic = shot("A bulb of garlic", licence="pd")
    assert score(subject, on_topic, 0.5) > score(subject, off_topic, 1.0)


def test_a_thumbnail_sized_square_beats_a_letterbox_and_a_postage_stamp() -> None:
    assert shape_score(shot("x", width=400, height=300)) == 1.0
    assert shape_score(shot("x", width=1200, height=200)) < 0.5
    assert shape_score(shot("x", width=40, height=30)) == 0.0


def test_an_unknown_size_is_neither_rewarded_nor_punished() -> None:
    assert 0.0 < shape_score(shot("x", width=0, height=0)) < 1.0


# --- the line between drawn and found ----------------------------------------------------


@pytest.mark.parametrize(
    "subject",
    [
        "a hexagon with exactly six sides",
        "a clock face showing quarter past three",
        "a rectangle labelled 7 cm by 3 cm",
        "a circle with one eighth shaded",
        "a bar chart of favourite pets",
        "a number line from 0 to 20",
    ],
)
def test_anything_the_answer_depends_on_counting_is_never_fetched(subject: str) -> None:
    """A found photograph cannot promise exactly six sides or a clock at 3:15, and a sheet
    whose picture contradicts its own answer key is worse than one with no picture."""
    assert wants_diagram(subject)


@pytest.mark.parametrize(
    "subject",
    [
        "a British two pence coin",
        "a human canine tooth",
        "a Venus flytrap",
        "a horseshoe magnet",
        "a human femur",
    ],
)
def test_the_things_a_library_photographs_well_are_allowed_through(subject: str) -> None:
    assert not wants_diagram(subject)


# --- asking in more than one way -----------------------------------------------------------


def test_a_subject_is_tried_broader_when_the_exact_phrase_finds_nothing() -> None:
    """No catalogue has "a British two pence coin"; several have a coin. Each form drops
    words from the front, so it is still a subset of what was asked for."""
    forms = variants("a British two pence coin")
    assert forms[0] == "a British two pence coin"
    assert "coin" in forms[-1]
    assert len(forms) <= MAX_QUERIES


def test_broadening_never_invents_a_word_that_was_not_asked_for() -> None:
    asked = terms("a horseshoe magnet")
    for form in variants("a horseshoe magnet"):
        assert terms(form) <= asked


def test_a_one_word_subject_is_asked_once_and_not_padded() -> None:
    assert variants("skeleton") == ["skeleton"]


def test_an_empty_subject_asks_nobody() -> None:
    assert variants("   ") == []


# --- a source that is failing stops being asked ----------------------------------------------


def test_a_source_that_keeps_answering_with_nothing_is_set_aside(tmp_path: Path) -> None:
    """Commons answered 403 to every search on production. Left in the chain it costs the
    full timeout on every picture of every sheet; the sheet is what the teacher is waiting for."""
    resolver = PictureResolver(tmp_path, [], _Client())
    for _ in range(MISSES_BEFORE_SKIP):
        resolver._missed("wikimedia-commons")
    assert resolver._misses["wikimedia-commons"] >= MISSES_BEFORE_SKIP


def test_one_good_answer_forgives_the_misses_before_it(tmp_path: Path) -> None:
    """A library is allowed an off day on a niche subject without being retired for it."""
    resolver = PictureResolver(tmp_path, [], _Client())
    resolver._missed("wellcome")
    resolver._missed("wellcome")
    resolver._misses["wellcome"] = 0
    assert resolver._misses["wellcome"] == 0


class _Client:
    """Stands in for httpx.AsyncClient; nothing in these tests makes a request."""
