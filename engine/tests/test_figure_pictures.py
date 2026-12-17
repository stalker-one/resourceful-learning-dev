"""A resolved picture has to survive the round trip to the printed page (#402).

Pictures were being found, licensed, downloaded and stored, and then silently dropped at
render time: the renderer asked a stored document for ``picture_path`` while the document,
dumped ``by_alias=True``, spelled it ``picturePath``. Every other field the renderer reads is
a single word and spells the same either way, so drawn figures kept working and only
photographs vanished — which made it look like the image libraries were at fault.
"""

from __future__ import annotations

import io

from PIL import Image

from app.core.render.figures import render_figure
from app.core.schemas.figure import QuestionFigure


def stored_picture(tmp_path, name: str = "p.img") -> str:
    """A real file on disk: a picture is inlined from its bytes now, not linked to (#402)."""
    buffer = io.BytesIO()
    Image.new("RGB", (40, 40), "white").save(buffer, format="PNG")
    path = tmp_path / name
    path.write_bytes(buffer.getvalue())
    return str(path)


def test_a_stored_document_still_prints_the_picture_it_was_given(tmp_path) -> None:
    """The shape a worksheet row actually holds: JSON, camelCase, no models."""
    stored = {"picture": "a British two pence coin", "picturePath": stored_picture(tmp_path)}
    markup = str(render_figure(stored))
    assert "fig-picture" in markup
    assert "data:image/png;base64," in markup


def test_the_model_spelling_prints_the_same_picture(tmp_path) -> None:
    figure = QuestionFigure(
        picture="a human canine tooth", picture_path=stored_picture(tmp_path, "d.img")
    )
    markup = str(render_figure(figure))
    assert "fig-picture" in markup
    assert "data:image/png;base64," in markup


def test_a_figure_with_no_picture_prints_nothing_rather_than_a_broken_image() -> None:
    assert str(render_figure({"picture": "a coin"})) == ""


def test_a_drawn_figure_still_wins_over_a_picture(tmp_path) -> None:
    """The drawing was made for this question and is exact; a photograph is a downgrade."""
    stored = {
        "svg": '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20">'
        '<circle cx="10" cy="10" r="8" fill="none" stroke="#000"/></svg>',
        "picturePath": stored_picture(tmp_path),
    }
    markup = str(render_figure(stored))
    assert "fig-drawn" in markup
    assert "data:image" not in markup
