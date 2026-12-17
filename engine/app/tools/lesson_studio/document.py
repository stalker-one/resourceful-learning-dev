"""A lesson as a Word file in one of the six built-in layouts (#1238, #1239 slide 33).

My Lessons' *Download* builds this from the saved lesson, with no AI call. ``LAYOUTS`` holds the
layouts: each picks and orders the sections below; ``detailed`` is the platform default. A school's
own Word or PowerPoint file is filled by ``templates.py`` instead. Pupils appear only as the codes
the lesson already uses.
"""

from __future__ import annotations

import base64
import re
from io import BytesIO
from typing import Any

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

from app.tools.lesson_studio.schemas import (
    ExportedFile,
    ExportInput,
    ExportMeta,
    LessonChunk,
    LessonPlan,
)

DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"

_PURPLE = RGBColor(0x5B, 0x21, 0xB6)
_MUTED = RGBColor(0x55, 0x55, 0x66)
_HEADER_FILL = "EDE9FE"
_PAPER = {"A4": (Cm(21.0), Cm(29.7)), "Letter": (Cm(21.59), Cm(27.94))}
_PHASES = {"starter": "Starter", "main": "Main", "plenary": "Plenary"}
_DASH = chr(0x2013)  # the en dash the planner shows between times


def filename_for(meta: ExportMeta) -> str:
    """``equivalent-fractions-2026-12-09.docx``: ASCII, no spaces, at most 80 characters."""
    stem = re.sub(r"[^A-Za-z0-9]+", "-", meta.title).strip("-").lower()[:60] or "lesson"
    return f"{stem}-{meta.date}.docx" if meta.date else f"{stem}.docx"


def _shade(cell: Any, fill: str) -> None:
    properties = cell._tc.get_or_add_tcPr()
    shading = OxmlElement("w:shd")
    shading.set(qn("w:val"), "clear")
    shading.set(qn("w:color"), "auto")
    shading.set(qn("w:fill"), fill)
    properties.append(shading)


def _heading(doc: Any, text: str, level: int = 1) -> None:
    heading = doc.add_heading(text, level=level)
    for run in heading.runs:
        run.font.color.rgb = _PURPLE


def _bullets(doc: Any, items: list[str], style: str = "List Bullet") -> None:
    for item in items:
        if item.strip():
            doc.add_paragraph(item.strip(), style=style)


def _part(phase: str, title: str) -> str:
    """ "Main: Fraction wall", or just "Starter" when the title only repeats the phase."""
    label = _PHASES.get(phase, phase)
    words = title.strip()
    return (
        label
        if not words or words.lower() in {label.lower(), phase.lower()}
        else f"{label}: {words}"
    )


def _labelled(doc: Any, label: str, text: str) -> None:
    if not text.strip():
        return
    paragraph = doc.add_paragraph()
    paragraph.add_run(f"{label}: ").bold = True
    paragraph.add_run(text.strip())


def _table(doc: Any, header: list[str], rows: list[list[str]], widths: list[float]) -> None:
    table = doc.add_table(rows=1, cols=len(header))
    table.style = "Table Grid"
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    for cell, text in zip(table.rows[0].cells, header, strict=True):
        cell.text = ""
        cell.paragraphs[0].add_run(text).bold = True
        _shade(cell, _HEADER_FILL)
    for row in rows:
        cells = table.add_row().cells
        for cell, text in zip(cells, row, strict=True):
            cell.text = text
    for row in table.rows:
        for cell, width in zip(row.cells, widths, strict=True):
            cell.width = Cm(width)


def _details(doc: Any, meta: ExportMeta) -> None:
    rows = [
        ("Class", meta.class_name),
        ("Subject", meta.subject),
        ("Year group", meta.year_group),
        ("Date", meta.date),
        ("Lesson length", f"{meta.duration_minutes} minutes"),
        ("Learning goal", meta.goal),
        ("Teacher", meta.teacher_name),
        ("School", meta.school_name),
    ]
    shown = [(label, value) for label, value in rows if value.strip()]
    table = doc.add_table(rows=0, cols=2)
    table.style = "Table Grid"
    for label, value in shown:
        cells = table.add_row().cells
        cells[0].text = ""
        cells[0].paragraphs[0].add_run(label).bold = True
        _shade(cells[0], _HEADER_FILL)
        cells[1].text = value
        cells[0].width = Cm(4)
        cells[1].width = Cm(13)


