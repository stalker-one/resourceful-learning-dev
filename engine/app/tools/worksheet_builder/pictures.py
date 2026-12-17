"""Putting the pictures on a finished sheet (#402).

Generation writes what each question *wants* to show — "a British two pence coin", "a series
circuit with one bulb" — and this fills in what it actually got. Running after generation
rather than during it keeps the model's job to writing questions, and means a library being
slow or down costs a picture, never a worksheet.

Two rules decide whether a question gets one at all:

* A question that already carries a drawn SVG keeps it. The drawing was made for that question
  and is exact; a photograph would be a downgrade.
* A question whose answer depends on counting what is shown never gets a found picture.
  `imagery.resolver` refuses the subject, and the drawn path is the only one open to it.
"""

from __future__ import annotations

import asyncio
import logging
from typing import Any

log = logging.getLogger(__name__)

#: Pictures on one sheet. Past this a worksheet is an album: the page is mostly images, the
#: questions are pushed onto a third and fourth page, and the point is lost.
MAX_PER_SHEET = 6


def wanted(draft: Any) -> list[Any]:
    """Every figure on the sheet asking for a picture it has not got yet."""
    out: list[Any] = []
    for section in getattr(draft, "sections", None) or []:
        for question in getattr(section, "questions", None) or []:
            figure = getattr(question, "figure", None)
            if figure is None:
                continue
            # A drawing already made for this question beats anything a library has.
            if getattr(figure, "is_drawn", False):
                continue
            subject = (getattr(figure, "picture", None) or "").strip()
            if not subject or getattr(figure, "picture_path", None):
                continue
            out.append(figure)
    return out


async def illustrate(
    draft: Any,
    resolver: Any,
    *,
    context: str = "",
    concurrency: int = 4,
    limit: int = MAX_PER_SHEET,
) -> int:
    """Resolve each wanted picture and write its path onto the figure.

    Returns how many were found. Never raises: a sheet with no pictures is the sheet we print
    today, and that is a far better outcome than a job that fails because a library was down.
    """
    figures = wanted(draft)[:limit]
    if not figures or resolver is None:
        return 0

    gate = asyncio.Semaphore(max(1, concurrency))

    async def one(figure: Any) -> bool:
        subject = (figure.picture or "").strip()
        async with gate:
            try:
                path = await resolver.resolve(subject, context)
            except Exception as exc:  # a picture is never worth a failed sheet
                log.info("picture failed", extra={"reason": type(exc).__name__})
                return False
        if path is None:
            return False
        figure.picture_path = str(path)
        return True

    results = await asyncio.gather(*(one(f) for f in figures), return_exceptions=True)
    found = sum(1 for r in results if r is True)
    log.info("sheet illustrated", extra={"asked": len(figures), "found": found})
    return found


__all__ = ["MAX_PER_SHEET", "illustrate", "wanted"]
