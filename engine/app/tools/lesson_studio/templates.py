"""School templates (#1239): read a Word or PowerPoint file, fill it, give the original back.

Three steps, each its own endpoint so the teacher can check between them:

1. ``analyse_template`` lists every piece of text in the file (a body paragraph, a table cell,
   a paragraph in a slide's shape) as a *slot*, and the model (prompt 1, slide 41) says which
   slots a new lesson fills and with what. The teacher confirms or changes that.
2. ``fill_template`` writes a saved lesson into the confirmed slots. Lesson details (title,
   class, date, teacher…) and standards are filled by code; the model (prompt 2, slide 42)
   writes the teaching content within each slot's length limit.
3. ``render_template`` puts the (teacher-checked) values into the **original** file: runs keep
   their fonts, fixed text, pictures, layouts and slides stay as the school made them, and a
   repeatable slide can be used again for another part of the lesson.

Nothing here keeps the file: the gateway stores it and sends it with each call.
"""

from __future__ import annotations

import base64
import copy
import hashlib
import json
import re
from collections.abc import Iterator
from datetime import date as Date
from io import BytesIO
from typing import Any

from docx import Document
from docx.oxml.ns import qn as wqn
from docx.text.paragraph import Paragraph as DocxParagraph
from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE_TYPE
from pptx.opc.constants import RELATIONSHIP_TYPE as RT
from pptx.oxml.ns import qn as aqn

from app.core.errors import EngineError
from app.core.llm import LlmService
from app.tools.lesson_studio import prompts
from app.tools.lesson_studio.planner import _ask
from app.tools.lesson_studio.schemas import (
    META_FIELDS,
    AnalysedSlot,
    AnalysedTemplate,
    ExportedFile,
    ExportMeta,
    FilledSlots,
    FilledTemplate,
    FillInput,
    LessonPlan,
    RenderInput,
    SlotValue,
    TemplateFile,
    TemplateKind,
    TemplateReading,
    TemplateSlot,
)

DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
PPTX_MIME = "application/vnd.openxmlformats-officedocument.presentationml.presentation"
MIMES = {"docx": DOCX_MIME, "pptx": PPTX_MIME}

#: A deck may hold many slots; the prompt sends at most this many, the rest stay fixed.
MAX_PROMPT_SLOTS = 700
MAX_COPIES = 3
#: A Word box grows with its text, so it holds the whole lesson up to what a value may carry
#: (#1317); the limit read from the file only fits slides, whose boxes do not grow.
DOCX_ROOM = 4000
_ELLIPSIS = chr(0x2026)
_LINK = re.compile(r"https?://|www\.|\b[\w-]+\.(?:com|org|net|edu|uk|ae|io)\b", re.IGNORECASE)
_META_NAMES = {
    "date": "date",
    "period": "period",
    "pupil_count": "class list",
    "teacher": "teacher name",
    "school": "school name in your profile",
}
_R_NS = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}"


class TemplateError(EngineError):
    """The file is not a Word or PowerPoint file we can read."""

    status_code = 422
    code = "LESSON_STUDIO_TEMPLATE_UNREADABLE"


def _squash(text: str) -> str:
    return re.sub(r"\s+", " ", text.replace("\x0b", " ")).strip()


def _short(text: str, limit: int = 160) -> str:
    text = _squash(text)
    return text if len(text) <= limit else text[: limit - 1] + _ELLIPSIS


def clip(text: str, limit: int) -> str:
    """Cut at a word boundary, line by line, so a value never runs past its box."""
    text = text.strip()
    if len(text) <= limit:
        return text
    cut = text[: max(limit - 1, 1)]
    space = max(cut.rfind(" "), cut.rfind("\n"))
    if space > limit // 2:
        cut = cut[:space]
    return cut.rstrip(" ,;:-\n") + _ELLIPSIS


def _decode(file: TemplateFile) -> bytes:
    try:
        data = base64.b64decode(file.content_base64, validate=True)
    except ValueError as error:
        raise TemplateError("The file could not be read") from error
    if not data.startswith(b"PK"):
        raise TemplateError("That is not a Word (.docx) or PowerPoint (.pptx) file")
    return data


def _open(kind: str, data: bytes) -> Any:
    try:
        return Document(BytesIO(data)) if kind == "docx" else Presentation(BytesIO(data))
    except Exception as error:  # python-docx / python-pptx raise many kinds
        raise TemplateError(f"The file could not be opened as a .{kind} file") from error


# --- Reading: Word ---------------------------------------------------------------------------


def _unique_cells(row: Any) -> Iterator[tuple[int, Any]]:
    seen: set[Any] = set()  # the elements themselves: lxml reuses proxy ids
    for index, cell in enumerate(row.cells):
        if cell._tc in seen:
            continue
        seen.add(cell._tc)
        yield index, cell


