"""A saved lesson as PowerPoint slides or a PDF, beside the Word file (#1304).

The teacher picks the format while planning; *Download* asks for it. No AI call: both are built
from the saved lesson, like the Word file.

- **PDF**: the Word file of the chosen layout, read back in order (``outline``) and printed through
  WeasyPrint, so the PDF says exactly what the Word file says, section for section.
- **PowerPoint**: a 16:9 deck to teach from: a title slide, the objectives and success criteria,
  key vocabulary, one slide per timed step (teacher and pupils, the check for understanding, the
  teacher script in the speaker notes), and the exit ticket.
"""

from __future__ import annotations

import base64
import html
from io import BytesIO
from typing import Any

from pptx import Presentation
from pptx.dml.color import RGBColor as PptxColor
from pptx.util import Emu, Inches, Pt

from app.core.render.pdf import html_to_pdf
from app.tools.lesson_studio.document import DOCX_MIME, build_lesson_docx, filename_for
from app.tools.lesson_studio.outline import _outline
from app.tools.lesson_studio.schemas import ExportedFile, ExportInput, LessonPlan, OutlineBlock

PPTX_MIME = "application/vnd.openxmlformats-officedocument.presentationml.presentation"
PDF_MIME = "application/pdf"

_PURPLE = PptxColor(0x5B, 0x21, 0xB6)  # type: ignore[no-untyped-call]
_INK = PptxColor(0x1E, 0x1B, 0x4B)  # type: ignore[no-untyped-call]
_MUTED = PptxColor(0x55, 0x55, 0x66)  # type: ignore[no-untyped-call]
_PHASES = {"starter": "Starter", "main": "Main", "plenary": "Plenary"}
_DOT = chr(0x00B7)


def filename_as(payload: ExportInput, extension: str) -> str:
    """The Word file's name with the format's extension: ``ratio-2026-12-09.pdf``."""
    return filename_for(payload.meta).removesuffix(".docx") + f".{extension}"


# --- PDF ----------------------------------------------------------------------------------------

_PDF_CSS = """
@page { size: %(paper)s; margin: 2cm 2cm 2.2cm; @bottom-center { content: "%(footer)s";
  font: 8pt Calibri, Carlito, "Liberation Sans", sans-serif; color: #555566; } }
body { font: 11pt/1.45 Calibri, Carlito, "Liberation Sans", sans-serif; color: #1e1b4b; }
h1 { color: #5b21b6; font-size: 24pt; margin: 0 0 8pt; }
h2 { color: #5b21b6; font-size: 15pt; margin: 16pt 0 6pt; }
h3 { color: #5b21b6; font-size: 12.5pt; margin: 12pt 0 4pt; }
p { margin: 0 0 6pt; }
ul { margin: 0 0 6pt 16pt; padding: 0; }
table { border-collapse: collapse; width: 100%%; margin: 4pt 0 10pt; page-break-inside: auto; }
tr { page-break-inside: avoid; }
td { border: 0.75pt solid #c4b5fd; padding: 4pt 6pt; vertical-align: top; }
tr:first-child td { background: #ede9fe; font-weight: bold; }
"""


def _block_html(block: OutlineBlock) -> str:
    text = html.escape(block.text)
    if block.kind == "heading":
        level = min(3, block.level + 1)  # the title (0) is h1, sections h2, parts h3
        return f"<h{level}>{text}</h{level}>"
    if block.kind == "bullet":
        return f"<ul><li>{text}</li></ul>"
    if block.kind == "table":
        rows = "".join(
            "<tr>" + "".join(f"<td>{html.escape(cell)}</td>" for cell in row) + "</tr>"
            for row in block.rows
        )
        return f"<table>{rows}</table>"
    return f"<p>{text}</p>"


def lesson_html(payload: ExportInput) -> str:
    """The Word file of the chosen layout as one HTML page, in the same order."""
    outline = _outline("docx", build_lesson_docx(payload))
    paper = "A4" if payload.meta.paper_size == "A4" else "letter"
    footer = f"{payload.meta.title} {_DOT} Planned with LessonStudio {_DOT} Resourceful Learning"
    css = _PDF_CSS % {"paper": paper, "footer": html.escape(footer).replace('"', "'")}
    body = "".join(_block_html(block) for block in outline.blocks).replace("</ul><ul>", "")
    title = html.escape(payload.meta.title)
    return (
        '<!doctype html><html lang="en-GB"><head><meta charset="utf-8">'
        f"<title>{title}</title><style>{css}</style></head><body>{body}</body></html>"
    )