def _standards(doc: Any, meta: ExportMeta, plan: LessonPlan) -> None:
    teacher = [line for line in meta.teacher_standards.splitlines() if line.strip()]
    if not teacher and not plan.standards:
        return
    _heading(doc, "Curriculum standards")
    _bullets(doc, teacher)
    if plan.standards:
        note = doc.add_paragraph()
        run = note.add_run("AI-suggested — check against your framework")
        run.italic = True
        run.font.color.rgb = _MUTED
        _bullets(doc, [f"{s.code} {s.text}".strip() for s in plan.standards])


# --- Sections: each layout picks and orders these ---------------------------------------------


def _objectives(doc: Any, payload: ExportInput) -> None:
    if payload.plan.overview.learning_objectives:
        _heading(doc, "Learning objectives")
        _bullets(doc, payload.plan.overview.learning_objectives)


def _success(doc: Any, payload: ExportInput) -> None:
    if payload.plan.overview.success_criteria:
        _heading(doc, "Success criteria")
        _bullets(doc, payload.plan.overview.success_criteria)


def _vocabulary(doc: Any, payload: ExportInput) -> None:
    words = [v.strip() for v in payload.plan.overview.key_vocabulary if v.strip()]
    if words:
        _heading(doc, "Key vocabulary")
        doc.add_paragraph(", ".join(words))


def _builds_on(doc: Any, payload: ExportInput) -> None:
    if payload.plan.overview.prior_knowledge.strip():
        _heading(doc, "Builds on")
        doc.add_paragraph(payload.plan.overview.prior_knowledge.strip())


def _standards_section(doc: Any, payload: ExportInput) -> None:
    _standards(doc, payload.meta, payload.plan)


def _timed(payload: ExportInput) -> list[tuple[str, Any]]:
    start = 0
    rows = []
    for step in payload.plan.sequence:
        end = start + step.minutes
        rows.append((f"{start}{_DASH}{end} min", step))
        start = end
    return rows


def _sequence(doc: Any, payload: ExportInput) -> None:
    if payload.plan.sequence:
        _heading(doc, "Lesson sequence")
        rows = [
            [
                time,
                _part(step.phase, step.title),
                step.teacher_does,
                step.pupils_do,
                step.check_for_understanding,
            ]
            for time, step in _timed(payload)
        ]
        _table(doc, ["Time", "Part", "Teacher", "Pupils", "Check"], rows, [2.2, 3, 4.2, 4.2, 3.4])


def _sequence_compact(doc: Any, payload: ExportInput) -> None:
    if payload.plan.sequence:
        _heading(doc, "The lesson")
        rows = [
            [time, _part(step.phase, step.title), step.pupils_do or step.teacher_does]
            for time, step in _timed(payload)
        ]
        _table(doc, ["Time", "Part", "What happens"], rows, [2.4, 4, 10.6])


def _chunk(doc: Any, chunk: LessonChunk) -> None:
    """One timed chunk (#1302): every part of it the plan has, each on its own labelled line."""
    head = doc.add_paragraph()
    head.add_run(f"{chunk.start}{_DASH}{chunk.end} min").bold = True
    if chunk.title.strip():
        head.add_run(f"  {chunk.title.strip()}").bold = True
    _labelled(doc, "Teacher", chunk.teacher_does)
    _labelled(doc, "Pupils", chunk.pupils_do)
    _labelled(doc, "Modelling", chunk.modelling)
    if chunk.questions:
        doc.add_paragraph().add_run("Questions:").bold = True
        _bullets(
            doc,
            [
                q.question.strip()
                + (f" Expected answer: {q.expected_answer.strip()}" if q.expected_answer else "")
                for q in chunk.questions
            ],
        )
    _labelled(doc, "Check", chunk.check_for_understanding)
    if chunk.support:
        doc.add_paragraph().add_run("Support:").bold = True
        _bullets(doc, [f"{s.who.strip()}: {s.how.strip()}" for s in chunk.support])
    _labelled(doc, "Extension", chunk.extension)
    _labelled(doc, "TA", chunk.ta_guidance)
    _labelled(doc, "If pupils struggle or finish early", chunk.contingency)


def _chunks(doc: Any, payload: ExportInput) -> None:
    """The lesson chunk by chunk (#1302); lessons written before then have none to show."""
    timed = [(time, step) for time, step in _timed(payload) if step.chunks]
    if not timed:
        return
    _heading(doc, "The lesson in detail")
    for time, step in timed:
        _heading(doc, f"{_part(step.phase, step.title)} ({time})", 2)
        for chunk in step.chunks:
            _chunk(doc, chunk)