def _docx_slots(doc: Any) -> list[TemplateSlot]:
    slots: list[TemplateSlot] = []
    heading = ""
    for index, paragraph in enumerate(doc.paragraphs):
        text = paragraph.text
        if not text.strip():
            continue
        slots.append(
            TemplateSlot(
                id=f"p{index}",
                location=f"Paragraph ({paragraph.style.name if paragraph.style else 'Normal'})",
                context=_short(heading, 80),
                original=text.strip(),
                max_chars=max(len(text) * 2, 300),
            )
        )
        heading = text
    seen_cells: set[Any] = set()
    for t_index, table in enumerate(doc.tables):
        above: dict[int, str] = {}
        for r_index, row in enumerate(table.rows):
            left = ""
            for c_index, cell in _unique_cells(row):
                text = cell.text.strip()
                if cell._tc in seen_cells:  # a cell merged down from the row above
                    left = text
                    continue
                seen_cells.add(cell._tc)
                context = "; ".join(
                    part
                    for part in (
                        f"left: {_short(left, 60)}" if left else "",
                        f"above: {_short(above.get(c_index, ''), 60)}"
                        if above.get(c_index)
                        else "",
                    )
                    if part
                )
                long_text = len(text) > 60 or "?" in text
                slots.append(
                    TemplateSlot(
                        id=f"t{t_index}r{r_index}c{c_index}",
                        location=f"Table {t_index + 1}, row {r_index + 1}, cell {c_index + 1}",
                        context=context,
                        original=text,
                        max_chars=1200 if not text or long_text else max(len(text) * 3, 200),
                    )
                )
                above[c_index] = text
                left = text
    return slots


# --- Reading: PowerPoint ---------------------------------------------------------------------


def _walk(shapes: Any) -> Iterator[Any]:
    for shape in shapes:
        if shape.shape_type == MSO_SHAPE_TYPE.GROUP:
            yield from _walk(shape.shapes)
        else:
            yield shape


def _font_size(paragraph: Any) -> float:
    for run in paragraph.runs:
        if run.font.size:
            return float(run.font.size.pt)
    return 18.0


def _capacity(shape: Any, paragraph: Any, parts: int) -> int:
    """Roughly how many characters fit: the box's area over the font's, shared by its parts."""
    width = (shape.width or 0) / 12700  # EMU to points
    height = (shape.height or 0) / 12700
    size = _font_size(paragraph)
    per_line = width / (size * 0.52) if size else 0
    lines = height / (size * 1.25) if size else 0
    return int(per_line * max(lines, 1) / max(parts, 1))


_TIMING = re.compile(r"^[ds/.:-]*(min|mins|minutes)?.?$", re.IGNORECASE)


def _slide_title(slide: Any) -> str:
    """The title placeholder, else the short text in the largest font (not a time or number)."""
    title = slide.shapes.title
    if title is not None and title.has_text_frame and title.text_frame.text.strip():
        return _short(title.text_frame.text, 60)
    best, best_size = "", 0.0
    for shape in _walk(slide.shapes):
        if not shape.has_text_frame:
            continue
        text = _squash(shape.text_frame.text)
        if not 3 < len(text) < 70 or _TIMING.match(text):
            continue
        size = max(
            (_font_size(p) for p in shape.text_frame.paragraphs if p.text.strip()), default=0
        )
        if size > best_size:
            best, best_size = text, size
    return _short(best, 60)


def _pptx_slots(prs: Any) -> list[TemplateSlot]:
    slots: list[TemplateSlot] = []
    for number, slide in enumerate(prs.slides, 1):
        title = _slide_title(slide)
        previous = ""
        for shape in _walk(slide.shapes):
            where = f"Slide {number}, {shape.name}"
            if shape.has_text_frame:
                paragraphs = shape.text_frame.paragraphs
                filled = [p for p in paragraphs if p.text.strip()]
                if not filled and shape.is_placeholder:
                    slots.append(
                        TemplateSlot(
                            id=f"s{number}:{shape.shape_id}:p0",
                            location=f"{where} (empty placeholder)",
                            context=f'slide "{title}"',
                            original="",
                            max_chars=max(_capacity(shape, paragraphs[0], 1), 40),
                            slide=number,
                        )
                    )
                for index, paragraph in enumerate(paragraphs):
                    text = paragraph.text.replace("\x0b", "\n").strip()
                    if not text:
                        continue
                    capacity = _capacity(shape, paragraph, len(filled))
                    slots.append(
                        TemplateSlot(
                            id=f"s{number}:{shape.shape_id}:p{index}",
                            location=where,
                            context=f'slide "{title}"; after: {_short(previous, 60)}',
                            original=text,
                            max_chars=min(max(capacity, len(text), 20), 700),
                            slide=number,
                        )
                    )
                    previous = text
            if shape.has_table:
                for r_index, row in enumerate(shape.table.rows):
                    for c_index, cell in enumerate(row.cells):
                        if cell.is_spanned:
                            continue
                        text = cell.text_frame.text.strip()
                        slots.append(
                            TemplateSlot(
                                id=f"s{number}:{shape.shape_id}:r{r_index}c{c_index}",
                                location=f"{where}, row {r_index + 1}, cell {c_index + 1}",
                                context=f'slide "{title}"; after: {_short(previous, 60)}',
                                original=text,
                                max_chars=max(len(text) * 2, 120),
                                slide=number,
                            )
                        )
                        if text:
                            previous = text
    _group_repeats(slots)
    return slots


