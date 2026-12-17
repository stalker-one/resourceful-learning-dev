"""Template previews and example plans (#1262)."""

from __future__ import annotations

import asyncio
import base64
from io import BytesIO

import pytest
from docx import Document
from fastapi.testclient import TestClient

from app.core.llm import FakeProvider, LlmService
from app.tools.lesson_studio import outline, prompts, templates
from app.tools.lesson_studio.schemas import LayoutPreviewInput, TemplateFile
from app.tools.lesson_studio.tests.test_my_lessons import meta
from app.tools.lesson_studio.tests.test_planner import HEADERS, client, plan_json
from app.tools.lesson_studio.tests.test_templates import (
    deck_slots,
    deck_template,
    file_of,
    fill_input,
    word_template,
)

__all__ = ["client"]


def example_plan() -> bytes:
    doc = Document()
    doc.add_heading("Writing our poem", level=0)
    doc.add_heading("Starter", level=1)
    doc.add_paragraph("Pupils read the model poem aloud in pairs and underline the imagery.")
    doc.add_paragraph("Ask: which line paints the clearest picture?", style="List Bullet")
    table = doc.add_table(rows=2, cols=2)
    table.cell(0, 0).text = "I do"
    table.cell(0, 1).text = "Model the first stanza, thinking aloud about word choice."
    table.cell(1, 0).text = "We do"
    table.cell(1, 1).text = ""
    buffer = BytesIO()
    doc.save(buffer)
    return buffer.getvalue()


def test_a_word_file_is_read_in_order_with_headings_bullets_and_tables() -> None:
    blocks = outline.outline_file(file_of("docx", example_plan())).blocks
    assert [(b.kind, b.level) for b in blocks[:4]] == [
        ("heading", 0),
        ("heading", 1),
        ("paragraph", 0),
        ("bullet", 0),
    ]
    assert blocks[0].text == "Writing our poem"
    table = blocks[4]
    assert table.kind == "table"
    assert table.rows == [
        ["I do", "Model the first stanza, thinking aloud about word choice."],
        ["We do", ""],
    ]


def test_a_merged_cell_is_read_once() -> None:
    blocks = outline.outline_file(file_of("docx", word_template())).blocks
    table = next(block for block in blocks if block.kind == "table")
    assert ["Where does this lesson fit in the unit?"] in table.rows


def test_a_deck_is_read_slide_by_slide() -> None:
    blocks = outline.outline_file(file_of("pptx", deck_template())).blocks
    slides = [block for block in blocks if block.kind == "slide"]
    assert [(s.level, s.text) for s in slides] == [
        (1, "Lesson opener"),
        (2, "We do"),
        (3, "You do"),
    ]
    first = blocks[: blocks.index(slides[1])]
    assert [b.text for b in first[1:]] == [
        "5 min",
        "[Task for slide 1 goes here]",
        "Lesson Objective(s): I can [carried from slide 1]",
    ]


def test_each_built_in_layout_previews_with_the_sample_lesson() -> None:
    detailed = outline.outline_layout(
        LayoutPreviewInput.model_validate(
            {"meta": meta().model_dump(by_alias=True), "plan": plan_json(), "layout": "detailed"}
        )
    ).blocks
    headings = [b.text for b in detailed if b.kind == "heading" and b.level == 1]
    assert headings[:3] == ["Learning objectives", "Success criteria", "Key vocabulary"]
    assert detailed[0].text == "Equivalent fractions"
    quick = outline.outline_layout(
        LayoutPreviewInput.model_validate(
            {"meta": meta().model_dump(by_alias=True), "plan": plan_json(), "layout": "quick-daily"}
        )
    ).blocks
    assert "Key vocabulary" not in [b.text for b in quick]


def test_the_example_is_plain_text_in_reading_order_and_clipped() -> None:
    example = outline.example_text(file_of("docx", example_plan()))
    assert example.text.splitlines()[:4] == [
        "## Writing our poem",
        "",
        "## Starter",
        "Pupils read the model poem aloud in pairs and underline the imagery.",
    ]
    assert "- Ask: which line paints the clearest picture?" in example.text
    assert "I do | Model the first stanza, thinking aloud about word choice." in example.text
    assert "We do | -" in example.text
    assert not example.truncated and example.chars == len(example.text)

    doc = Document()
    for _ in range(60):
        doc.add_paragraph("A long, detailed step of the lesson. " * 8)
    buffer = BytesIO()
    doc.save(buffer)
    long = outline.example_text(file_of("docx", buffer.getvalue()))
    assert long.truncated and len(long.text) <= outline.MAX_EXAMPLE_CHARS
    assert long.chars > outline.MAX_EXAMPLE_CHARS


def test_an_empty_example_is_refused() -> None:
    buffer = BytesIO()
    Document().save(buffer)
    with pytest.raises(templates.TemplateError):
        outline.example_text(file_of("docx", buffer.getvalue()))


def test_the_fill_prompt_carries_the_example_only_when_there_is_one() -> None:
    assert "AN EXAMPLE PLAN" not in prompts.fill_prompt("{}", "details", ["a | b"], [])
    prompt = prompts.fill_prompt("{}", "details", ["a | b"], [], "## Starter\nRead the poem.")
    assert "AN EXAMPLE PLAN THIS SCHOOL FILLED IN" in prompt
    assert "## Starter\nRead the poem." in prompt
    assert "Never copy the example's content" in prompt
    assert (
        prompt.index("THE LESSON (JSON)") < prompt.index("AN EXAMPLE") < prompt.index("THE FIELDS")
    )


def test_filling_sends_the_example_to_the_model() -> None:
    provider = FakeProvider().queue_json({"values": [], "copies": []})
    payload = fill_input(deck_slots()).model_copy(update={"example": "## Starter\nPairs read."})
    asyncio.run(templates.fill_template(LlmService(provider), payload))
    sent = provider.calls[0].messages[-1].content
    assert "## Starter\nPairs read." in sent


def test_preview_and_example_routes(client: tuple[TestClient, FakeProvider]) -> None:
    test_client, _provider = client
    preview = test_client.post(
        "/tools/lesson-studio/preview-template",
        headers=HEADERS,
        json=file_of("pptx", deck_template()).model_dump(by_alias=True),
    )
    assert preview.status_code == 200
    assert preview.json()["blocks"][0] == {
        "kind": "slide",
        "text": "Lesson opener",
        "level": 1,
        "rows": [],
    }

    layout = test_client.post(
        "/tools/lesson-studio/preview-layout",
        headers=HEADERS,
        json={"meta": meta().model_dump(by_alias=True), "plan": plan_json(), "layout": "adaptive"},
    )
    assert layout.status_code == 200
    assert any(b["text"] == "Knowing the learners" for b in layout.json()["blocks"])

    example = test_client.post(
        "/tools/lesson-studio/read-example",
        headers=HEADERS,
        json=file_of("docx", example_plan()).model_dump(by_alias=True),
    )
    assert example.status_code == 200
    assert example.json()["text"].startswith("## Writing our poem")

    refused = test_client.post(
        "/tools/lesson-studio/read-example",
        headers=HEADERS,
        json=TemplateFile(
            kind="docx", content_base64=base64.b64encode(b"PK not a file").decode()
        ).model_dump(by_alias=True),
    )
    assert refused.status_code == 422
