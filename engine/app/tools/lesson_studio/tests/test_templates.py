"""``lesson-studio`` templates (#1239): read a school's file, fill it, give the original back.

The files are built here, small and synthetic, in the shapes the supplied samples use: a Word
plan with labelled cells and guidance prompts, and a deck with an objective strip on every
slide, "5 min" timings, [placeholders] and a picture.
"""

from __future__ import annotations

import asyncio
import base64
from io import BytesIO
from typing import Any

from docx import Document
from docx.shared import Pt
from fastapi.testclient import TestClient
from pptx import Presentation
from pptx.util import Inches
from pptx.util import Pt as PptPt

from app.core.llm import FakeProvider, LlmService
from app.tools.lesson_studio import document, templates
from app.tools.lesson_studio.schemas import (
    AnalysedSlot,
    ExportInput,
    FillInput,
    RenderInput,
    SlotAnalysis,
    SlotValue,
    TemplateFile,
    TemplateReading,
)
from app.tools.lesson_studio.tests.test_my_lessons import meta, text_of
from app.tools.lesson_studio.tests.test_planner import HEADERS, client, plan_json

__all__ = ["client"]

# A 1x1 transparent PNG, the deck's "logo".
PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=="
)


def word_template() -> bytes:
    doc = Document()
    doc.add_paragraph("Our School Lesson Plan")
    table = doc.add_table(rows=3, cols=2)
    table.cell(0, 0).text = "Teacher"
    table.cell(0, 1).text = ""
    table.cell(1, 0).text = "Subject"
    table.cell(1, 1).text = "Computer Science"  # left from an old lesson
    merged = table.cell(2, 0).merge(table.cell(2, 1))
    merged.text = "Where does this lesson fit in the unit?"
    run = merged.paragraphs[0].runs[0]
    run.italic = True
    run.font.size = Pt(8)
    label = doc.add_paragraph()
    label.add_run("Date:").bold = True
    label.add_run(" 22/09/2026")
    buffer = BytesIO()
    doc.save(buffer)
    return buffer.getvalue()


def deck_template() -> bytes:
    prs = Presentation()
    blank = prs.slide_layouts[6]
    for number, heading in enumerate(["Lesson opener", "We do", "You do"], 1):
        slide = prs.slides.add_slide(blank)
        title = slide.shapes.add_textbox(Inches(0.5), Inches(0.3), Inches(8), Inches(1))
        title.text_frame.text = heading
        title.text_frame.paragraphs[0].runs[0].font.size = PptPt(32)
        timing = slide.shapes.add_textbox(Inches(8.5), Inches(0.3), Inches(1), Inches(0.5))
        timing.text_frame.text = "5 min"
        body = slide.shapes.add_textbox(Inches(0.5), Inches(1.5), Inches(8), Inches(3))
        body.text_frame.text = f"[Task for slide {number} goes here]"
        strip = slide.shapes.add_textbox(Inches(0.5), Inches(6.5), Inches(8), Inches(0.5))
        strip.text_frame.text = "Lesson Objective(s): I can [carried from slide 1]"
        slide.shapes.add_picture(BytesIO(PNG), Inches(9), Inches(6.5), Inches(0.5), Inches(0.5))
    buffer = BytesIO()
    prs.save(buffer)
    return buffer.getvalue()


def file_of(kind: str, data: bytes) -> TemplateFile:
    return TemplateFile(
        kind=kind, filename=f"t.{kind}", content_base64=base64.b64encode(data).decode()
    )


def analysed(kind: str, data: bytes, reading: dict[str, Any]) -> list[AnalysedSlot]:
    slots, count = templates.read_slots(kind, data)  # type: ignore[arg-type]
    result = templates.merge_reading(
        kind,  # type: ignore[arg-type]
        slots,
        TemplateReading.model_validate(reading),
        count,
    )
    return result.slots


# --- Reading ---------------------------------------------------------------------------------


def test_word_slots_are_paragraphs_and_each_cell_once() -> None:
    slots, count = templates.read_slots("docx", word_template())
    by_id = {slot.id: slot for slot in slots}
    assert count == 0
    assert by_id["p0"].original == "Our School Lesson Plan"
    assert by_id["t0r0c1"].context == "left: Teacher"
    assert by_id["t0r1c1"].original == "Computer Science"
    # The merged guidance row is one slot, not one per grid column.
    merged = [s for s in slots if s.original.startswith("Where does")]
    assert [s.id for s in merged] == ["t0r2c0"]
    assert by_id["t0r2c0"].max_chars == 1200