def _group_repeats(slots: list[TemplateSlot]) -> None:
    """The same text on two or more slides (an objective strip, a footer) is one group."""
    by_text: dict[str, list[TemplateSlot]] = {}
    for slot in slots:
        key = _squash(slot.original).lower()
        # Long enough to be the same sentence, not a shared "5 min" or a slide number.
        if len(key) >= 12 and not _TIMING.match(key):
            by_text.setdefault(key, []).append(slot)
    for key, members in by_text.items():
        if len({m.slide for m in members}) >= 2:
            group = "g" + hashlib.sha256(key.encode()).hexdigest()[:8]
            for member in members:
                member.group = group


def read_slots(kind: TemplateKind, data: bytes) -> tuple[list[TemplateSlot], int]:
    document = _open(kind, data)
    if kind == "docx":
        return _docx_slots(document), 0
    return _pptx_slots(document), len(document.slides)


# --- 1. Analyse (prompt 1) -------------------------------------------------------------------


def _prompt_lines(slots: list[TemplateSlot]) -> list[str]:
    lines: list[str] = []
    counted: dict[str, int] = {}
    for slot in slots:
        if slot.group:
            counted[slot.group] = counted.get(slot.group, 0) + 1
    shown: set[str] = set()
    for slot in slots:
        if slot.group:
            if slot.group in shown:
                continue
            shown.add(slot.group)
        repeat = f" (repeats on {counted[slot.group]} slides)" if slot.group else ""
        text = _short(slot.original, 220) or "(empty)"
        lines.append(f"{slot.id} | {slot.location}{repeat} | {slot.context} | {text}")
        if len(lines) >= MAX_PROMPT_SLOTS:
            break
    return lines


_DURATION = re.compile(r"^\s*\d{1,3}\s*(?:min|mins|minutes)\.?\s*$", re.IGNORECASE)
_PLACEHOLDER = re.compile(r"\[[^\]]{2,}\]")
_GUESS = (
    ("objective", "learning_objectives"),
    ("success", "success_criteria"),
    ("vocab", "key_vocabulary"),
    ("exit", "exit_ticket"),
    ("standard", "standards"),
)


def _labelled_placeholder(text: str) -> bool:
    """'Lesson Objective(s): I can… [carried from Slide 1]': a label, then the placeholder."""
    colon = text.find(":")
    match = _PLACEHOLDER.search(text)
    return 0 < colon < (match.start() if match else -1)


def _by_rule(slot: TemplateSlot) -> AnalysedSlot | None:
    """What the model leaves fixed but never is: a duration, or a [placeholder] to fill."""
    base = slot.model_dump()
    if _DURATION.match(slot.original):
        return AnalysedSlot(
            **base,
            role="field",
            field="timing",
            label="Timing",
            purpose="Minutes for this part of the lesson.",
            confidence=0.9,
        )
    if _PLACEHOLDER.search(slot.original) and not _LINK.search(slot.original):
        lower = slot.original.lower()
        field = next((key for word, key in _GUESS if word in lower), "other")
        label = slot.original.split(":", 1)[0] if _labelled_placeholder(slot.original) else ""
        return AnalysedSlot(
            **base,
            role="field",
            field=field,
            label=_short(label or slot.original, 40),
            purpose="A placeholder in the template.",
            mode="inline" if label else "replace",
            confidence=0.5,
            needs_confirmation=True,
        )
    return None


