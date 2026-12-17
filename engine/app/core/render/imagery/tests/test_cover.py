"""The picture a generated piece is recognised by (#984).

What matters here is not the drawing — nobody can test that — but that a cover is asked for
differently from a worksheet figure, that the same topic is only ever generated once, and that
nothing about a cover can reach out and break the thing it decorates.
"""

from __future__ import annotations

import pytest

from app.core.render.imagery.cover import (
    COVER_STYLE,
    build_cover_source,
    cover_subject,
)
from app.core.render.imagery.generated import STYLE, GeneratedSource, key_for


def test_a_cover_and_a_figure_of_the_same_thing_are_different_pictures() -> None:
    # The style is in the key because it is part of what was asked for. Without that, the first
    # of the two generated would be served as both.
    assert key_for("a cone", "m", COVER_STYLE) != key_for("a cone", "m", STYLE)
    # And the default is still the figure style, so every existing picture keeps its name.
    assert key_for("a cone", "m") == key_for("a cone", "m", STYLE)


def test_the_cover_prompt_asks_for_the_opposite_of_a_printed_figure() -> None:
    # A figure has to survive a school printer in black and white; a cover is looked at.
    assert "white background" in STYLE
    assert "colour" in COVER_STYLE and "fills the frame" in COVER_STYLE
    # Neither may put words in the picture: a title baked into an image cannot be corrected,
    # translated, or read aloud, and it is unreadable at the size a panel shows.
    assert "No text" in STYLE and "no watermark" in STYLE
    # The cover says it three ways and says it first, because once politely at the end of a
    # paragraph did not work — the first real covers came back lettered across the top.
    assert COVER_STYLE.startswith("ABSOLUTELY NO TEXT")
    for forbidden in ("no letters", "no numbers", "no watermark", "no writing"):
        assert forbidden in COVER_STYLE


def test_the_subject_names_the_topic_and_says_what_it_is() -> None:
    assert cover_subject("Ordering fractions", "Maths") == "Ordering fractions, a Maths topic"
    # Not twice: "Maths, a Maths topic" helps nobody.
    assert cover_subject("Maths revision", "Maths") == "Maths revision"
    assert cover_subject("Photosynthesis", "") == "Photosynthesis"
    assert cover_subject("", "Biology") == "Biology"


def test_a_cover_is_allowed_for_a_topic_a_figure_would_refuse(tmp_path) -> None:
    # "Reading bar charts" has no honest *figure* — a model cannot put the right bars on it — and
    # a perfectly good cover, because nobody answers a question from a cover.
    figure = GeneratedSource(tmp_path, "m", client=None)
    cover = build_cover_source(type("S", (), {"media_dir": tmp_path})(), client=object())
    assert cover is not None
    assert figure.path_for("reading bar charts").parent.name == "pictures"
    assert cover.path_for("reading bar charts").parent.name == "covers"


@pytest.mark.asyncio
async def test_nothing_is_generated_without_a_client(tmp_path) -> None:
    # No key, no model, no cover — and no exception. Everything that calls this treats None as
    # "keep the drawn motif", so the failure path has to be quiet and total.
    assert build_cover_source(type("S", (), {"media_dir": tmp_path})(), None) is None
    source = GeneratedSource(tmp_path, "m", client=None, style=COVER_STYLE, folder="covers")
    assert await source.ensure("Ordering fractions, a Maths topic") is None
