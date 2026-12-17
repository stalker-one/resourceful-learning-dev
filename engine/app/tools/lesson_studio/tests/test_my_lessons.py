"""``lesson-studio`` My Lessons (#1238): adapt for another class, and the Word download."""

from __future__ import annotations

import asyncio
import base64
from io import BytesIO
from typing import Any

from docx import Document
from fastapi.testclient import TestClient

from app.core.llm import FakeProvider, LlmService
from app.tools.lesson_studio import document, planner, prompts
from app.tools.lesson_studio.schemas import (
    AdaptInput,
    ExportInput,
    ExportMeta,
    LessonContext,
    LessonPlan,
)
from app.tools.lesson_studio.tests.test_planner import CONTEXT, HEADERS, client, plan_json

__all__ = ["client"]

DASH = chr(0x2013)

TARGET: dict[str, Any] = {
    **CONTEXT,
    "className": "8Y",
    "yearGroup": "Year 8",
    "attainment": "working towards",
    "needs": ["Dyslexia"],
    "supportGroups": [{"name": "Reading support", "strategy": "Coloured overlays"}],
    "durationMinutes": 50,
}


def meta(**changes: Any) -> ExportMeta:
    base: dict[str, Any] = {
        "title": "Equivalent fractions",
        "className": "9X",
        "subject": "Mathematics",
        "yearGroup": "Year 9",
        "date": "2026-12-09",
        "durationMinutes": 60,
        "goal": "Find equivalent fractions",
        "teacherStandards": "KS3 Number 4",
    }
    return ExportMeta.model_validate({**base, **changes})


def text_of(data: bytes) -> str:
    doc = Document(BytesIO(data))
    parts = [p.text for p in doc.paragraphs]
    for table in doc.tables:
        parts.extend(cell.text for row in table.rows for cell in row.cells)
    return "\n".join(parts)


def test_adapting_replans_for_the_target_class_and_fits_its_length() -> None:
    provider = FakeProvider().queue_json(plan_json(minutes=(10, 40, 10), title="Fractions, 8Y"))
    payload = AdaptInput(
        context=LessonContext.model_validate(TARGET),
        goal="Find equivalent fractions",
        plan=LessonPlan.model_validate(plan_json()),
        source_class="9X",
    )
    result = asyncio.run(planner.adapt_lesson(LlmService(provider), payload))
    assert result.overview.title == "Fractions, 8Y"
    assert sum(s.minutes for s in result.sequence) == 50

    prompt = prompts.adapt_prompt(payload)
    assert "8Y" in prompt and "Dyslexia" in prompt and "Coloured overlays" in prompt
    assert "AS PLANNED FOR 9X" in prompt
    assert '"exitTicket":"Write 3/4 another way"' in prompt


def test_the_word_file_holds_the_whole_lesson() -> None:
    plan = planner.tidy_plan(LessonPlan.model_validate(plan_json()), 60)
    data = document.build_lesson_docx(ExportInput(meta=meta(), plan=plan))
    text = text_of(data)
    for expected in (
        "Equivalent fractions",
        "9X",
        "Find equivalent fractions",
        "Learning objectives",
        "I can scale a fraction",
        "numerator, denominator",
        f"0{DASH}5 min",
        f"50{DASH}60 min",
        "Teacher script",
        "Good morning",
        "Complete the table",
        "Mini whiteboards — Checks",
        "EAL: Sentence starters",
        "1/2 = ?/4",
        "Answer: 2",
        "Add tops — Multiply both",
        "Write 3/4 another way",
        "KS3 Number 4",
        "AI-suggested — check against your framework",
    ):
        assert expected in text, expected
    doc = Document(BytesIO(data))
    assert "LessonStudio" in doc.sections[0].footer.paragraphs[0].text
    assert round(doc.sections[0].page_height.cm, 1) == 29.7


def test_part_labels_do_not_repeat_the_phase() -> None:
    assert document._part("starter", "Starter") == "Starter"
    assert document._part("main", "Main activities") == "Main: Main activities"
    assert document._part("plenary", "") == "Plenary"


def test_letter_paper_and_safe_file_names() -> None:
    plan = LessonPlan.model_validate(plan_json())
    data = document.build_lesson_docx(ExportInput(meta=meta(paperSize="Letter"), plan=plan))
    assert round(Document(BytesIO(data)).sections[0].page_height.cm, 2) == 27.94
    assert document.filename_for(meta(title="Fractions: ½ & ¾!")) == "fractions-2026-12-09.docx"
    assert document.filename_for(meta(title="???", date="")) == "lesson.docx"


def test_my_lessons_routes(client: tuple[TestClient, FakeProvider]) -> None:
    test_client, provider = client
    provider.queue_json(plan_json(title="Adapted"))
    adapted = test_client.post(
        "/tools/lesson-studio/adapt-lesson",
        headers=HEADERS,
        json={"context": TARGET, "goal": "Find equivalent fractions", "plan": plan_json()},
    )
    assert adapted.status_code == 200
    assert adapted.json()["overview"]["title"] == "Adapted"

    exported = test_client.post(
        "/tools/lesson-studio/export-lesson",
        headers=HEADERS,
        json={"meta": meta().model_dump(by_alias=True), "plan": plan_json()},
    )
    assert exported.status_code == 200
    body = exported.json()
    assert body["filename"] == "equivalent-fractions-2026-12-09.docx"
    assert body["mime"] == document.DOCX_MIME
    assert "Learning objectives" in text_of(base64.b64decode(body["contentBase64"]))