def build_lesson_pdf(payload: ExportInput) -> bytes:
    return html_to_pdf(lesson_html(payload))


# --- PowerPoint ---------------------------------------------------------------------------------

_WIDTH, _HEIGHT = Inches(13.333), Inches(7.5)


def _text_slide(prs: Any, title: str, lines: list[str], notes: str = "") -> None:
    slide = prs.slides.add_slide(prs.slide_layouts[1])
    slide.shapes.title.text = title
    for run in slide.shapes.title.text_frame.paragraphs[0].runs:
        run.font.color.rgb = _PURPLE
        run.font.bold = True
    body = slide.placeholders[1].text_frame
    body.clear()
    shown = [line for line in lines if line.strip()] or ["—"]
    for index, line in enumerate(shown):
        paragraph = body.paragraphs[0] if index == 0 else body.add_paragraph()
        paragraph.text = line.strip()
        paragraph.font.size = Pt(22 if len(shown) <= 5 else 18)
        paragraph.font.color.rgb = _INK
    if notes.strip():
        slide.notes_slide.notes_text_frame.text = notes.strip()


def _scripts(plan: LessonPlan) -> dict[str, list[str]]:
    by_phase: dict[str, list[str]] = {}
    for step in plan.teacher_script:
        by_phase.setdefault(step.phase, []).append(step.script.strip())
    return by_phase


def build_lesson_pptx(payload: ExportInput) -> bytes:
    meta, plan = payload.meta, payload.plan
    prs = Presentation()
    prs.slide_width, prs.slide_height = Emu(_WIDTH), Emu(_HEIGHT)

    cover = prs.slides.add_slide(prs.slide_layouts[0])
    cover.shapes.title.text = meta.title
    for run in cover.shapes.title.text_frame.paragraphs[0].runs:
        run.font.color.rgb = _PURPLE
        run.font.bold = True
    details = [meta.class_name, meta.subject, meta.year_group, meta.date]
    details.append(f"{meta.duration_minutes} minutes")
    cover.placeholders[1].text = f" {_DOT} ".join(part for part in details if part)
    for paragraph in cover.placeholders[1].text_frame.paragraphs:
        paragraph.font.color.rgb = _MUTED

    overview = plan.overview
    if overview.learning_objectives or overview.success_criteria:
        lines = [f"We are learning to: {item}" for item in overview.learning_objectives]
        lines += [f"Success: {item}" for item in overview.success_criteria]
        _text_slide(prs, "Today's learning", lines, overview.summary)
    if overview.key_vocabulary:
        _text_slide(prs, "Key vocabulary", overview.key_vocabulary)

    scripts = _scripts(plan)
    used: set[str] = set()
    for step in plan.sequence:
        lines = [f"Teacher: {step.teacher_does}", f"Pupils: {step.pupils_do}"]
        if step.check_for_understanding.strip():
            lines.append(f"Check: {step.check_for_understanding}")
        phase = _PHASES.get(step.phase, step.phase.title())
        notes = "" if step.phase in used else "\n\n".join(scripts.get(step.phase, []))
        used.add(step.phase)
        _text_slide(prs, f"{phase}: {step.title} ({step.minutes} min)", lines, notes)

    questions = [item.question for item in plan.assessment.questions[:6]]
    answers = "\n".join(
        f"{item.question} → {item.answer}" for item in plan.assessment.questions[:6]
    )
    if plan.assessment.exit_ticket.strip() or questions:
        lines = [plan.assessment.exit_ticket] if plan.assessment.exit_ticket.strip() else []
        _text_slide(prs, "Exit ticket", lines + questions, answers)

    buffer = BytesIO()
    prs.save(buffer)
    return buffer.getvalue()


# --- The download -------------------------------------------------------------------------------


def export_lesson(payload: ExportInput) -> ExportedFile:
    """The saved lesson in the format the teacher chose: Word, PowerPoint or PDF."""
    if payload.format == "pptx":
        data, mime, name = build_lesson_pptx(payload), PPTX_MIME, filename_as(payload, "pptx")
    elif payload.format == "pdf":
        data, mime, name = build_lesson_pdf(payload), PDF_MIME, filename_as(payload, "pdf")
    else:
        data, mime, name = build_lesson_docx(payload), DOCX_MIME, filename_for(payload.meta)
    return ExportedFile(
        filename=name, mime=mime, content_base64=base64.b64encode(data).decode("ascii")
    )
