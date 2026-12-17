"""Downloads as PowerPoint slides or PDF (#1304), beside the Word file."""

from __future__ import annotations

import base64
from io import BytesIO

import pytest
from fastapi.testclient import TestClient
from pptx import Presentation

from app.core.render.pdf import pdf_available
from app.tools.lesson_studio import formats, planner
from app.tools.lesson_studio.schemas import ExportInput, LessonPlan
from app.tools.lesson_studio.tests.test_my_lessons import meta
from app.tools.lesson_studio.tests.test_planner import HEADERS, client, plan_json

__all__ = ["client"]


def _payload(**changes: object) -> ExportInput:
    plan = planner.tidy_plan(LessonPlan.model_validate(plan_json()), 60)
    return ExportInput.model_validate(
        {
            "meta": meta().model_dump(by_alias=True),
            "plan": plan.model_dump(by_alias=True),
            **changes,
        }
    )


def _slides(data: bytes) -> list[tuple[str, str, str]]:
    deck = Presentation(BytesIO(data))
    out = []
    for slide in deck.slides:
        title = slide.shapes.title.text if slide.shapes.title is not None else ""
        body = "\n".join(
            shape.text_frame.text
            for shape in slide.shapes
            if shape.has_text_frame and shape != slide.shapes.title
        )
        notes = slide.notes_slide.notes_text_frame.text if slide.has_notes_slide else ""
        out.append((title, body, notes))
    return out


def test_the_slides_teach_the_lesson_step_by_step() -> None:
    payload = _payload(format="pptx")
    slides = _slides(formats.build_lesson_pptx(payload))
    titles = [title for title, _, _ in slides]
    assert titles[0] == "Equivalent fractions"
    assert "9X" in slides[0][1] and "60 minutes" in slides[0][1]
    assert "Today's learning" in titles
    steps = [s for s in slides if "min)" in s[0]]
    assert len(steps) == len(payload.plan.sequence)
    first = steps[0]
    assert first[0].startswith("Starter: ")
    assert "Teacher: " in first[1] and "Pupils: " in first[1]
    assert titles[-1] == "Exit ticket"
    assert "Write 3/4 another way" in slides[-1][1]


def test_the_pdf_page_says_what_the_word_file_says() -> None:
    page = formats.lesson_html(_payload(format="pdf", layout="quick-daily"))
    assert page.startswith("<!doctype html>")
    assert "<h1>Equivalent fractions</h1>" in page
    assert "size: A4" in page
    assert "Planned with LessonStudio" in page
    letter = formats.lesson_html(
        ExportInput.model_validate(
            {
                **_payload().model_dump(by_alias=True),
                "meta": meta(paperSize="Letter").model_dump(by_alias=True),
            }
        )
    )
    assert "size: letter" in letter


def test_each_format_downloads_with_its_own_name_and_type(
    client: tuple[TestClient, object],
) -> None:
    test_client, _ = client
    body = {"meta": meta().model_dump(by_alias=True), "plan": plan_json(), "format": "pptx"}
    slides = test_client.post("/tools/lesson-studio/export-lesson", headers=HEADERS, json=body)
    assert slides.status_code == 200
    assert slides.json()["filename"] == "equivalent-fractions-2026-12-09.pptx"
    assert slides.json()["mime"] == formats.PPTX_MIME
    assert _slides(base64.b64decode(slides.json()["contentBase64"]))[0][0] == "Equivalent fractions"

    wrong = test_client.post(
        "/tools/lesson-studio/export-lesson", headers=HEADERS, json={**body, "format": "odt"}
    )
    assert wrong.status_code == 422


@pytest.mark.skipif(not pdf_available(), reason="WeasyPrint needs Pango (present in the image)")
def test_the_pdf_is_a_real_pdf(client: tuple[TestClient, object]) -> None:
    test_client, _ = client
    body = {"meta": meta().model_dump(by_alias=True), "plan": plan_json(), "format": "pdf"}
    res = test_client.post("/tools/lesson-studio/export-lesson", headers=HEADERS, json=body)
    assert res.status_code == 200
    assert res.json()["filename"] == "equivalent-fractions-2026-12-09.pdf"
    assert base64.b64decode(res.json()["contentBase64"]).startswith(b"%PDF")
