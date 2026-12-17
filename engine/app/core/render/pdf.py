"""HTML → PDF with WeasyPrint, and a file cache for rendered documents.

WeasyPrint needs Pango/HarfBuzz at import time (present in the engine image and on Linux CI;
usually absent on a developer's Windows box). It is imported lazily: HTML rendering and its
tests work everywhere, and a PDF request on a host without the libraries answers
``503 RENDER_UNAVAILABLE`` instead of failing at boot.

The cache lives under ``MEDIA_DIR/render`` keyed by a content hash of the HTML, so the same
document renders once and downloads many times; keys change when the template or the document
changes, and the files are safe to delete at any time.
"""

from __future__ import annotations

import hashlib
import logging
from pathlib import Path
from typing import Any

from app.core.errors import EngineError

log = logging.getLogger(__name__)


class RenderUnavailableError(EngineError):
    status_code = 503
    code = "RENDER_UNAVAILABLE"


def _weasyprint() -> Any:
    try:
        import weasyprint
    except (ImportError, OSError) as exc:  # OSError: the native libraries are missing
        raise RenderUnavailableError(
            "PDF rendering is not available on this host (WeasyPrint needs Pango; "
            "see docs/engine/README.md)",
            details={"reason": str(exc)[:200]},
        ) from exc
    return weasyprint


def pdf_available() -> bool:
    try:
        _weasyprint()
    except RenderUnavailableError:
        return False
    return True


def html_to_pdf(html: str, *, base_url: str | None = None) -> bytes:
    """Renders ``html`` (self-contained: inline CSS and SVG) to A4 PDF bytes."""
    weasyprint = _weasyprint()
    document = weasyprint.HTML(string=html, base_url=base_url)
    pdf: bytes = document.write_pdf()
    return pdf


def page_count(html: str, *, base_url: str | None = None) -> int | None:
    """How many pages ``html`` prints as, or ``None`` where this host cannot print (#298).

    WeasyPrint paginates while it lays the document out, before anything is written, so this is
    the sheet's own page count and not an estimate: the same number the PDF would carry. A
    preview showing that HTML in a browser has no way to work it out for itself — a browser
    applies ``@page`` and the break rules only when it prints, and shows one continuous strip
    until then, which is how a sheet that previewed as one page downloaded as two.

    ``None`` rather than an error because the count is a label on a preview, and the preview
    itself works on a host without Pango; a missing number is better than a broken page.
    """
    try:
        weasyprint = _weasyprint()
    except RenderUnavailableError:
        return None
    try:
        return len(weasyprint.HTML(string=html, base_url=base_url).render().pages)
    except Exception:
        log.warning("could not count the pages of a preview", exc_info=True)
        return None


def content_key(*parts: str) -> str:
    digest = hashlib.sha256()
    for part in parts:
        digest.update(part.encode("utf-8"))
        digest.update(b"\0")
    return digest.hexdigest()[:40]


class PdfCache:
    """Rendered PDFs on disk under ``root``; ``get`` returns the path when present."""

    def __init__(self, root: Path) -> None:
        self.root = root

    def path(self, key: str) -> Path:
        return self.root / f"{key}.pdf"

    def get(self, key: str) -> Path | None:
        path = self.path(key)
        return path if path.is_file() and path.stat().st_size > 0 else None

    def put(self, key: str, pdf: bytes) -> Path:
        self.root.mkdir(parents=True, exist_ok=True)
        path = self.path(key)
        tmp = path.with_suffix(".tmp")
        tmp.write_bytes(pdf)
        tmp.replace(path)
        return path

    def render(self, key: str, html: str, *, base_url: str | None = None) -> tuple[Path, bool]:
        """The cached file for ``key``, rendering ``html`` when it is not there yet.

        ``base_url`` is what a relative ``src`` resolves against. A sheet's pictures are stored
        relative so a browser can load them; WeasyPrint has no page to resolve them against and
        would quietly print the page without them (#258).
        """
        cached = self.get(key)
        if cached is not None:
            return cached, True
        return self.put(key, html_to_pdf(html, base_url=base_url)), False


__all__ = [
    "PdfCache",
    "RenderUnavailableError",
    "content_key",
    "html_to_pdf",
    "page_count",
    "pdf_available",
]