def test_deck_slots_group_the_repeated_strip_but_not_timings() -> None:
    slots, count = templates.read_slots("pptx", deck_template())
    assert count == 3
    strips = [s for s in slots if s.original.startswith("Lesson Objective")]
    assert len(strips) == 3 and len({s.group for s in strips}) == 1 and strips[0].group
    timings = [s for s in slots if s.original == "5 min"]
    assert len(timings) == 3 and all(not s.group for s in timings)
    assert 'slide "Lesson opener"' in strips[0].context
    lines = templates._prompt_lines(slots)
    assert sum("Lesson Objective" in line for line in lines) == 1
    assert any("repeats on 3 slides" in line for line in lines)


def test_unreadable_files_are_refused() -> None:
    bad = TemplateFile(kind="docx", content_base64=base64.b64encode(b"not a zip file").decode())
    try:
        templates.render_bytes(RenderInput(file=bad, slots=[AnalysedSlot(id="p0", location="")]))
    except templates.TemplateError as error:
        assert error.status_code == 422
    else:  # pragma: no cover
        raise AssertionError("expected TemplateError")


# --- Analysing (prompt 1) --------------------------------------------------------------------


def test_the_reading_is_laid_over_every_slot_with_the_rules() -> None:
    slots = analysed(
        "pptx",
        deck_template(),
        {
            "slots": [
                {
                    "id": "s1:4:p0",
                    "role": "field",
                    "field": "independent_practice",
                    "mode": "append",
                },
                {"id": "s2:2:p0", "role": "clear", "field": "other", "label": "We do"},
                {"id": "s3:2:p0", "role": "clear", "field": "lesson_title", "label": "You do"},
            ],
            "summary": "A blank deck.",
            "sections": ["Opener", "We do"],
            "repeatableSlides": [2, 9],
        },
    )
    by_id = {slot.id: slot for slot in slots}
    assert by_id["s1:4:p0"].mode == "replace"  # a [placeholder] is never kept above the text
    assert by_id["s2:2:p0"].role == "clear"  # topic text no field fits
    assert by_id["s3:2:p0"].role == "field"  # a lesson detail is written, never emptied
    # Rules the model missed: every "5 min" is a timing, every [placeholder] a field.
    assert all(s.field == "timing" and s.role == "field" for s in slots if s.original == "5 min")
    strip = by_id["s3:5:p0"]
    assert (strip.role, strip.field, strip.mode, strip.needs_confirmation) == (
        "field",
        "learning_objectives",
        "inline",
        True,
    )
    assert by_id["s1:2:p0"].role == "fixed"


def test_analyse_sends_each_slot_once_and_keeps_only_real_slides() -> None:
    provider = FakeProvider().queue_json(
        {
            "slots": [{"id": "t0r0c1", "role": "field", "field": "teacher", "label": "Teacher"}],
            "summary": "A plan.",
            "sections": ["Details"],
            "repeatableSlides": [1],
        }
    )
    result = asyncio.run(
        templates.analyse_template(LlmService(provider), file_of("docx", word_template()))
    )
    prompt = provider.calls[0].messages[-1].content
    assert "t0r0c1 | Table 1, row 1, cell 2 | left: Teacher | (empty)" in prompt
    assert result.repeatable_slides == []  # Word has no slides
    teacher = next(s for s in result.slots if s.id == "t0r0c1")
    assert (teacher.role, teacher.field) == ("field", "teacher")


# --- Filling (prompt 2) ----------------------------------------------------------------------


def fill_input(slots: list[AnalysedSlot], **meta_changes: Any) -> FillInput:
    plan = plan_json()
    plan["standards"] = [{"code": "8.NS.1", "text": "Know rational numbers"}]
    return FillInput.model_validate(
        {
            "kind": "pptx",
            "slots": [s.model_dump(by_alias=True) for s in slots],
            "repeatableSlides": [2],
            "plan": plan,
            "meta": meta(**meta_changes).model_dump(by_alias=True),
        }
    )


