"""Schemes of learning as Word files (#1267).

* ``analyse_sol_template`` finds the week table in a school's own SOL template and matches each
  column to a scheme field by its heading (week, dates, unit, topic, objective, lessons,
  assessment, support, standards). No AI call: headings are short and the words are the same
  from school to school. A column nothing matches stays empty.
* ``render_sol_template`` writes one row per week into that table, keeping the header rows, the
  school's fonts and the first body row's formatting.
* ``export_scheme`` builds the standard layout: the title, the class details, the overview and
  one table row per week, landscape.
"""

from __future__ import annotations

import base64
import copy
import re
from io import BytesIO
from typing import Any

from docx import Document
from docx.enum.section import WD_ORIENT
from docx.shared import Cm, Pt

from app.tools.lesson_studio.document import _MUTED, _PAPER, _PURPLE, _table
from app.tools.lesson_studio.schemas import (
    ExportedFile,
    SchemeExportInput,
    SolAnalysis,
    SolColumn,
    SolField,
    SolRenderInput,
    SolRow,
    TemplateFile,
)
from app.tools.lesson_studio.templates import (
    DOCX_MIME,
    TemplateError,
    _decode,
    _open,
    _unique_cells,
)

#: Headings rows are looked for in the first rows of each table.
_HEADER_ROWS = 3
#: A table is the week table when at least this many of its columns match a field.
_MIN_MATCHES = 2

_WEEK = re.compile(r"\b(week|wk|wks)\b")
_DATE = re.compile(r"\b(dates?|w/?c|commencing|term)\b")

#: Checked in order: the first that matches wins, so "lesson objective" is an objective.
_RULES: list[tuple[SolField, re.Pattern[str]]] = [
    (
        "objective",
        re.compile(r"objective|intent|\baims?\b|outcome|\bgoals?\b|\bwalt\b|key question|purpose"),
    ),
    (
        "assessment",
        re.compile(r"assess|\bafl\b|checking|check for|evaluation|\bquiz|\btests?\b|retrieval"),
    ),
    (
        "support",
        re.compile(
            r"support|\bsend\b|differentiat|adapt|scaffold|inclusi|\beal\b|challenge|access"
        ),
    ),
    (
        "standards",
        re.compile(r"standard|curriculum|specification|\bspec\b|\bnc\b|statement|link|reference"),
    ),
    ("unit", re.compile(r"\bunits?\b|module|\btheme|strand|block")),
    ("topic", re.compile(r"topic|content|focus|subject knowledge|knowledge|concept")),
    ("lessons", re.compile(r"lesson|activit|sequence|teaching|learning|task|resources?")),
]


def field_for(header: str) -> SolField | None:
    """The scheme field a column heading names, or None."""
    text = re.sub(r"\s+", " ", header).strip().lower()
    if not text:
        return None
    if _WEEK.search(text):
        return "week"
    if _DATE.search(text):
        return "dates"
    for field, pattern in _RULES:
        if pattern.search(text):
            return field
    return None


def _columns(row: Any) -> list[SolColumn]:
    """A heading row's columns; each field is claimed by its first column only."""
    claimed: set[str] = set()
    out: list[SolColumn] = []
    for index, cell in _unique_cells(row):
        header = re.sub(r"\s+", " ", cell.text).strip()[:200]
        field = field_for(header)
        if field in claimed:
            field = None
        if field:
            claimed.add(field)
        out.append(SolColumn(index=index, header=header, field=field))
    return out


def find_week_table(doc: Any) -> SolAnalysis:
    best: tuple[int, int, int, list[SolColumn]] | None = None
    for table_index, table in enumerate(doc.tables):
        for row_index, row in enumerate(table.rows[:_HEADER_ROWS]):
            columns = _columns(row)
            matches = sum(1 for column in columns if column.field)
            if matches >= _MIN_MATCHES and (best is None or matches > best[0]):
                best = (matches, table_index, row_index, columns)
    if best is None:
        raise TemplateError(
            "We could not find a week-by-week table. Use a Word file with a table whose top row "
            "names its columns, for example Week, Unit, Objective, Lessons, Assessment."
        )
    _, table_index, row_index, columns = best
    return SolAnalysis(
        table_index=table_index, header_row=row_index, columns=columns, table_count=len(doc.tables)
    )


def analyse_sol_template(file: TemplateFile) -> SolAnalysis:
    if file.kind != "docx":
        raise TemplateError("A scheme of learning template must be a Word (.docx) file")
    return find_week_table(_open("docx", _decode(file)))


def _write(cell: Any, text: str) -> None:
    """The cell's text replaced, keeping its first paragraph and the first run's formatting."""
    paragraphs = cell.paragraphs
    for extra in paragraphs[1:]:
        extra._p.getparent().remove(extra._p)
    first = paragraphs[0]
    runs = first.runs
    for extra in runs[1:]:
        extra._r.getparent().remove(extra._r)
    run = runs[0] if runs else first.add_run()
    run.text = text  # python-docx turns "\n" into line breaks


def _key(heading: str) -> str:
    return re.sub(r"[^a-z0-9]+", " ", heading.lower()).strip()


