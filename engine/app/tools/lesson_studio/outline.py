"""Template previews and example plans (#1262): a Word or PowerPoint file read in order.

A teacher can see what a template holds without opening Word: ``outline_file`` reads an uploaded
file into headings, lines, tables and slides, and ``outline_layout`` does the same for a built-in
layout filled with the sample lesson. ``example_text`` reads a plan the school already filled in,
so the fill prompt can match its standard (how much each section says, and how).

Nothing is kept: the gateway stores the file, or the example's text, itself.
"""

from __future__ import annotations

import re
from typing import Any

from docx.oxml.ns import qn as wqn
from docx.table import Table as DocxTable
from docx.text.paragraph import Paragraph as DocxParagraph

from app.tools.lesson_studio import templates
from app.tools.lesson_studio.document import build_lesson_docx
from app.tools.lesson_studio.schemas import (
    ExampleText,
    ExportInput,
    LayoutPreviewInput,
    OutlineBlock,
    TemplateFile,
    TemplateOutline,
)

MAX_BLOCKS = 400
MAX_TEXT = 600
MAX_ROWS = 40
MAX_CELLS = 8
#: The example sent with each fill: enough for a full plan, small enough for every prompt.
MAX_EXAMPLE_CHARS = 12_000

_HEADING = re.compile(r"^heading\s*(\d)?", re.IGNORECASE)


def _text(value: str) -> str:
    return templates.clip(templates._squash(value), MAX_TEXT)


def _paragraph_block(paragraph: Any) -> OutlineBlock | None:
    text = _text(paragraph.text)
    if not text:
        return None
    style = paragraph.style.name if paragraph.style is not None else ""
    if style == "Title":
        return OutlineBlock(kind="heading", text=text, level=0)
    heading = _HEADING.match(style or "")
    if heading:
        return OutlineBlock(kind="heading", text=text, level=int(heading.group(1) or 1))
    properties = paragraph._p.pPr
    numbered = properties is not None and properties.numPr is not None
    if numbered or "list" in (style or "").lower():
        return OutlineBlock(kind="bullet", text=text)
    return OutlineBlock(kind="paragraph", text=text)


def _table_block(rows: list[list[str]]) -> OutlineBlock | None:
    kept = [row[:MAX_CELLS] for row in rows if any(cell for cell in row)][:MAX_ROWS]
    return OutlineBlock(kind="table", rows=kept) if kept else None


def _docx_blocks(doc: Any) -> list[OutlineBlock]:
    blocks: list[OutlineBlock] = []
    for child in doc.element.body.iterchildren():
        block: OutlineBlock | None = None
        if child.tag == wqn("w:p"):
            block = _paragraph_block(DocxParagraph(child, doc))
        elif child.tag == wqn("w:tbl"):
            table = DocxTable(child, doc)
            rows = [
                [_text(cell.text) for _, cell in templates._unique_cells(row)] for row in table.rows
            ]
            block = _table_block(rows)
        if block:
            blocks.append(block)
    return blocks


def _pptx_blocks(prs: Any) -> list[OutlineBlock]:
    blocks: list[OutlineBlock] = []
    for number, slide in enumerate(prs.slides, start=1):
        title = templates._slide_title(slide)
        blocks.append(OutlineBlock(kind="slide", text=title, level=number))
        for shape in templates._walk(slide.shapes):
            if getattr(shape, "has_table", False) and shape.has_table:
                rows = [[_text(cell.text) for cell in row.cells] for row in shape.table.rows]
                table = _table_block(rows)
                if table:
                    blocks.append(table)
                continue
            if not shape.has_text_frame:
                continue
            for paragraph in shape.text_frame.paragraphs:
                text = _text(paragraph.text)
                if not text or text == title:
                    continue
                kind = "bullet" if paragraph.level > 0 else "paragraph"
                blocks.append(OutlineBlock(kind=kind, text=text))
        if slide.has_notes_slide:
            notes = _text(slide.notes_slide.notes_text_frame.text)
            if notes:
                blocks.append(OutlineBlock(kind="note", text=notes))
    return blocks


def _outline(kind: str, data: bytes) -> TemplateOutline:
    document = templates._open(kind, data)
    blocks = _docx_blocks(document) if kind == "docx" else _pptx_blocks(document)
    return TemplateOutline(blocks=blocks[:MAX_BLOCKS], truncated=len(blocks) > MAX_BLOCKS)


def outline_file(file: TemplateFile) -> TemplateOutline:
    return _outline(file.kind, templates._decode(file))


def outline_layout(payload: LayoutPreviewInput) -> TemplateOutline:
    data = build_lesson_docx(
        ExportInput(meta=payload.meta, plan=payload.plan, layout=payload.layout)
    )
    return _outline("docx", data)


def _line(block: OutlineBlock) -> str:
    if block.kind == "heading":
        return f"\n## {block.text}"
    if block.kind == "slide":
        return f"\n=== Slide {block.level}: {block.text}".rstrip(": ")
    if block.kind == "bullet":
        return f"- {block.text}"
    if block.kind == "note":
        return f"Notes: {block.text}"
    if block.kind == "table":
        return "\n".join(" | ".join(cell or "-" for cell in row) for row in block.rows)
    return block.text


def example_text(file: TemplateFile) -> ExampleText:
    """The example plan in reading order, clipped to what one prompt can carry."""
    data = templates._decode(file)
    blocks = _outline(file.kind, data).blocks
    text = "\n".join(_line(block) for block in blocks).strip()
    if not text:
        raise templates.TemplateError("The example plan has no text to learn from")
    truncated = len(text) > MAX_EXAMPLE_CHARS
    return ExampleText(
        text=templates.clip(text, MAX_EXAMPLE_CHARS), chars=len(text), truncated=truncated
    )
