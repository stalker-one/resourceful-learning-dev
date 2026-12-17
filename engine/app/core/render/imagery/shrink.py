"""Storing a picture at the size it is actually printed (#402).

A question's picture prints at 32mm across. At 300dpi that is about 380 pixels, and a sheet
carries at most six of them. What was being stored instead was whatever the source handed
back — the image model returns 1024x1024 PNGs of nearly a megabyte each — so a single sheet
could hold five megabytes of picture to print a strip of thumbnails.

That is not only disk on a shared box. It is also what made the pictures unusable anywhere but
the PDF: at this size they can be inlined into the page, which is what lets the same markup
work in a browser and in WeasyPrint instead of needing a file path only one of them can read.

Vectors are never touched. An SVG is already the right size at any size, and re-encoding one
as pixels would throw away the thing that makes it worth having.
"""

from __future__ import annotations

import io
import logging

log = logging.getLogger(__name__)

#: The long edge we keep. A touch over what 32mm at 300dpi needs, so the printer has something
#: to work with and a picture shown larger on screen does not look soft.
MAX_EDGE = 512
#: Below this there is nothing worth re-encoding for.
SMALL_ENOUGH = 60 * 1024
#: Good enough for a thumbnail of a coin, and a third the size of the PNG it replaces.
JPEG_QUALITY = 82


def fit(blob: bytes, *, is_vector: bool = False) -> tuple[bytes, str]:
    """`blob` at printing size, with the file suffix it should be stored under.

    Returns the original bytes unchanged whenever shrinking would not help or is not safe —
    a vector, something Pillow cannot read, an image already small enough. A picture we
    cannot re-encode is still a picture; only its size is worse.
    """
    if is_vector:
        return blob, ".svg"
    if not blob:
        return blob, ".img"

    try:
        from PIL import Image

        image = Image.open(io.BytesIO(blob))
        image.load()
    except Exception as exc:
        log.info("picture left at its original size", extra={"reason": type(exc).__name__})
        return blob, ".img"

    if max(image.size) <= MAX_EDGE and len(blob) <= SMALL_ENOUGH:
        return blob, ".img"

    try:
        image.thumbnail((MAX_EDGE, MAX_EDGE), Image.LANCZOS)
        buffer = io.BytesIO()
        # Transparency has to survive: a cut-out coin on a white sheet is the whole point, and
        # JPEG would fill it with black.
        if image.mode in ("RGBA", "LA", "P"):
            image.convert("RGBA").save(buffer, format="PNG", optimize=True)
        else:
            image.convert("RGB").save(
                buffer, format="JPEG", quality=JPEG_QUALITY, optimize=True, progressive=True
            )
    except Exception as exc:
        log.info("picture could not be resized", extra={"reason": type(exc).__name__})
        return blob, ".img"

    smaller = buffer.getvalue()
    # Re-encoding can make a well-packed file bigger; keep whichever is smaller.
    return (smaller, ".img") if smaller and len(smaller) < len(blob) else (blob, ".img")


__all__ = ["JPEG_QUALITY", "MAX_EDGE", "SMALL_ENOUGH", "fit"]