def deck_slots() -> list[AnalysedSlot]:
    return analysed(
        "pptx",
        deck_template(),
        {
            "slots": [
                {"id": "s1:2:p0", "role": "field", "field": "lesson_title", "label": "Title"},
                {"id": "s1:4:p0", "role": "field", "field": "starter", "label": "Task"},
                {"id": "s2:4:p0", "role": "field", "field": "guided_practice", "label": "We do"},
                {"id": "s3:4:p0", "role": "field", "field": "standards", "label": "Standards"},
            ]
        },
    )


def test_details_and_standards_come_from_code_and_the_rest_from_the_model() -> None:
    slots = deck_slots()
    provider = FakeProvider().queue_json(
        {
            "values": [
                {"id": "s1:4:p0", "text": "Recall halves. See formative.com/abc " + "x" * 400},
                {"id": "s2:4:p0", "text": "Model 1/2 = 2/4"},
                {"id": "s1:3:p0", "text": "8 min"},
                {"id": "s1:5:p0", "text": "I can find equivalent fractions"},
                {"id": "s1:2:p0", "text": "The model must not set the title"},
            ],
            "copies": [
                {"slide": 2, "values": [{"id": "s2:4:p0", "text": "Model 3/4 = 6/8"}]},
                {"slide": 3, "values": [{"id": "s3:4:p0", "text": "not repeatable"}]},
            ],
        }
    )
    filled = asyncio.run(
        templates.fill_template(LlmService(provider), fill_input(slots, teacherStandards=""))
    )
    values = {v.id: v for v in filled.values}
    assert values["s1:2:p0"].text == "Equivalent fractions"  # the lesson's own title
    standards = values["s3:4:p0"]
    assert standards.text == "8.NS.1 Know rational numbers" and standards.ai_suggested
    # The invented link is dropped, so the box waits for the teacher.
    assert values["s1:4:p0"].text == ""
    assert any("add the link yourself" in issue for issue in filled.issues)
    assert values["s1:3:p0"].text == "8 min"
    # The strip is one group: written once, the same on every slide.
    strips = [v.text for k, v in values.items() if k.endswith(":5:p0")]
    assert strips == ["I can find equivalent fractions"] * 3
    assert filled.copies == [2]
    assert values["copy0:s2:4:p0"].text == "Model 3/4 = 6/8"
    prompt = provider.calls[0].messages[-1].content
    assert "s1:2:p0" not in prompt  # details never go to the model
    assert "REPEATABLE SLIDES: 2" in prompt


def test_teacher_standards_come_first_and_long_text_is_clipped() -> None:
    slots = deck_slots()
    provider = FakeProvider().queue_json(
        {"values": [{"id": "s2:4:p0", "text": "word " * 400}, {"id": "s1:4:p0", "text": "Go"}]}
    )
    filled = asyncio.run(
        templates.fill_template(
            LlmService(provider), fill_input(slots, teacherStandards="KS3 N4\nKS3 N5", date="")
        )
    )
    values = {v.id: v for v in filled.values}
    assert values["s3:4:p0"].text == "KS3 N4\nKS3 N5" and not values["s3:4:p0"].ai_suggested
    limit = next(s.max_chars for s in slots if s.id == "s2:4:p0")
    assert len(values["s2:4:p0"].text) <= limit and values["s2:4:p0"].text.endswith(chr(0x2026))
    assert any("shortened to fit" in issue for issue in filled.issues)


def plan_template() -> bytes:
    """A Word plan with one objectives box, two criteria lines, a key words box and a sequence."""
    doc = Document()
    table = doc.add_table(rows=5, cols=2)
    for row, label in enumerate(["Objectives", "Success criteria", "", "Key words", "Sequence"]):
        table.cell(row, 0).text = label
    buffer = BytesIO()
    doc.save(buffer)
    return buffer.getvalue()