def merge_reading(
    kind: TemplateKind, slots: list[TemplateSlot], reading: TemplateReading, slide_count: int
) -> AnalysedTemplate:
    """The model's reading laid over every slot; anything it did not name stays fixed."""
    by_id = {analysis.id: analysis for analysis in reading.slots}
    group_reading = {
        slot.group: by_id[slot.id] for slot in slots if slot.group and slot.id in by_id
    }
    analysed: list[AnalysedSlot] = []
    for slot in slots:
        analysis = by_id.get(slot.id) or (group_reading.get(slot.group) if slot.group else None)
        base = slot.model_dump()
        if analysis is None or analysis.role == "fixed":
            analysed.append(_by_rule(slot) or AnalysedSlot(**base))
            continue
        confidence = min(max(analysis.confidence, 0.0), 1.0)
        role = analysis.role
        if role == "clear" and (
            analysis.field in META_FIELDS or slot.original.rstrip().endswith(":")
        ):
            # "Teacher:" is a label to write after, never one to empty.
            role = "field"
        mode = analysis.mode
        if mode == "inline" and ":" not in slot.original:
            mode = "replace"
        if mode == "append" and _PLACEHOLDER.search(slot.original):
            # "[Exit ticket goes here]" is replaced, never kept above the new text.
            mode = "inline" if _labelled_placeholder(slot.original) else "replace"
        analysed.append(
            AnalysedSlot(
                **base,
                role=role,
                field=analysis.field or "other",
                label=_short(analysis.label, 60) or _short(slot.original, 40),
                purpose=_short(analysis.purpose, 200),
                mode=mode,
                confidence=round(confidence, 2),
                needs_confirmation=analysis.needs_confirmation or confidence < 0.6,
            )
        )
    repeatable = sorted({n for n in reading.repeatable_slides if 1 <= n <= slide_count})
    return AnalysedTemplate(
        kind=kind,
        slots=analysed,
        summary=_short(reading.summary, 400),
        sections=[_short(s, 60) for s in reading.sections if s.strip()][:20],
        repeatable_slides=repeatable if kind == "pptx" else [],
        slide_count=slide_count,
    )


async def analyse_template(llm: LlmService, file: TemplateFile) -> AnalysedTemplate:
    data = _decode(file)
    slots, slide_count = read_slots(file.kind, data)
    if not slots:
        raise TemplateError("The file has no text to work with")
    reading, _ = await _ask(
        llm,
        TemplateReading,
        prompts.ANALYSE_SYSTEM,
        prompts.analyse_prompt(file.kind, _prompt_lines(slots)),
        name=prompts.ANALYSE_NAME,
        version=prompts.ANALYSE_VERSION,
        temperature=0.1,
    )
    return merge_reading(file.kind, slots, reading, slide_count)


# --- 2. Fill (prompt 2) ----------------------------------------------------------------------


def _nice_date(value: str) -> str:
    try:
        day = Date.fromisoformat(value)
    except ValueError:
        return value
    return f"{day.day} {day.strftime('%B %Y')}"


def meta_values(meta: ExportMeta) -> dict[str, str]:
    return {
        "lesson_title": meta.title,
        "subject": meta.subject,
        "class_name": meta.class_name,
        "year_group": meta.year_group,
        "teacher": meta.teacher_name,
        "school": meta.school_name,
        "date": _nice_date(meta.date),
        "duration": f"{meta.duration_minutes} minutes",
        "period": meta.period,
        "pupil_count": str(meta.pupil_count) if meta.pupil_count else "",
    }


def standards_value(payload: FillInput) -> tuple[str, bool]:
    """The teacher's or school's standards first; else the AI's, flagged for checking."""
    teacher = [line.strip() for line in payload.meta.teacher_standards.splitlines()]
    teacher = [line for line in teacher if line]
    if teacher:
        return "\n".join(teacher), False
    suggested = [f"{s.code} {s.text}".strip() for s in payload.plan.standards if s.text.strip()]
    return "\n".join(suggested), bool(suggested)


def _details(payload: FillInput) -> str:
    meta = payload.meta
    context = payload.context
    parts = [
        f"Title: {meta.title}",
        f"Subject: {meta.subject}",
        f"Class: {meta.class_name} ({meta.year_group})",
        f"Lesson length: {meta.duration_minutes} minutes",
        f"Learning goal: {meta.goal}",
    ]
    if context is not None:
        parts += [
            f"Curriculum: {context.curriculum_name}",
            f"Attainment: {context.attainment}",
            f"Learning needs: {', '.join(context.needs) or 'none recorded'}",
        ]
    return "\n".join(part for part in parts if not part.endswith(": "))


def room(kind: str, slot: AnalysedSlot) -> int:
    """The most characters a value may have in this file's box."""
    return max(slot.max_chars, DOCX_ROOM) if kind == "docx" else slot.max_chars


