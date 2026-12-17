"""A picture has to work in both renderers, and be the size it is printed at (#402).

Twice now the same markup has behaved differently in WeasyPrint and in a browser, and both
times the browser lost. The second was the picture itself: `_picture_src` handed out a
`file://` URL, which WeasyPrint reads and a browser refuses, so every fetched picture showed
as a broken image in the preview while printing perfectly in the PDF.

Inlining removes the disagreement instead of papering over it — one source, no file access, no
static route, no proxy — and that is only affordable because a picture is stored at the size it
prints rather than the size the source happened to send.
"""

from __future__ import annotations

import base64
import io

import pytest
from PIL import Image

from app.core.render.figures import render_figure
from app.core.render.imagery.shrink import MAX_EDGE, fit


def png(size: tuple[int, int], mode: str = "RGB") -> bytes:
    """Noise, not a flat colour: a blank PNG compresses to nothing and would make the size
    assertions below pass without the resizing doing any of the work."""
    import os

    channels = len(Image.new(mode, (1, 1)).getbands())
    noise = Image.frombytes(mode, size, os.urandom(size[0] * size[1] * channels))
    buffer = io.BytesIO()
    noise.save(buffer, format="PNG")
    return buffer.getvalue()


# --- stored at the size it prints -------------------------------------------------------------


def test_what_the_image_model_sends_back_is_cut_down_to_printing_size() -> None:
    """1024x1024 at nearly a megabyte, to print a 32mm thumbnail."""
    big = png((1024, 1024))
    smaller, suffix = fit(big)
    assert suffix == ".img"
    assert max(Image.open(io.BytesIO(smaller)).size) <= MAX_EDGE
    assert len(smaller) < len(big)


def test_a_picture_already_small_enough_is_left_exactly_as_it_was() -> None:
    small = png((120, 90))
    assert fit(small) == (small, ".img")


def test_a_vector_is_never_re_encoded_as_pixels() -> None:
    """An SVG is the right size at any size; rasterising one throws that away."""
    svg = b'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"/>'
    assert fit(svg, is_vector=True) == (svg, ".svg")


def test_transparency_survives() -> None:
    """A cut-out coin on a white sheet is the point; JPEG would fill it with black."""
    shrunk, _ = fit(png((900, 900), mode="RGBA"))
    assert Image.open(io.BytesIO(shrunk)).mode in ("RGBA", "LA", "P")


def test_something_pillow_cannot_read_is_kept_rather_than_lost() -> None:
    """A picture we cannot re-encode is still a picture; only its size is worse."""
    assert fit(b"not an image at all") == (b"not an image at all", ".img")


# --- one markup, both renderers ----------------------------------------------------------------


@pytest.mark.parametrize(
    ("blob", "mime"),
    [(png((40, 40)), "image/png"), (b'<svg xmlns="http://www.w3.org/2000/svg"/>', "image/svg+xml")],
)
def test_a_stored_picture_is_inlined_so_a_browser_can_show_it(tmp_path, blob, mime) -> None:
    stored = tmp_path / ("p.img" if mime != "image/svg+xml" else "p.svg")
    stored.write_bytes(blob)
    markup = str(render_figure({"picture": "a coin", "picturePath": str(stored)}))
    assert f"data:{mime};base64," in markup
    assert "file://" not in markup


def test_the_inlined_bytes_are_the_stored_bytes(tmp_path) -> None:
    blob = png((32, 32))
    stored = tmp_path / "p.img"
    stored.write_bytes(blob)
    markup = str(render_figure({"picturePath": str(stored)}))
    encoded = markup.split("base64,", 1)[1].split('"', 1)[0]
    assert base64.b64decode(encoded) == blob


def test_a_picture_that_has_gone_missing_prints_nothing_not_a_broken_image(tmp_path) -> None:
    assert str(render_figure({"picturePath": str(tmp_path / "gone.img")})) == ""


def test_a_url_that_was_already_absolute_is_left_alone() -> None:
    markup = str(render_figure({"picturePath": "https://example.test/coin.jpg"}))
    assert "https://example.test/coin.jpg" in markup