def test_a_word_plan_gets_every_overview_item_and_room_for_the_lesson() -> None:
    """#1317: the overview's lists are written by code, in full; Word boxes are not cut short."""
    data = plan_template()
    slots = analysed(
        "docx",
        data,
        {
            "slots": [
                {"id": "t0r0c1", "role": "field", "field": "learning_objectives"},
                {"id": "t0r1c1", "role": "field", "field": "success_criteria"},
                {"id": "t0r2c1", "role": "field", "field": "success_criteria"},
                {"id": "t0r3c1", "role": "field", "field": "key_vocabulary"},
                {"id": "t0r4c1", "role": "field", "field": "main_activity"},
            ]
        },
    )
    payload = fill_input(slots).model_copy(update={"kind": "docx"})
    overview = payload.plan.overview
    overview.learning_objectives = ["Find equivalent fractions", "Explain why they are equal"]
    overview.success_criteria = ["I can scale a fraction", "I can simplify", "I can explain"]
    sequence = "\n".join(f"{n * 5}-{n * 5 + 5} min: step {n}. " + "y" * 90 for n in range(14))
    provider = FakeProvider().queue_json(
        {
            "values": [
                {"id": "t0r0c1", "text": "Only one objective"},
                {"id": "t0r4c1", "text": sequence},
            ]
        }
    )
    filled = asyncio.run(templates.fill_template(LlmService(provider), payload))
    values = {v.id: v.text for v in filled.values}
    assert values["t0r0c1"] == "Find equivalent fractions\nExplain why they are equal"
    assert values["t0r1c1"] == "I can scale a fraction"
    assert values["t0r2c1"] == "I can simplify\nI can explain"
    assert values["t0r3c1"] == "numerator\ndenominator"
    # Over 1,200 characters: a Word cell grows, so the whole sequence is kept.
    assert len(sequence) > 1200 and values["t0r4c1"] == sequence
    assert not any("shortened" in issue for issue in filled.issues)
    prompt = provider.calls[0].messages[-1].content
    assert "t0r0c1" not in prompt and "t0r3c1" not in prompt  # written by code, not the model
    assert "t0r4c1 | main_activity" in prompt and "| 4000 |" in prompt
    rendered = templates.render_bytes(
        RenderInput(file=file_of("docx", data), slots=slots, values=filled.values)
    )
    cell = Document(BytesIO(rendered)).tables[0].cell(4, 1).text
    assert cell == sequence


def test_slides_keep_the_ai_choice_for_the_overview() -> None:
    slots = deck_slots()
    payload = fill_input(slots)
    assert templates.overview_values(payload, [s for s in slots if s.role == "field"]) == {}


# --- Rendering into the original -------------------------------------------------------------


def test_word_values_keep_labels_guidance_and_formatting() -> None:
    data = word_template()
    slots = analysed(
        "docx",
        data,
        {
            "slots": [
                {"id": "t0r0c1", "role": "field", "field": "teacher"},
                {"id": "t0r1c1", "role": "field", "field": "subject"},
                {"id": "t0r2c0", "role": "field", "field": "prior_learning", "mode": "append"},
                {"id": "p1", "role": "field", "field": "date", "mode": "inline"},
            ]
        },
    )
    output = templates.render_bytes(
        RenderInput(
            file=file_of("docx", data),
            slots=slots,
            values=[
                SlotValue(id="t0r0c1", text="Jordan Patel"),
                SlotValue(id="t0r1c1", text="Mathematics"),
                SlotValue(id="t0r2c0", text="Builds on halves.\nLeads to ratio."),
                SlotValue(id="p1", text="9 December 2026"),
                SlotValue(id="p0", text="fixed text is never written"),
            ],
        )
    )
    doc = Document(BytesIO(output))
    table = doc.tables[0]
    assert table.cell(0, 1).text == "Jordan Patel"
    assert table.cell(1, 1).text == "Mathematics"
    guidance = [p.text for p in table.cell(2, 0).paragraphs]
    assert guidance == [
        "Where does this lesson fit in the unit?",
        "Builds on halves.",
        "Leads to ratio.",
    ]
    assert doc.paragraphs[0].text == "Our School Lesson Plan"
    date = doc.paragraphs[1]
    assert date.text == "Date: 9 December 2026"
    assert date.runs[0].bold


