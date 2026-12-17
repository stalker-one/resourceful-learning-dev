"""Schemes of learning as Word files (#1267): a school's SOL template, and the standard layout."""

from __future__ import annotations

import base64
from io import BytesIO
from typing import Any

import pytest
from docx import Document
from fastapi.testclient import TestClient

from app.tools.lesson_studio import sol
from app.tools.lesson_studio.schemas import SchemeExportInput, SolRenderInput, SolRow, TemplateFile
from app.tools.lesson_studio.templates import TemplateError
from app.tools.lesson_studio.tests.test_planner import HEADERS, client

__all__ = ["client"]


def sol_template(
    headers: list[str], *, intro_table: bool = True, example_row: bool = True
) -> bytes:
    """A school's SOL: a details table first, then the week table with an example row."""
    doc = Document()
    doc.add_heading("Year 9 Science: Scheme of Learning", level=1)
    if intro_table:
        details = doc.add_table(rows=2, cols=2)
        details.cell(0, 0).text = "Subject leader"
        details.cell(1, 0).text = "Department"
    table = doc.add_table(rows=1, cols=len(headers))
    for cell, text in zip(table.rows[0].cells, headers, strict=True):
        cell.text = ""
        cell.paragraphs[0].add_run(text).bold = True
    if example_row:
        cells = table.add_row().cells
        for cell in cells:
            run = cell.paragraphs[0].add_run("Write here")
            run.italic = True
        table.add_row()
    buffer = BytesIO()
    doc.save(buffer)
    return buffer.getvalue()


def file_of(data: bytes, kind: str = "docx") -> TemplateFile:
    return TemplateFile.model_validate(
        {"kind": kind, "filename": "sol.docx", "contentBase64": base64.b64encode(data).decode()}
    )


HEADERS_ROW = [
    "Week / dates",
    "Unit",
    "Topic",
    "Learning objective",
    "Key lessons",
    "Assessment opportunities",
    "SEND & support",
    "NC links",
    "Notes",
]

ROWS = [
    SolRow(
        week="Week 1",
        dates="7 Dec \u2013 11 Dec",
        unit="Cells",
        topic="Microscopy",
        objective="Use a microscope",
        lessons="1. Parts\n2. Slides",
        assessment="Exit quiz",
        support="Word bank",
        standards="KS3 Biology",
    ),
    SolRow(
        week="Week 2",
        dates="14 Dec \u2013 18 Dec",
        unit="Cells",
        topic="Diffusion",
        objective="Explain diffusion",
        lessons="1. Model it",
        assessment="Mini test",
        support="",
        standards="",
    ),
]


@pytest.mark.parametrize(
    ("header", "field"),
    [
        ("Week", "week"),
        ("Wk", "week"),
        ("W/C", "dates"),
        ("Week commencing", "week"),
        ("Dates", "dates"),
        ("Unit / theme", "unit"),
        ("Topic", "topic"),
        ("Content", "topic"),
        ("Lesson objectives", "objective"),
        ("Learning intentions", "objective"),
        ("Lessons", "lessons"),
        ("Teaching activities", "lessons"),
        ("Assessment", "assessment"),
        ("AfL", "assessment"),
        ("Differentiation", "support"),
        ("SEND / EAL", "support"),
        ("Curriculum standards", "standards"),
        ("NC reference", "standards"),
        ("Notes", None),
        ("", None),
    ],
)
def test_headings_match_scheme_fields(header: str, field: str | None) -> None:
    assert sol.field_for(header) == field


def test_finds_the_week_table_after_other_tables_and_claims_each_field_once() -> None:
    found = sol.analyse_sol_template(file_of(sol_template([*HEADERS_ROW, "Lesson ideas"])))
    assert (found.table_index, found.header_row, found.table_count) == (1, 0, 2)
    assert [column.field for column in found.columns] == [
        "week",
        "unit",
        "topic",
        "objective",
        "lessons",
        "assessment",
        "support",
        "standards",
        None,
        None,
    ]
    assert found.columns[0].header == "Week / dates"


def test_refuses_a_file_without_a_week_table_or_not_word() -> None:
    with pytest.raises(TemplateError, match="week-by-week table"):
        sol.analyse_sol_template(file_of(sol_template(["Name", "Notes"], intro_table=False)))
    with pytest.raises(TemplateError, match="Word"):
        sol.analyse_sol_template(file_of(b"PK....", kind="pptx"))


def _cells(data: bytes, table: int = 1) -> list[list[str]]:
    doc = Document(BytesIO(data))
    return [[cell.text for cell in row.cells] for row in doc.tables[table].rows]


def test_writes_one_row_per_week_into_the_school_table_in_its_own_formatting() -> None:
    data = sol_template(HEADERS_ROW)
    found = sol.analyse_sol_template(file_of(data))
    filled = sol.render_sol_bytes(
        SolRenderInput(
            file=file_of(data),
            table_index=found.table_index,
            header_row=found.header_row,
            columns=found.columns,
            rows=ROWS,
        )
    )
    rows = _cells(filled)
    assert rows[0] == HEADERS_ROW
    assert len(rows) == 3  # the heading, then one row per week: the example rows are gone
    # No dates column: the week column carries the dates; an unmatched column is left empty.
    assert rows[1] == [
        "Week 1\n7 Dec \u2013 11 Dec",
        "Cells",
        "Microscopy",
        "Use a microscope",
        "1. Parts\n2. Slides",
        "Exit quiz",
        "Word bank",
        "KS3 Biology",
        "",
    ]
    assert rows[2][3] == "Explain diffusion"
    # The school's formatting (the example row's italics) is kept; the details table is untouched.
    assert Document(BytesIO(filled)).tables[1].rows[1].cells[1].paragraphs[0].runs[0].italic is True
    assert _cells(filled, 0)[0][0] == "Subject leader"