def _episodes(doc: Any, payload: ExportInput) -> None:
    if payload.plan.sequence:
        _heading(doc, "Learning episodes")
        for number, (time, step) in enumerate(_timed(payload), 1):
            _heading(doc, f"{number}. {_part(step.phase, step.title)} ({time})", 2)
            _labelled(doc, "Teacher", step.teacher_does)
            _labelled(doc, "Pupils", step.pupils_do)
            _labelled(doc, "Check", step.check_for_understanding)
            for chunk in step.chunks:
                _chunk(doc, chunk)


def _recommendations(doc: Any, payload: ExportInput) -> None:
    if payload.plan.recommendations:
        _heading(doc, "Recommendations to check")
        _bullets(doc, payload.plan.recommendations)


def _script(doc: Any, payload: ExportInput) -> None:
    if payload.plan.teacher_script:
        _heading(doc, "Teacher script")
        for script in payload.plan.teacher_script:
            _heading(doc, f"{_PHASES.get(script.phase, script.phase)} · {script.minutes} min", 2)
            doc.add_paragraph(script.script.strip())


def _activities(doc: Any, payload: ExportInput) -> None:
    if payload.plan.pupil_activities:
        _heading(doc, "Pupil activities")
        for activity in payload.plan.pupil_activities:
            _heading(doc, activity.title or "Activity", 2)
            doc.add_paragraph(activity.instructions.strip())
            _labelled(doc, "Support", activity.support)
            _labelled(doc, "Challenge", activity.challenge)


def _resources(doc: Any, payload: ExportInput) -> None:
    if payload.plan.resources:
        _heading(doc, "Resources")
        _bullets(
            doc,
            [f"{r.name} — {r.purpose}" if r.purpose else r.name for r in payload.plan.resources],
        )


def _differentiation(doc: Any, payload: ExportInput) -> None:
    value = payload.plan.differentiation
    if value.support or value.challenge or value.adaptations:
        _heading(doc, "Differentiation")
        if value.support:
            _heading(doc, "Support", 2)
            _bullets(doc, value.support)
        if value.challenge:
            _heading(doc, "Challenge", 2)
            _bullets(doc, value.challenge)
        if value.adaptations:
            _heading(doc, "Adaptations for learning needs", 2)
            _bullets(doc, [f"{a.need}: {a.adaptation}" for a in value.adaptations])


def _adaptive(doc: Any, payload: ExportInput) -> None:
    """Adaptive Teaching Plan: needs first, as a table, then support and challenge."""
    value = payload.plan.differentiation
    if value.adaptations:
        _heading(doc, "Knowing the learners")
        _table(
            doc,
            ["Learning need", "How the lesson adapts"],
            [[a.need, a.adaptation] for a in value.adaptations],
            [5, 12],
        )
    if value.support:
        _heading(doc, "Support")
        _bullets(doc, value.support)
    if value.challenge:
        _heading(doc, "Challenge")
        _bullets(doc, value.challenge)


def _assessment(doc: Any, payload: ExportInput) -> None:
    assessment = payload.plan.assessment
    if assessment.questions or assessment.misconceptions or assessment.exit_ticket.strip():
        _heading(doc, "Assessment")
        for question in assessment.questions:
            paragraph = doc.add_paragraph(question.question.strip(), style="List Number")
            answer = paragraph.add_run(f"  Answer: {question.answer.strip()}")
            answer.italic = True
            answer.font.color.rgb = _MUTED
        _misconceptions(doc, payload)
        _labelled(doc, "Exit ticket", assessment.exit_ticket)


def _misconceptions(doc: Any, payload: ExportInput) -> None:
    items = payload.plan.assessment.misconceptions
    if items:
        _heading(doc, "Misconceptions to watch for", 2)
        _bullets(doc, [f"{m.misconception} — {m.correction}" for m in items])


def _exit_ticket(doc: Any, payload: ExportInput) -> None:
    if payload.plan.assessment.exit_ticket.strip():
        _heading(doc, "Exit ticket")
        doc.add_paragraph(payload.plan.assessment.exit_ticket.strip())


def _big_question(doc: Any, payload: ExportInput) -> None:
    question = payload.meta.goal.strip() or payload.plan.overview.summary.strip()
    if question:
        _heading(doc, "Enquiry question")
        doc.add_paragraph(question).runs[0].bold = True