def _overview_items(plan: LessonPlan) -> dict[str, list[str]]:
    """The overview's lists, item by item, for the boxes code fills in a Word plan (#1317)."""
    overview = plan.overview

    def kept(items: list[str]) -> list[str]:
        return [item.strip() for item in items if item.strip()]

    return {
        "learning_objectives": kept(overview.learning_objectives),
        "success_criteria": kept(overview.success_criteria),
        "key_vocabulary": kept(overview.key_vocabulary),
        "prior_learning": kept([overview.prior_knowledge]),
    }


def _spread(items: list[str], boxes: int) -> list[str]:
    """Every item in the boxes, in order: one each, the rest in the last box, spares blank."""
    if boxes <= 1:
        return ["\n".join(items)]
    head, rest = items[: boxes - 1], items[boxes - 1 :]
    spread = [*head, "\n".join(rest)] if rest else head
    return spread + [""] * (boxes - len(spread))


def overview_values(payload: FillInput, fields: list[AnalysedSlot]) -> dict[str, str]:
    """In a Word plan, the overview boxes carry every objective, criterion and key word.

    The AI used to choose "the most important" when a box looked too small, so a teacher's
    objectives and criteria went missing from the file. Slides keep the AI's choice: their
    boxes are small and do not grow.
    """
    if payload.kind != "docx":
        return {}
    written: dict[str, str] = {}
    for field, items in _overview_items(payload.plan).items():
        boxes = [slot for slot in _representatives(fields) if slot.field == field]
        if not items or not boxes:
            continue
        for slot, text in zip(boxes, _spread(items, len(boxes)), strict=True):
            written[slot.id] = text
    return written


def _representatives(slots: list[AnalysedSlot]) -> list[AnalysedSlot]:
    seen: set[str] = set()
    chosen: list[AnalysedSlot] = []
    for slot in slots:
        if slot.group:
            if slot.group in seen:
                continue
            seen.add(slot.group)
        chosen.append(slot)
    return chosen


async def fill_template(llm: LlmService, payload: FillInput) -> FilledTemplate:
    fields = [slot for slot in payload.slots if slot.role == "field"]
    meta = meta_values(payload.meta)
    standards, standards_suggested = standards_value(payload)
    from_lesson = overview_values(payload, fields)
    model_slots = [
        slot
        for slot in _representatives(fields)
        if slot.field not in META_FIELDS
        and slot.field != "standards"
        and slot.id not in from_lesson
    ]
    written: dict[str, str] = {}
    copies: list[tuple[int, dict[str, str]]] = []
    if model_slots:
        lines = [
            " | ".join(
                [
                    slot.id,
                    slot.field or "other",
                    slot.label,
                    slot.purpose,
                    str(slot.slide or "-"),
                    str(room(payload.kind, slot)),
                    _short(slot.original, 160) or "(empty)",
                ]
            )
            for slot in model_slots
        ]
        lesson = json.dumps(payload.plan.model_dump(by_alias=True), ensure_ascii=False)
        filled, _ = await _ask(
            llm,
            FilledSlots,
            prompts.FILL_SYSTEM,
            prompts.fill_prompt(
                lesson, _details(payload), lines, payload.repeatable_slides, payload.example
            ),
            name=prompts.FILL_NAME,
            version=prompts.FILL_VERSION,
            temperature=0.4,
        )
        wanted = {slot.id for slot in model_slots}
        written = {v.id: v.text for v in filled.values if v.id in wanted}
        repeatable = set(payload.repeatable_slides)
        for extra in filled.copies:
            if extra.slide in repeatable and len(copies) < MAX_COPIES:
                prefix = f"s{extra.slide}:"
                given = {v.id: v.text for v in extra.values if v.id.startswith(prefix)}
                if given:
                    copies.append((extra.slide, given))

    written.update(from_lesson)
    by_group: dict[str, str] = {}
    for slot in fields:
        if slot.group and slot.id in written:
            by_group[slot.group] = written[slot.id]

    lesson_text = json.dumps(payload.plan.model_dump(by_alias=True), ensure_ascii=False)
    values: list[SlotValue] = []
    issues: list[str] = []
    limits = {slot.id: room(payload.kind, slot) for slot in payload.slots}
    for slot in payload.slots:
        if slot.role == "clear":
            values.append(SlotValue(id=slot.id, text=""))
            continue
        if slot.role != "field":
            continue
        suggested = False
        if slot.field in META_FIELDS:
            text = meta.get(str(slot.field), "")
        elif slot.field == "standards":
            text, suggested = standards, standards_suggested
        else:
            text = written.get(slot.id) or by_group.get(slot.group, "")
        text = text.strip()
        link = _LINK.search(text)
        if link and link.group(0) not in lesson_text:
            # A link the lesson never gave is invented: the template's own text stays.
            issues.append(f"{slot.label or slot.id}: add the link yourself.")
            text = slot.original if _LINK.search(slot.original) else ""
        if len(text) > limits[slot.id]:
            issues.append(f"{slot.label or slot.id} was shortened to fit its box.")
            text = clip(text, limits[slot.id])
        if not text and slot.field in META_FIELDS:
            missing = _META_NAMES.get(str(slot.field), str(slot.field).replace("_", " "))
            issues.append(f"{slot.label or slot.id} is blank: the lesson has no {missing}.")
        elif not text and slot.field == "standards":
            issues.append(f"{slot.label or slot.id} is blank: add the standards on the lesson.")
        elif not text:
            issues.append(f"Nothing was written for {slot.label or slot.id}.")
        values.append(SlotValue(id=slot.id, text=text, ai_suggested=suggested))
    for index, (_slide, copy_values) in enumerate(copies):
        for slot_id, text in copy_values.items():
            values.append(
                SlotValue(id=f"copy{index}:{slot_id}", text=clip(text, limits.get(slot_id, 400)))
            )
    return FilledTemplate(values=values, copies=[slide for slide, _ in copies], issues=issues)