def _own(row: SolRow, header: str) -> str:
    """The week's text under one of the teacher's own headings (#1320), matched by its words."""
    key = _key(header)
    return next((cell.text.strip() for cell in row.cells if key and _key(cell.heading) == key), "")


def _value(row: SolRow, field: SolField | None, has_dates: bool, header: str = "") -> str:
    if field is None:
        return _own(row, header)
    if field == "week" and not has_dates and row.dates:
        return f"{row.week}\n{row.dates}".strip()
    return str(getattr(row, field)).strip()


def render_sol_bytes(payload: SolRenderInput) -> bytes:
    doc = _open("docx", _decode(payload.file))
    if payload.table_index >= len(doc.tables):
        raise TemplateError("The template's week table is missing; upload it again")
    table = doc.tables[payload.table_index]
    rows = list(table.rows)
    if payload.header_row >= len(rows):
        raise TemplateError("The template's week table has changed; upload it again")
    body = rows[payload.header_row + 1 :]
    model = copy.deepcopy(body[0]._tr) if body else None
    for row in body:
        row._tr.getparent().remove(row._tr)

    has_dates = any(column.field == "dates" for column in payload.columns)
    fields = {column.index: column.field for column in payload.columns}
    headers = {column.index: column.header for column in payload.columns}
    for week in payload.rows:
        if model is not None:
            tr = copy.deepcopy(model)
            table._tbl.append(tr)
            new_row = table.rows[-1]
        else:
            new_row = table.add_row()
        for index, cell in _unique_cells(new_row):
            _write(cell, _value(week, fields.get(index), has_dates, headers.get(index, "")))

    buffer = BytesIO()
    doc.save(buffer)
    return buffer.getvalue()


def _filename(stem: str) -> str:
    clean = re.sub(r"[^A-Za-z0-9]+", "-", stem).strip("-").lower()[:70] or "scheme-of-learning"
    return f"{clean}.docx"


def render_sol_template(payload: SolRenderInput) -> ExportedFile:
    return ExportedFile(
        filename=_filename(payload.filename),
        mime=DOCX_MIME,
        content_base64=base64.b64encode(render_sol_bytes(payload)).decode("ascii"),
    )


#: The standard layout's columns and widths (cm) across a landscape page with 2 cm margins.
_STANDARD = [
    ("Week", 2.8),
    ("Unit and topic", 4.2),
    ("Objective", 4.4),
    ("Lessons", 5.3),
    ("Assessment", 3.8),
    ("Support and standards", 5.2),
]


def _standard_row(row: SolRow) -> list[str]:
    week = f"{row.week}\n{row.dates}".strip()
    unit = "\n".join(part for part in (row.unit, row.topic) if part.strip())
    extra = "\n".join(part for part in (row.support, row.standards) if part.strip())
    return [week, unit, row.objective, row.lessons, row.assessment, extra]


#: The table's width (cm) across a landscape page with 2 cm margins.
_TABLE_WIDTH = sum(width for _, width in _STANDARD)


def _teacher_table(payload: SchemeExportInput) -> tuple[list[str], list[list[str]], list[float]]:
    """The table under the teacher's own headings (#1320), the columns sharing the width."""
    has_dates = any(column.field == "dates" for column in payload.columns)
    headings = [column.heading for column in payload.columns]
    rows = [
        [_value(row, column.field, has_dates, column.heading) for column in payload.columns]
        for row in payload.rows
    ]
    widths = [_TABLE_WIDTH / len(headings)] * len(headings)
    return headings, rows, widths


def build_scheme_docx(payload: SchemeExportInput) -> bytes:
    doc = Document()
    section = doc.sections[0]
    width, height = _PAPER[payload.paper_size]
    section.orientation = WD_ORIENT.LANDSCAPE
    section.page_width, section.page_height = height, width
    for side in ("left_margin", "right_margin", "top_margin", "bottom_margin"):
        setattr(section, side, Cm(2))
    normal = doc.styles["Normal"]
    normal.font.name = "Calibri"
    normal.font.size = Pt(10)

    footer = section.footer.paragraphs[0].add_run(
        "Scheme of learning · Planned with LessonStudio · Resourceful Learning"
    )
    footer.font.size = Pt(8)
    footer.font.color.rgb = _MUTED

    title = doc.add_heading(payload.title, level=0)
    for run in title.runs:
        run.font.color.rgb = _PURPLE
    if payload.details:
        details = doc.add_paragraph().add_run(
            " · ".join(item for item in payload.details if item.strip())
        )
        details.font.color.rgb = _MUTED
    if payload.overview.strip():
        doc.add_paragraph(payload.overview.strip())
    if payload.columns:
        _table(doc, *_teacher_table(payload))
    else:
        _table(
            doc,
            [name for name, _ in _STANDARD],
            [_standard_row(row) for row in payload.rows],
            [w for _, w in _STANDARD],
        )

    buffer = BytesIO()
    doc.save(buffer)
    return buffer.getvalue()


def export_scheme(payload: SchemeExportInput) -> ExportedFile:
    return ExportedFile(
        filename=_filename(payload.title),
        mime=DOCX_MIME,
        content_base64=base64.b64encode(build_scheme_docx(payload)).decode("ascii"),
    )
