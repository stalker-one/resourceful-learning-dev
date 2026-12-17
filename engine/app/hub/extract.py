"""Reading the words out of the files the hub publishes (#399).

What a class is actually taught lives in PowerPoint and Word, not PDF: of the first hundred
resources the hub lists, 49 are ``.pptx`` lesson slides, 39 are ``.docx`` worksheets and 12 are
PDFs. Reading only the PDFs grounded a sheet in an eighth of the curriculum, so each format
gets a reader here.

Every reader returns plain text in reading order and nothing else — no layout, no styling, no
images. A chunk's whole job is to show the model the words a lesson uses, and for that the
order of the sentences is the only structure that matters. Slides keep their numbers and Word
tables keep their rows, because a worksheet's table *is* the question.

Extraction is best-effort by design. A deck we cannot open, a scanned PDF with no text layer, a
format nobody has written a reader for — each returns empty and is recorded against the
document row, so it is not retried for ever and the sheet is still written without it.
"""

from __future__ import annotations

import io
import re
from collections.abc import Iterator
from typing import Any

#: Bumped whenever a reader is added, removed or changed in a way that affects its output. A
#: document read by an older version is re-read on the next sync: ``unsupported`` is a statement
#: about the readers we had, and when the Office readers landed every PowerPoint and Word file a
#: PDF-only build had written off would otherwise have stayed written off for ever.
EXTRACTOR_VERSION = 1

#: Which reader a url maps to. Matched on the url because the hub's own ``content-type`` is
#: ``application/octet-stream`` for most of its uploads.
_FORMATS = (
    ("pdf", re.compile(r"\.pdf(\?|$)", re.IGNORECASE)),
    ("pptx", re.compile(r"\.pptx?(\?|$)", re.IGNORECASE)),
    ("docx", re.compile(r"\.docx?(\?|$)", re.IGNORECASE)),
    ("text", re.compile(r"\.(txt|md|csv|tsv)(\?|$)", re.IGNORECASE)),
)

#: Legacy binary Office formats. ``.ppt`` and ``.doc`` share the extension prefix with the
#: formats we can read but not the container, so they are told apart by their magic bytes
#: rather than being handed to a reader that will throw.
_OLE_MAGIC = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"
_ZIP_MAGIC = b"PK\x03\x04"


class UnsupportedDocument(Exception):
    """The file is not a format any reader here understands."""


def format_of(url: str) -> str | None:
    """Which reader handles `url`, or None where nothing does."""
    for name, pattern in _FORMATS:
        if pattern.search(url):
            return name
    return None


def extract_text(blob: bytes, url: str) -> str:
    """The text of `blob`, read according to what `url` says it is.

    Raises :class:`UnsupportedDocument` where the bytes are a format we have no reader for —
    an empty return means the reader worked and the file genuinely has no text layer, and the
    two are recorded differently.
    """
    kind = format_of(url)
    if kind is None:
        raise UnsupportedDocument(url)
    if kind in ("pptx", "docx") and blob[:8] == _OLE_MAGIC:
        # Office 97-2003. The modern readers are zip-based and cannot open these.
        raise UnsupportedDocument("legacy binary Office format")
    if kind in ("pptx", "docx") and blob[:4] != _ZIP_MAGIC:
        raise UnsupportedDocument("not an Office Open XML package")
    if kind == "pdf":
        return _pdf(blob)
    if kind == "pptx":
        return _pptx(blob)
    if kind == "docx":
        return _docx(blob)
    return blob.decode("utf-8", errors="replace")


# --- PDF ----------------------------------------------------------------------------------


def _pdf(blob: bytes) -> str:
    from pypdf import PdfReader

    reader = PdfReader(io.BytesIO(blob))
    return "\n\n".join((page.extract_text() or "") for page in reader.pages)


# --- PowerPoint ---------------------------------------------------------------------------


def _shape_text(shape: Any) -> Iterator[str]:
    """Text out of one shape, walking into groups and tables.

    A lesson slide is mostly a title, a body placeholder and sometimes a table; the interesting
    content is as likely to be inside a group as directly on the slide, so groups recurse.
    """
    if getattr(shape, "has_table", False):
        for row in shape.table.rows:
            cells = [cell.text.strip() for cell in row.cells]
            if any(cells):
                yield " | ".join(cells)
        return
    if getattr(shape, "shape_type", None) is not None and hasattr(shape, "shapes"):
        for inner in shape.shapes:  # a group
            yield from _shape_text(inner)
        return
    if getattr(shape, "has_text_frame", False):
        for paragraph in shape.text_frame.paragraphs:
            line = "".join(run.text for run in paragraph.runs).strip()
            if line:
                yield line


def _pptx(blob: bytes) -> str:
    from pptx import Presentation

    deck = Presentation(io.BytesIO(blob))
    slides: list[str] = []
    for number, slide in enumerate(deck.slides, start=1):
        lines: list[str] = []
        for shape in slide.shapes:
            lines.extend(_shape_text(shape))
        # Speaker notes are where a teacher writes the explanation the slide only hints at.
        if slide.has_notes_slide:
            notes = (slide.notes_slide.notes_text_frame.text or "").strip()
            if notes:
                lines.append(f"Notes: {notes}")
        if lines:
            slides.append(f"Slide {number}: " + "\n".join(lines))
    return "\n\n".join(slides)


# --- Word ---------------------------------------------------------------------------------


def _docx(blob: bytes) -> str:
    """Paragraphs and tables in the order they appear in the document body.

    python-docx exposes ``paragraphs`` and ``tables`` as separate lists, which would put every
    table after every paragraph. In a worksheet the table *is* the question and the paragraph
    above it is the instruction, so the body's own children are walked instead.
    """
    from docx import Document
    from docx.table import Table
    from docx.text.paragraph import Paragraph

    document = Document(io.BytesIO(blob))
    body = document.element.body
    lines: list[str] = []
    for child in body.iterchildren():
        tag = child.tag.rsplit("}", 1)[-1]
        if tag == "p":
            text = Paragraph(child, document).text.strip()
            if text:
                lines.append(text)
        elif tag == "tbl":
            for row in Table(child, document).rows:
                cells = [cell.text.strip() for cell in row.cells]
                if any(cells):
                    lines.append(" | ".join(cells))
    return "\n".join(lines)


__all__ = ["EXTRACTOR_VERSION", "UnsupportedDocument", "extract_text", "format_of"]