# --- 3. Render -------------------------------------------------------------------------------


def _lines(text: str) -> list[str]:
    lines = [line.rstrip() for line in text.replace("\r", "").split("\n")]
    while lines and not lines[-1].strip():
        lines.pop()
    return lines or [""]


class _Writer:
    """Write into a paragraph's XML keeping the first run's formatting. Word and PowerPoint
    differ only in tag names, so one writer serves both."""

    def __init__(self, ns: str, qn: Any) -> None:
        self.qn = qn
        self.run_tag = qn(f"{ns}:r")
        self.text_tag = qn(f"{ns}:t")
        self.props_tag = qn(f"{ns}:rPr")
        self.removable = {qn(f"{ns}:r"), qn(f"{ns}:br")}
        if ns == "w":
            self.removable |= {qn("w:hyperlink"), qn("w:fldSimple")}
        else:
            self.removable |= {qn("a:fld")}
        self.ns = ns

    def runs(self, p: Any) -> list[Any]:
        return [child for child in p if child.tag == self.run_tag]

    def _make_run(self, p: Any, template: Any, text: str) -> Any:
        if template is not None:
            run = copy.deepcopy(template)
            for child in list(run):
                if child.tag != self.props_tag:
                    run.remove(child)
        else:
            run = p.makeelement(self.run_tag, {})
        t = run.makeelement(self.text_tag, {})
        t.text = text
        if self.ns == "w":
            t.set("{http://www.w3.org/XML/1998/namespace}space", "preserve")
        run.append(t)
        end = p.find(self.qn("a:endParaRPr")) if self.ns == "a" else None
        if end is not None:
            end.addprevious(run)
        else:
            p.append(run)
        return run

    def text_of(self, run: Any) -> str:
        return "".join(t.text or "" for t in run.iter(self.text_tag))

    def set(self, p: Any, text: str) -> None:
        runs = self.runs(p)
        template = runs[0] if runs else None
        for child in list(p):
            if child.tag in self.removable:
                p.remove(child)
        self._make_run(p, template, text)

    def set_after_label(self, p: Any, text: str) -> bool:
        """Keep everything up to the first colon; the value replaces what follows."""
        runs = self.runs(p)
        for index, run in enumerate(runs):
            words = self.text_of(run)
            colon = words.find(":")
            if colon < 0:
                continue
            keep = words[: colon + 1] + " "
            texts = list(run.iter(self.text_tag))
            for t in texts[1:]:
                t.getparent().remove(t)
            if texts:
                texts[0].text = keep
                if self.ns == "w":
                    texts[0].set("{http://www.w3.org/XML/1998/namespace}space", "preserve")
            later = runs[index + 1 :]
            template = later[0] if later else run
            template_copy = copy.deepcopy(template)
            for extra in later:
                p.remove(extra)
            # Line breaks after the label go with the old value.
            position = list(p).index(run)
            for child in list(p)[position + 1 :]:
                if child.tag in self.removable:
                    p.remove(child)
            new_run = self._make_run(p, template_copy, text)
            run.addnext(new_run)
            return True
        return False

    def write(self, p: Any, text: str, mode: str) -> None:
        """One paragraph (a body paragraph, or one in a shape)."""
        lines = _lines(text)
        if mode == "append":
            anchor = p
            for line in lines:
                clone = copy.deepcopy(p)
                self.set(clone, line)
                anchor.addnext(clone)
                anchor = clone
            return
        if mode == "inline" and self.set_after_label(p, lines[0]):
            pass
        else:
            self.set(p, lines[0])
        anchor = p
        for line in lines[1:]:
            clone = copy.deepcopy(p)
            if mode == "inline":
                clone_runs = self.runs(clone)
                template = clone_runs[-1] if clone_runs else None
                for child in list(clone):
                    if child.tag in self.removable:
                        clone.remove(child)
                self._make_run(clone, template, line)
            else:
                self.set(clone, line)
            anchor.addnext(clone)
            anchor = clone

    def write_cell(self, paragraphs: list[Any], text: str, mode: str) -> None:
        """A table cell: replace keeps one paragraph's formatting; append writes below."""
        if not paragraphs:
            return
        if mode == "append":
            last = paragraphs[-1]
            existing = "".join(self.text_of(r) for r in self.runs(last)).strip()
            if not existing:
                lines = _lines(text)
                self.set(last, lines[0])
                anchor = last
                for line in lines[1:]:
                    clone = copy.deepcopy(last)
                    self.set(clone, line)
                    anchor.addnext(clone)
                    anchor = clone
                return
            self.write(last, text, "append")
            return
        first = next(
            (p for p in paragraphs if any(self.text_of(r).strip() for r in self.runs(p))),
            paragraphs[0],
        )
        for p in paragraphs:
            if p is not first:
                p.getparent().remove(p)
        self.write(first, text, "inline" if mode == "inline" else "replace")


