"""A content document as headed blocks, split into pieces small enough for one model call (#989).

The content team writes long Word documents — 70 to 300 thousand characters — with real heading
styles. Sending one whole to the model in a single call fails: the reply is too long to finish
inside a call's time limit, and the job is stopped. So a document is read *with its headings*,
then cut at the headings into pieces of a bounded size. Each piece knows the headings it sits
under, so the model can tell that "2. Act at a Glance" belongs to Act 3.

Nothing here depends on the documents' wording or IDs (the format is not final): only on heading
levels, which every document has, and on size.
"""

from __future__ import annotations

import io
import re
from dataclasses import dataclass, field

from app.hub.extract import UnsupportedDocument, extract_text


@dataclass(frozen=True, slots=True)
class Block:
    """A paragraph (``level`` 0), a heading (1 = biggest) or a table row (0, cells joined by |)."""

    level: int
    text: str


@dataclass(slots=True)
class Piece:
    """A run of blocks sent to the model together."""

    blocks: list[Block]
    #: The headings above the first block, outermost first.
    under: list[str] = field(default_factory=list)

    @property
    def size(self) -> int:
        return sum(len(b.text) + 1 for b in self.blocks)

    def render(self) -> str:
        return render(self.blocks)


_HEADING_STYLE = re.compile(r"^heading\s*(\d)$", re.IGNORECASE)
_MD_HEADING = re.compile(r"^(#{1,6})\s+(.*)$")


def _style_level(name: str) -> int:
    lowered = (name or "").strip().lower()
    if lowered in {"title"}:
        return 1
    if lowered in {"subtitle"}:
        return 0
    match = _HEADING_STYLE.match(lowered)
    return min(int(match.group(1)) + 1, 6) if match else 0


def _docx_blocks(blob: bytes) -> list[Block]:
    from docx import Document
    from docx.table import Table
    from docx.text.paragraph import Paragraph

    document = Document(io.BytesIO(blob))
    blocks: list[Block] = []
    for child in document.element.body.iterchildren():
        tag = child.tag.rsplit("}", 1)[-1]
        if tag == "p":
            paragraph = Paragraph(child, document)
            text = paragraph.text.strip()
            if not text:
                continue
            style = paragraph.style.name if paragraph.style is not None else ""
            blocks.append(Block(_style_level(style), text))
        elif tag == "tbl":
            for row in Table(child, document).rows:
                cells: list[str] = []
                for cell in row.cells:
                    value = " ".join(cell.text.split())
                    if value and (not cells or cells[-1] != value):
                        cells.append(value)
                if cells:
                    blocks.append(Block(0, " | ".join(cells)))
    return blocks


def _text_blocks(text: str) -> list[Block]:
    """Plain text, with Markdown ``#`` headings honoured when somebody pasted Markdown."""
    blocks: list[Block] = []
    for raw in text.splitlines():
        line = raw.strip()
        if not line:
            continue
        match = _MD_HEADING.match(line)
        if match:
            blocks.append(Block(len(match.group(1)), match.group(2).strip()))
        else:
            blocks.append(Block(0, line))
    return blocks


def read_blocks(blob: bytes, filename: str) -> list[Block]:
    """The document's blocks. Word keeps its headings; PDF and PowerPoint arrive as paragraphs."""
    if filename.lower().endswith(".docx"):
        try:
            return _docx_blocks(blob)
        except Exception as exc:  # a broken package reads as unsupported, not as a crash
            raise UnsupportedDocument("the Word document could not be opened") from exc
    return _text_blocks(extract_text(blob, filename))


def render(blocks: list[Block]) -> str:
    return "\n".join(f"{'#' * b.level} {b.text}" if b.level else b.text for b in blocks)


def outline(blocks: list[Block], limit: int = 4000) -> str:
    """The headings, indented by level: how the document is organised, in a few hundred words."""
    lines: list[str] = []
    used = 0
    for block in blocks:
        if not block.level:
            continue
        line = f"{'  ' * (block.level - 1)}- {block.text[:120]}"
        used += len(line) + 1
        if used > limit:
            lines.append("  …")
            break
        lines.append(line)
    return "\n".join(lines)


def _size(blocks: list[Block]) -> int:
    return sum(len(b.text) + 1 for b in blocks)


def _split_at_headings(blocks: list[Block]) -> list[list[Block]] | None:
    """Cut at the biggest heading level after the first block; ``None`` if there is none."""
    levels = sorted({b.level for b in blocks[1:] if b.level})
    if not levels:
        return None
    top = levels[0]
    groups: list[list[Block]] = [[]]
    for block in blocks:
        if block.level and block.level <= top and groups[-1]:
            groups.append([])
        groups[-1].append(block)
    return groups if len(groups) > 1 else None


def _split_by_size(blocks: list[Block], limit: int) -> list[list[Block]]:
    groups: list[list[Block]] = [[]]
    for block in blocks:
        if groups[-1] and _size(groups[-1]) + len(block.text) + 1 > limit:
            groups.append([])
        groups[-1].append(block)
    return groups


def _pieces(blocks: list[Block], limit: int) -> list[list[Block]]:
    if _size(blocks) <= limit:
        return [blocks]
    groups = _split_at_headings(blocks)
    if groups is None:
        return _split_by_size(blocks, limit)
    out: list[list[Block]] = []
    for group in groups:
        out.extend(_pieces(group, limit))
    return out


def split(blocks: list[Block], limit: int) -> list[Piece]:
    """Pieces of at most about ``limit`` characters, cut at headings where possible.

    Small neighbours are put back together (a heading and its two lines are not worth a call of
    their own), and each piece records the headings it sits under.
    """
    raw = _pieces(blocks, limit)
    merged: list[list[Block]] = []
    for group in raw:
        if merged and _size(merged[-1]) + _size(group) <= limit:
            merged[-1].extend(group)
        else:
            merged.append(list(group))

    # The heading path of every block, in document order, to say what a piece sits under.
    path: list[Block] = []
    under_of: dict[int, list[str]] = {}
    for index, block in enumerate(blocks):
        if block.level:
            path = [h for h in path if h.level < block.level]
        under_of[index] = [h.text for h in path]
        if block.level:
            path.append(block)
    position = {id(block): index for index, block in enumerate(blocks)}

    pieces: list[Piece] = []
    for group in merged:
        first = position.get(id(group[0]))
        pieces.append(
            Piece(blocks=group, under=under_of.get(first, []) if first is not None else [])
        )
    return pieces


__all__ = ["Block", "Piece", "outline", "read_blocks", "render", "split"]