def test_deck_values_fill_shapes_and_copies_follow_their_slide() -> None:
    data = deck_template()
    slots = deck_slots()
    values = [
        SlotValue(id="s1:4:p0", text="Recall halves\nThen quarters"),
        SlotValue(id="s2:4:p0", text="Model 1/2 = 2/4"),
        SlotValue(id="copy0:s2:4:p0", text="Model 3/4 = 6/8"),
        SlotValue(id="copy1:s2:4:p0", text="Model 2/3 = 4/6"),
    ] + [SlotValue(id=f"s{n}:5:p0", text="Lesson Objective(s): I can scale") for n in (1, 2, 3)]
    output = templates.render_bytes(
        RenderInput(file=file_of("pptx", data), slots=slots, values=values, copies=[2, 2])
    )
    prs = Presentation(BytesIO(output))
    texts = [[s.text_frame.text for s in slide.shapes if s.has_text_frame] for slide in prs.slides]
    assert len(texts) == 5
    assert texts[0][2] == "Recall halves\nThen quarters"
    assert [t[0] for t in texts] == ["Lesson opener", "We do", "We do", "We do", "You do"]
    assert [t[2] for t in texts[1:4]] == ["Model 1/2 = 2/4", "Model 3/4 = 6/8", "Model 2/3 = 4/6"]
    # Copies keep the slide's picture and the objective strip of the group.
    assert all(any(s.shape_type == 13 for s in slide.shapes) for slide in prs.slides)
    assert texts[2][3] == "Lesson Objective(s): I can scale"
    assert texts[4][2] == "[Task for slide 3 goes here]"  # not filled: left as it was


# --- Built-in layouts ------------------------------------------------------------------------


def test_each_built_in_layout_has_its_own_shape() -> None:
    plan = plan_json()
    distinctive = {
        "quick-daily": "The lesson",
        "detailed": "Teacher script",
        "guided-mentoring": "Planning and mentoring",
        "adaptive": "Knowing the learners",
        "enquiry-discussion": "Discussion prompts",
        "lesson-sequence": "Learning episodes",
    }
    for layout, heading in distinctive.items():
        payload = ExportInput.model_validate(
            {"meta": meta().model_dump(by_alias=True), "plan": plan, "layout": layout}
        )
        text = text_of(document.build_lesson_docx(payload))
        assert heading in text, layout
        footer = Document(BytesIO(document.build_lesson_docx(payload))).sections[0].footer
        assert document.LAYOUTS[layout][0] in footer.paragraphs[0].text
    quick = text_of(
        document.build_lesson_docx(ExportInput.model_validate({"meta": meta(), "plan": plan}))
    )
    assert "Teacher script" in quick  # detailed is the default


# --- Routes ----------------------------------------------------------------------------------


def test_template_routes(client: tuple[TestClient, FakeProvider]) -> None:
    test_client, provider = client
    data = word_template()
    provider.queue_json({"slots": [{"id": "t0r0c1", "role": "field", "field": "teacher"}]})
    read = test_client.post(
        "/tools/lesson-studio/analyse-template",
        headers=HEADERS,
        json=file_of("docx", data).model_dump(by_alias=True),
    )
    assert read.status_code == 200
    slots = read.json()["slots"]
    assert any(s["id"] == "t0r0c1" and s["role"] == "field" for s in slots)

    filled = test_client.post(
        "/tools/lesson-studio/fill-template",
        headers=HEADERS,
        json={
            "kind": "docx",
            "slots": slots,
            "plan": plan_json(),
            "meta": meta(teacherName="Jordan Patel").model_dump(by_alias=True),
        },
    )
    assert filled.status_code == 200
    assert {"id": "t0r0c1", "text": "Jordan Patel", "aiSuggested": False} in filled.json()["values"]

    rendered = test_client.post(
        "/tools/lesson-studio/render-template",
        headers=HEADERS,
        json={
            "file": file_of("docx", data).model_dump(by_alias=True),
            "slots": slots,
            "values": filled.json()["values"],
            "filename": "Equivalent fractions 2026-12-09",
        },
    )
    assert rendered.status_code == 200
    body = rendered.json()
    assert body["filename"] == "equivalent-fractions-2026-12-09.docx"
    assert "Jordan Patel" in text_of(base64.b64decode(body["contentBase64"]))

    refused = test_client.post(
        "/tools/lesson-studio/analyse-template",
        headers=HEADERS,
        json={"kind": "pptx", "contentBase64": base64.b64encode(b"PK not really").decode()},
    )
    assert refused.status_code == 422
    assert refused.json()["error"]["code"] == "LESSON_STUDIO_TEMPLATE_UNREADABLE"


def test_slot_reading_schema_has_no_bounds() -> None:
    """Gemini refuses bounded nested response schemas; the reading must stay unbounded."""
    schema = str(TemplateReading.model_json_schema()) + str(SlotAnalysis.model_json_schema())
    assert "maxLength" not in schema and "maxItems" not in schema