_WORD = _Writer("w", wqn)
_SLIDE = _Writer("a", aqn)

_DOCX_CELL = re.compile(r"^t(\d+)r(\d+)c(\d+)$")
_DOCX_PARA = re.compile(r"^p(\d+)$")
_PPTX_ID = re.compile(r"^s(\d+):(\d+):(?:p(\d+)|r(\d+)c(\d+))$")


def _render_docx(data: bytes, slots: dict[str, AnalysedSlot], values: dict[str, str]) -> bytes:
    doc = _open("docx", data)
    paragraphs = list(doc.paragraphs)
    cells: list[tuple[Any, str, str]] = []
    paras: list[tuple[Any, str, str]] = []
    for slot_id, text in values.items():
        slot = slots.get(slot_id)
        if slot is None:
            continue
        if match := _DOCX_CELL.match(slot_id):
            t, r, c = (int(g) for g in match.groups())
            try:
                cell = doc.tables[t].rows[r].cells[c]
            except IndexError:
                continue
            cells.append((cell, text, slot.mode))
        elif match := _DOCX_PARA.match(slot_id):
            index = int(match.group(1))
            if index < len(paragraphs):
                paras.append((paragraphs[index], text, slot.mode))
    # Every target is found before any is written, so added paragraphs never shift an index.
    for cell, text, mode in cells:
        _WORD.write_cell([p._p for p in cell.paragraphs], text, mode)
    for paragraph, text, mode in paras:
        if isinstance(paragraph, DocxParagraph):
            _WORD.write(paragraph._p, text, mode)
    buffer = BytesIO()
    doc.save(buffer)
    return buffer.getvalue()


def _shapes_by_id(slide: Any) -> dict[int, Any]:
    return {shape.shape_id: shape for shape in _walk(slide.shapes)}


def duplicate_slide(prs: Any, source: Any) -> Any:
    """A copy of ``source`` placed straight after it: shapes, pictures, links and background."""
    new = prs.slides.add_slide(source.slide_layout)
    tree = new.shapes._spTree
    for element in list(tree)[2:]:
        tree.remove(element)
    for element in list(source.shapes._spTree)[2:]:
        tree.append(copy.deepcopy(element))
    renamed: dict[str, str] = {}
    for rel in source.part.rels.values():
        if rel.reltype in (RT.SLIDE_LAYOUT, RT.NOTES_SLIDE):
            continue
        if rel.is_external:
            renamed[rel.rId] = new.part.relate_to(rel.target_ref, rel.reltype, is_external=True)
        else:
            renamed[rel.rId] = new.part.relate_to(rel.target_part, rel.reltype)
    background = source._element.cSld.bg
    if background is not None:
        new._element.cSld.insert(0, copy.deepcopy(background))
    for element in new._element.iter():
        for name, value in list(element.attrib.items()):
            if name.startswith(_R_NS) and value in renamed:
                element.set(name, renamed[value])
    ids = prs.slides._sldIdLst
    entry = ids[-1]
    ids.remove(entry)
    position = next(i for i, e in enumerate(ids) if e.rId == _slide_rid(prs, source))
    ids.insert(position + 1, entry)
    return new


def _slide_rid(prs: Any, slide: Any) -> str:
    for entry in prs.slides._sldIdLst:
        if prs.part.related_part(entry.rId) is slide.part:
            return str(entry.rId)
    raise TemplateError("slide not found")