def _discussion(doc: Any, payload: ExportInput) -> None:
    questions = payload.plan.assessment.questions
    if questions:
        _heading(doc, "Discussion prompts")
        for question in questions:
            doc.add_paragraph(question.question.strip(), style="List Number")
        _heading(doc, "Notes for the teacher", 2)
        _bullets(doc, [f"{q.question.strip()} — {q.answer.strip()}" for q in questions])
    _misconceptions(doc, payload)


def _write_space(doc: Any, title: str, prompts: list[str]) -> None:
    _heading(doc, title)
    table = doc.add_table(rows=0, cols=2)
    table.style = "Table Grid"
    for prompt in prompts:
        cells = table.add_row().cells
        cells[0].text = ""
        cells[0].paragraphs[0].add_run(prompt).bold = True
        _shade(cells[0], _HEADER_FILL)
        cells[1].text = "\n\n"
        cells[0].width = Cm(5)
        cells[1].width = Cm(12)


def _mentoring(doc: Any, payload: ExportInput) -> None:
    _write_space(
        doc,
        "Planning and mentoring",
        ["Why this sequence?", "What went well", "Even better if", "Mentor feedback", "Next steps"],
    )


def _next_steps(doc: Any, payload: ExportInput) -> None:
    _write_space(doc, "Across the sequence", ["Where this lesson leads", "Notes for next lesson"])


Builder = Any
LAYOUTS: dict[str, tuple[str, list[Builder]]] = {
    "quick-daily": (
        "Quick Daily Plan",
        [
            _objectives,
            _success,
            _sequence_compact,
            _chunks,
            _resources,
            _exit_ticket,
            _recommendations,
        ],
    ),
    "detailed": (
        "Detailed Teaching Plan",
        [
            _objectives,
            _success,
            _vocabulary,
            _builds_on,
            _standards_section,
            _sequence,
            _chunks,
            _script,
            _activities,
            _resources,
            _differentiation,
            _assessment,
            _recommendations,
        ],
    ),
    "guided-mentoring": (
        "Guided Planning & Mentoring",
        [
            _objectives,
            _success,
            _builds_on,
            _standards_section,
            _sequence,
            _chunks,
            _script,
            _activities,
            _differentiation,
            _assessment,
            _mentoring,
            _recommendations,
        ],
    ),
    "adaptive": (
        "Adaptive Teaching Plan",
        [
            _objectives,
            _success,
            _builds_on,
            _adaptive,
            _sequence,
            _chunks,
            _activities,
            _resources,
            _assessment,
            _recommendations,
        ],
    ),
    "enquiry-discussion": (
        "Practical, Enquiry & Discussion",
        [
            _big_question,
            _objectives,
            _vocabulary,
            _sequence,
            _chunks,
            _activities,
            _discussion,
            _resources,
            _exit_ticket,
            _recommendations,
        ],
    ),
    "lesson-sequence": (
        "Lesson Sequence Plan",
        [
            _objectives,
            _builds_on,
            _standards_section,
            _episodes,
            _assessment,
            _next_steps,
            _recommendations,
        ],
    ),
}


def build_lesson_docx(payload: ExportInput) -> bytes:
    meta, plan = payload.meta, payload.plan
    layout_name, sections = LAYOUTS.get(payload.layout, LAYOUTS["detailed"])
    doc = Document()
    section = doc.sections[0]
    section.page_width, section.page_height = _PAPER[meta.paper_size]
    for side in ("left_margin", "right_margin", "top_margin", "bottom_margin"):
        setattr(section, side, Cm(2))
    normal = doc.styles["Normal"]
    normal.font.name = "Calibri"
    normal.font.size = Pt(11)

    footer = section.footer.paragraphs[0]
    footer_run = footer.add_run(f"{layout_name} · Planned with LessonStudio · Resourceful Learning")
    footer_run.font.size = Pt(8)
    footer_run.font.color.rgb = _MUTED

    title = doc.add_heading(meta.title, level=0)
    for run in title.runs:
        run.font.color.rgb = _PURPLE
    if plan.overview.summary.strip() and payload.layout != "quick-daily":
        doc.add_paragraph(plan.overview.summary.strip())
    _details(doc, meta)
    for build in sections:
        build(doc, payload)

    buffer = BytesIO()
    doc.save(buffer)
    return buffer.getvalue()


def export_lesson(payload: ExportInput) -> ExportedFile:
    return ExportedFile(
        filename=filename_for(payload.meta),
        mime=DOCX_MIME,
        content_base64=base64.b64encode(build_lesson_docx(payload)).decode("ascii"),
    )