def test_a_table_with_only_headings_still_gets_its_rows() -> None:
    data = sol_template(["Week", "Dates", "Objective"], intro_table=False, example_row=False)
    found = sol.analyse_sol_template(file_of(data))
    filled = sol.render_sol_bytes(
        SolRenderInput(
            file=file_of(data), table_index=0, header_row=0, columns=found.columns, rows=ROWS
        )
    )
    assert _cells(filled, 0)[1:] == [
        ["Week 1", "7 Dec \u2013 11 Dec", "Use a microscope"],
        ["Week 2", "14 Dec \u2013 18 Dec", "Explain diffusion"],
    ]


def test_own_columns_are_filled_by_heading_in_the_school_table_and_the_standard_one() -> None:
    """#1320: a heading of the teacher's own is filled from the week's cell of that name."""
    headers = ["Week", "Task", "Learning/Skills focus", "School focus", "Going for Gold"]
    data = sol_template(headers, intro_table=False, example_row=False)
    found = sol.analyse_sol_template(file_of(data))
    columns = [
        column.model_copy(update={"field": None}) if column.header == "Task" else column
        for column in found.columns
    ]
    rows = [
        SolRow.model_validate(
            {
                **row.model_dump(),
                "cells": [
                    {"heading": "Task", "text": f"Task {n}"},
                    {"heading": "school  FOCUS", "text": "Resilience"},
                    {"heading": "Going for Gold", "text": "Own photographs"},
                ],
            }
        )
        for n, row in enumerate(ROWS, 1)
    ]
    filled = sol.render_sol_bytes(
        SolRenderInput(file=file_of(data), table_index=0, header_row=0, columns=columns, rows=rows)
    )
    assert _cells(filled, 0)[1] == [
        "Week 1\n7 Dec \u2013 11 Dec",
        "Task 1",
        "Microscopy",
        "Resilience",
        "Own photographs",
    ]

    payload = SchemeExportInput.model_validate(
        {
            "title": "Architecture",
            "rows": [row.model_dump(by_alias=True) for row in rows],
            "columns": [
                {"heading": "Week", "field": "week"},
                {"heading": "Task", "field": None},
                {"heading": "Going for Gold", "field": None},
            ],
        }
    )
    table = Document(BytesIO(sol.build_scheme_docx(payload))).tables[0]
    assert [cell.text for cell in table.rows[0].cells] == ["Week", "Task", "Going for Gold"]
    assert [cell.text for cell in table.rows[2].cells] == [
        "Week 2\n14 Dec \u2013 18 Dec",
        "Task 2",
        "Own photographs",
    ]


def test_the_standard_layout_is_landscape_with_a_row_per_week() -> None:
    payload = SchemeExportInput(
        title="Cells: Year 9",
        details=["9X Science", "Year 9", "2 weeks"],
        overview="A short unit.",
        rows=ROWS,
    )
    doc = Document(BytesIO(sol.build_scheme_docx(payload)))
    section = doc.sections[0]
    assert section.page_width > section.page_height
    text = "\n".join(p.text for p in doc.paragraphs)
    assert (
        "Cells: Year 9" in text
        and "9X Science · Year 9 · 2 weeks" in text
        and "A short unit." in text
    )
    rows = [[cell.text for cell in row.cells] for row in doc.tables[0].rows]
    assert rows[0][0] == "Week" and len(rows) == 3
    assert rows[1][:2] == ["Week 1\n7 Dec \u2013 11 Dec", "Cells\nMicroscopy"]
    assert rows[1][5] == "Word bank\nKS3 Biology"
    assert sol.export_scheme(payload).filename == "cells-year-9.docx"


def test_endpoints(client: tuple[TestClient, Any]) -> None:
    test_client, _ = client
    data = sol_template(HEADERS_ROW)
    body = {
        "kind": "docx",
        "filename": "sol.docx",
        "contentBase64": base64.b64encode(data).decode(),
    }
    found = test_client.post(
        "/tools/lesson-studio/analyse-sol-template", json=body, headers=HEADERS
    )
    assert found.status_code == 200
    assert found.json()["tableIndex"] == 1
    rendered = test_client.post(
        "/tools/lesson-studio/render-sol-template",
        json={
            "file": body,
            "tableIndex": 1,
            "headerRow": 0,
            "columns": found.json()["columns"],
            "rows": [ROWS[0].model_dump(by_alias=True)],
            "filename": "Cells SOL",
        },
        headers=HEADERS,
    )
    assert rendered.status_code == 200
    assert rendered.json()["filename"] == "cells-sol.docx"
    bad = test_client.post(
        "/tools/lesson-studio/analyse-sol-template",
        json={
            **body,
            "contentBase64": base64.b64encode(sol_template(["A", "B"], intro_table=False)).decode(),
        },
        headers=HEADERS,
    )
    assert bad.status_code == 422
    exported = test_client.post(
        "/tools/lesson-studio/export-scheme",
        json={"title": "Cells", "rows": [ROWS[0].model_dump(by_alias=True)]},
        headers=HEADERS,
    )
    assert exported.status_code == 200