def _write_pptx(
    shapes: dict[int, Any], slot_id: str, slot: AnalysedSlot, text: str, slide_no: int
) -> None:
    match = _PPTX_ID.match(slot_id)
    if not match or int(match.group(1)) != slide_no:
        return
    shape = shapes.get(int(match.group(2)))
    if shape is None:
        return
    if match.group(3) is not None and shape.has_text_frame:
        paragraphs = shape.text_frame.paragraphs
        index = int(match.group(3))
        if index < len(paragraphs):
            _SLIDE.write(paragraphs[index]._p, text, slot.mode)
    elif match.group(4) is not None and shape.has_table:
        try:
            cell = shape.table.cell(int(match.group(4)), int(match.group(5)))
        except IndexError:
            return
        _SLIDE.write_cell([p._p for p in cell.text_frame.paragraphs], text, slot.mode)


def _render_pptx(
    data: bytes, slots: dict[str, AnalysedSlot], values: dict[str, str], copies: list[int]
) -> bytes:
    prs = _open("pptx", data)
    originals = list(prs.slides)
    # Copies are made from the untouched slide, before any text is written.
    made: list[tuple[int, Any]] = []
    last_of: dict[int, Any] = {}
    for slide_no in copies[:MAX_COPIES]:
        if not 1 <= slide_no <= len(originals):
            made.append((slide_no, None))
            continue
        after = last_of.get(slide_no, originals[slide_no - 1])
        clone = duplicate_slide(prs, originals[slide_no - 1])
        if after is not originals[slide_no - 1]:  # keep copies in order, after earlier copies
            ids = prs.slides._sldIdLst
            entry = next(e for e in ids if prs.part.related_part(e.rId) is clone.part)
            ids.remove(entry)
            position = next(
                i for i, e in enumerate(ids) if prs.part.related_part(e.rId) is after.part
            )
            ids.insert(position + 1, entry)
        last_of[slide_no] = clone
        made.append((slide_no, clone))

    plain: dict[int, list[tuple[str, str]]] = {}
    copied: dict[int, list[tuple[str, str]]] = {}
    for slot_id, text in values.items():
        if slot_id.startswith("copy"):
            key, _, rest = slot_id.partition(":")
            if key[4:].isdigit():
                copied.setdefault(int(key[4:]), []).append((rest, text))
            continue
        if match := _PPTX_ID.match(slot_id):
            plain.setdefault(int(match.group(1)), []).append((slot_id, text))

    for slide_no, items in plain.items():
        if 1 <= slide_no <= len(originals):
            shapes = _shapes_by_id(originals[slide_no - 1])
            for slot_id, text in items:
                if slot_id in slots:
                    _write_pptx(shapes, slot_id, slots[slot_id], text, slide_no)
    for index, (slide_no, clone) in enumerate(made):
        if clone is None:
            continue
        shapes = _shapes_by_id(clone)
        own = dict(copied.get(index, []))
        for slot_id, slot in slots.items():
            if slot.slide != slide_no or slot.role == "fixed":
                continue
            # A copy shows its own text; fields it was not given are emptied, not repeated.
            text = own.get(slot_id, values.get(slot_id, "") if slot.group else "")
            _write_pptx(shapes, slot_id, slot, text, slide_no)
    buffer = BytesIO()
    prs.save(buffer)
    return buffer.getvalue()


def render_bytes(payload: RenderInput) -> bytes:
    data = _decode(payload.file)
    slots = {slot.id: slot for slot in payload.slots}
    values: dict[str, str] = {}
    for value in payload.values:
        base_id = value.id.partition(":")[2] if value.id.startswith("copy") else value.id
        slot = slots.get(base_id)
        if slot is None or slot.role == "fixed":
            continue
        text = value.text
        if slot.mode == "inline" and ":" in slot.original:
            # The label stays in the file; a value that repeats it would print it twice.
            label = slot.original.split(":", 1)[0].strip() + ":"
            if text.lower().startswith(label.lower()):
                text = text[len(label) :].lstrip()
        values[value.id] = clip(text, max(room(payload.file.kind, slot), 20) + 40)
    if payload.file.kind == "docx":
        return _render_docx(data, slots, values)
    return _render_pptx(data, slots, values, payload.copies)


def render_template(payload: RenderInput) -> ExportedFile:
    kind = payload.file.kind
    stem = re.sub(r"[^A-Za-z0-9]+", "-", payload.filename).strip("-").lower()[:70] or "lesson"
    return ExportedFile(
        filename=f"{stem}.{kind}",
        mime=MIMES[kind],
        content_base64=base64.b64encode(render_bytes(payload)).decode("ascii"),
    )
