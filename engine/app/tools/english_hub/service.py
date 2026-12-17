"""``english-hub``: import a set text into the full-text shape, with AI-drafted notes (#924).

Order of work: get the words (from the text sent, or by reading the uploaded document) → parse
them deterministically into parts / scenes / lines → ask the model for a title, notes and a recap
per scene → check every note against the lines it claims to be about → return a **draft**.

A scene the model fails on keeps its lines and loses only its notes, with a warning: one bad
answer must not cost an admin the whole play. Everything the model wrote is checked rather than
trusted — a note on a line that does not exist, a quote that is not in the line, a link to a page
that is not in the hub — and the failures are dropped and reported, never published.
"""

from __future__ import annotations

import asyncio
import base64
import binascii
import logging
import re
import unicodedata
from collections.abc import Awaitable, Callable
from typing import Any

from app.core.errors import EngineError
from app.core.llm import CallOptions, LlmService, Message
from app.core.llm.types import Usage
from app.core.pipeline import Finding, PipelineEvent, PipelineResult
from app.hub.extract import UnsupportedDocument, extract_text
from app.tools.english_hub import prompts
from app.tools.english_hub.document import Block, read_blocks
from app.tools.english_hub.parse import ParsedText, parse
from app.tools.english_hub.reader import ScenePart, read_scene, scene_parts
from app.tools.english_hub.schemas import (
    SECTION_FOR_KIND,
    SECTION_KEYS,
    FullTextImport,
    ImportInput,
    ImportStats,
    LineKind,
    Note,
    Part,
    Recap,
    Related,
    Scene,
    SceneDraft,
)

log = logging.getLogger(__name__)

KEY = "english-hub"
VERSION = "0.1.0"
PROMPT_VERSION = f"{prompts.NAME}@{prompts.VERSION}"

#: Scenes written at once. A play is ~25 calls; four at a time keeps it a few minutes without
#: tripping the provider's rate limits.
SCENE_CONCURRENCY = 4
#: A scene title longer than this is a sentence, not a title.
MAX_TITLE = 80

Sink = Callable[[PipelineEvent], Awaitable[None]]


class ImportNoTextError(EngineError):
    """The document had no readable text (a scan, an empty file) or no recognisable structure."""

    status_code = 422
    code = "ENGLISH_HUB_NO_TEXT"


class ImportUnsupportedError(EngineError):
    status_code = 415
    code = "ENGLISH_HUB_UNSUPPORTED_DOCUMENT"


def _finding(code: str, message: str, ref: str | None = None) -> Finding:
    return Finding(severity="advisory", code=code, message=message, item_ref=ref, validator=KEY)


def normalise(text: str) -> str:
    """For comparing quotes with lines: curly quotes, dashes, case and spacing do not matter."""
    text = unicodedata.normalize("NFKC", text).translate(_FOLD)
    return re.sub(r"\s+", " ", text).strip(" \"'").casefold()


#: Typographic quotes and dashes, folded to their plain forms for comparison.
_FOLD_MAP: dict[str, str | int | None] = {
    "\u2019": "'",
    "\u2018": "'",
    "\u201c": '"',
    "\u201d": '"',
    "\u2014": "-",
    "\u2013": "-",
}
_FOLD = str.maketrans(_FOLD_MAP)


# --- getting the words -------------------------------------------------------------------------


def source_text(request: ImportInput) -> str:
    """The text to parse: as sent, or read out of the uploaded document."""
    if request.text and request.text.strip():
        return request.text
    assert request.document is not None
    try:
        blob = base64.b64decode(request.document.content_base64, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise ImportUnsupportedError("The document is not valid base64") from exc
    try:
        text = extract_text(blob, request.document.filename)
    except UnsupportedDocument as exc:
        raise ImportUnsupportedError(
            f"{request.document.filename} is not a PDF, Word or PowerPoint file"
        ) from exc
    if not text.strip():
        raise ImportNoTextError(
            "No text could be read from the document (a scanned PDF has no text layer)"
        )
    return text


# --- applying the model's notes to a scene -----------------------------------------------------


def apply_draft(scene: Scene, draft: SceneDraft) -> list[Finding]:
    """Fold the model's answer into the scene, keeping only what checks out."""
    findings: list[Finding] = []
    by_id = {line.id: line for line in scene.lines}

    title = " ".join(draft.title.split())
    if title and len(title) <= MAX_TITLE:
        scene.title = title

    notes: list[Note] = []
    for draft_note in draft.notes:
        line = by_id.get(draft_note.line_id.strip())
        ref = f"{scene.key}/{draft_note.line_id}"
        if line is None:
            findings.append(
                _finding("NOTE_UNKNOWN_LINE", "a note named a line that is not in the scene", ref)
            )
            continue
        if line.note_id is not None:
            findings.append(_finding("NOTE_DUPLICATE_LINE", "a second note on the same line", ref))
            continue
        quote = draft_note.quote.strip()
        if not quote or normalise(quote) not in normalise(line.text):
            # The note is about the line; the line's own words are the only quote we can vouch for.
            findings.append(
                _finding("NOTE_QUOTE_NOT_IN_LINE", "the quote was not the line's own words", ref)
            )
            quote = line.text
        if not (draft_note.meaning.strip() and draft_note.why_it_matters.strip()):
            findings.append(
                _finding("NOTE_INCOMPLETE", "a note without a meaning or why it matters", ref)
            )
            continue
        related = [
            Related(kind=r.kind, label=r.label.strip(), section_key=SECTION_FOR_KIND[r.kind])
            for r in draft_note.related
            if r.label.strip()
        ][:2]
        note = Note(
            id=f"n{len(notes) + 1}",
            quote=quote,
            meaning=draft_note.meaning.strip(),
            simple_english=draft_note.simple_english.strip(),
            why_it_matters=draft_note.why_it_matters.strip(),
            analysis=draft_note.analysis.strip() or None,
            related=related,
        )
        notes.append(note)
        line.note_id = note.id
    scene.notes = notes

    recap = draft.recap
    scene_words = normalise(" ".join(line.text for line in scene.lines))
    quote = recap.quote.strip()
    if quote and normalise(quote) not in scene_words:
        findings.append(
            _finding(
                "RECAP_QUOTE_NOT_IN_SCENE", "the recap quoted words not in the scene", scene.key
            )
        )
        quote = notes[0].quote if notes else ""
    if recap.what_happened.strip():
        scene.recap = Recap(
            what_happened=recap.what_happened.strip(),
            why_it_matters=recap.why_it_matters.strip(),
            quote=quote,
        )
    return findings


# --- validation of the assembled import --------------------------------------------------------


def _blocking(code: str, message: str, ref: str) -> Finding:
    return Finding(severity="blocking", code=code, message=message, item_ref=ref, validator=KEY)


def validate(
    output: FullTextImport, parsed_lines: dict[str, list[tuple[LineKind, str]]]
) -> list[Finding]:
    """The promises #924 makes, checked on the finished draft.

    ``parsed_lines`` is each scene's ``(kind, text)`` list as the parser produced it; the import
    must still hold exactly those lines, in that order.
    """
    findings: list[Finding] = []
    scene_keys: set[str] = set()
    for part in output.parts:
        for scene in part.scenes:
            if scene.key in scene_keys:
                findings.append(
                    _blocking("DUPLICATE_SCENE_KEY", "two scenes share a key", scene.key)
                )
            scene_keys.add(scene.key)
            if [(line.kind, line.text) for line in scene.lines] != parsed_lines.get(scene.key):
                findings.append(
                    _blocking(
                        "LINES_CHANGED", "the scene's lines differ from the source", scene.key
                    )
                )
            line_ids = [line.id for line in scene.lines]
            if len(set(line_ids)) != len(line_ids):
                findings.append(_blocking("DUPLICATE_LINE_ID", "two lines share an id", scene.key))
            note_ids = {note.id for note in scene.notes}
            for line in scene.lines:
                if line.note_id is not None and line.note_id not in note_ids:
                    ref = f"{scene.key}/{line.id}"
                    message = "a line points at a note that does not exist"
                    findings.append(_blocking("NOTE_ID_UNRESOLVED", message, ref))
            for note in scene.notes:
                for link in note.related:
                    if link.section_key not in SECTION_KEYS:
                        ref = f"{scene.key}/{note.id}"
                        message = f"{link.section_key} is not a hub section"
                        findings.append(_blocking("UNKNOWN_SECTION", message, ref))
    return findings


# --- the import ---------------------------------------------------------------------------------


async def _notes_for(
    llm: LlmService, request: ImportInput, part_label: str, scene: Scene
) -> tuple[list[Finding], Usage]:
    prompt = prompts.scene_prompt(
        article_title=request.article_title, part_label=part_label, scene=scene
    )
    result = await llm.generate_structured(
        SceneDraft,
        [Message("system", prompts.SYSTEM), Message("user", prompt)],
        tool=KEY,
        options=CallOptions(temperature=0.4, tags={"prompt": PROMPT_VERSION, "scene": scene.key}),
    )
    return apply_draft(scene, result.value), result.usage


async def _noop(_: PipelineEvent) -> None:
    return None


def source_blocks(request: ImportInput) -> list[Block]:
    """The source with its headings, when it has any: a Word document, or pasted Markdown."""
    if request.text and request.text.strip():
        return read_blocks(request.text.encode("utf-8"), "pasted.txt")
    assert request.document is not None
    if not request.document.filename.lower().endswith(".docx"):
        return []
    try:
        blob = base64.b64decode(request.document.content_base64, validate=True)
        return read_blocks(blob, request.document.filename)
    except (binascii.Error, ValueError, UnsupportedDocument):
        return []


async def _from_reader(
    llm: LlmService | None, request: ImportInput, found: list[ScenePart], emit: Sink
) -> PipelineResult[FullTextImport]:
    """A content-team document (#989): each scene's original text, notes and recap read by the
    model from that scene's part of the document, every line checked against it."""
    from app.tools.english_hub.section_import import heartbeat

    total = len(found)
    await emit(
        PipelineEvent(stage="draft", percent=5, message=f"Found {total} scenes; reading each one")
    )
    if llm is None:
        # The quick structure check: the scenes the headings name, before paying to read them.
        empty = [
            (p, Scene(key=p.key, label=p.label, title=p.title or p.label, lines=[])) for p in found
        ]
        note = "The lines are read from the document when it is imported."
        return _result(request, _group(empty), [note], [], Usage())

    results: dict[str, Scene] = {}
    warnings: list[str] = []
    usage = Usage()
    done = 0
    gate = asyncio.Semaphore(SCENE_CONCURRENCY)
    lock = asyncio.Lock()

    def progress() -> int:
        return 5 + int(90 * done / total)

    async def say(stage: str, percent: int, message: str) -> None:
        await emit(PipelineEvent(stage=stage, percent=percent, message=message))

    async def one(part: ScenePart) -> None:
        nonlocal done, usage
        where = f"{part.part_label}, {part.label}"
        outcome = None
        for _attempt in range(2):
            try:
                async with gate:
                    outcome = await read_scene(llm, request.article_title, part)
                break
            except Exception as exc:  # one scene's failure costs that scene, not the play
                log.warning("scene read failed", extra={"scene": part.key, "reason": str(exc)})
        async with lock:
            done += 1
            if outcome is None:
                warnings.append(f"{where} could not be read; import again or check that scene.")
            elif not outcome.scene.lines:
                warnings.append(f"{where}: no original text was found in the document.")
            else:
                results[part.key] = outcome.scene
                warnings.extend(outcome.warnings)
                usage = usage + outcome.usage
        await say("draft", progress(), f"Read {done} of {total} scenes")

    async with heartbeat(say, progress, "Still reading the scenes"):
        await asyncio.gather(*(one(part) for part in found))

    scenes = [(p, results[p.key]) for p in found if p.key in results]
    if not scenes:
        raise ImportNoTextError(
            "No original text was found under the document's scene headings. If this is the act "
            "by act document, upload it as Act by Act instead.",
            details={"warnings": warnings},
        )
    parts = _group(scenes)
    parsed_lines = {
        scene.key: [(line.kind, line.text) for line in scene.lines] for _, scene in scenes
    }
    await emit(PipelineEvent(stage="validate", percent=97, message="Checking the import"))
    draft = _result(request, parts, warnings, [], usage)
    problems = validate(draft.output, parsed_lines)
    if any(p.is_blocking for p in problems):
        failed = sorted({f"{p.code} ({p.item_ref})" for p in problems if p.is_blocking})
        raise ImportNoTextError(
            f"The import failed its own checks: {', '.join(failed[:6])}",
            details={"findings": [p.model_dump() for p in problems]},
        )
    await emit(PipelineEvent(stage="done", percent=100, message="Import ready for review"))
    return _result(request, parts, warnings, problems, usage)


def _group(scenes: list[tuple[ScenePart, Scene]]) -> list[Part]:
    """Scenes under their acts (or books), in document order."""
    parts: list[Part] = []
    by_key: dict[str, Part] = {}
    for found, scene in scenes:
        prefix = "act" if found.part_label.startswith("Act") else "part"
        key = f"{prefix}-{found.part}"
        if key not in by_key:
            by_key[key] = Part(key=key, label=found.part_label, scenes=[])
            parts.append(by_key[key])
        by_key[key].scenes.append(scene)
    return parts


def _result(
    request: ImportInput,
    parts: list[Part],
    warnings: list[str],
    findings: list[Finding],
    usage: Usage,
) -> PipelineResult[FullTextImport]:
    scenes = [scene for part in parts for scene in part.scenes]
    output = FullTextImport(
        article_title=request.article_title,
        kind=request.kind,
        parts=parts,
        stats=ImportStats(
            parts=len(parts),
            scenes=len(scenes),
            lines=sum(len(s.lines) for s in scenes),
            notes=sum(len(s.notes) for s in scenes),
            skipped_front_matter=0,
        ),
        warnings=warnings,
    )
    return PipelineResult(
        output=output,
        findings=findings,
        repairs=0,
        cached=False,
        usage=usage,
        prompt_version=PROMPT_VERSION,
    )


async def import_text(
    llm: LlmService | None, request: ImportInput, sink: Sink | None = None
) -> PipelineResult[FullTextImport]:
    """Read, parse, annotate, check. ``llm`` may be ``None`` when ``with_notes`` is off."""
    emit = sink or _noop
    await emit(PipelineEvent(stage="context", percent=2, message="Reading the text"))
    # A content-team document names its scenes in headings and holds far more than the text; it
    # is read scene by scene by the model (#989). A bare script goes to the parser as before.
    found = scene_parts(source_blocks(request), request.kind)
    if found:
        return await _from_reader(llm, request, found, emit)
    text = source_text(request)
    parsed: ParsedText = parse(text, request.kind)
    if not parsed.parts or parsed.line_count == 0:
        raise ImportNoTextError(
            "No acts, scenes or chapters were recognised in the text",
            details={"warnings": parsed.warnings},
        )
    parsed_lines = {s.key: [(line.kind, line.text) for line in s.lines] for s in parsed.scenes}
    warnings = list(parsed.warnings)
    findings: list[Finding] = []
    usage = Usage()
    scenes = [(part.label, scene) for part in parsed.parts for scene in part.scenes]
    await emit(
        PipelineEvent(
            stage="draft",
            percent=10,
            message=f"Found {len(scenes)} scenes and {parsed.line_count} lines",
        )
    )

    if request.with_notes:
        if llm is None:
            raise ImportNoTextError("Notes need the model, and none is configured")
        gate = asyncio.Semaphore(SCENE_CONCURRENCY)
        done = 0
        lock = asyncio.Lock()

        async def annotate(part_label: str, scene: Scene) -> None:
            nonlocal done, usage
            async with gate:
                try:
                    scene_findings, scene_usage = await _notes_for(llm, request, part_label, scene)
                    findings.extend(scene_findings)
                    usage = usage + scene_usage
                except Exception as exc:  # one scene's failure costs its notes, not the play
                    log.warning(
                        "scene notes failed", extra={"scene": scene.key, "reason": str(exc)}
                    )
                    warnings.append(f"{part_label}, {scene.label}: notes could not be written")
            async with lock:
                done += 1
                await emit(
                    PipelineEvent(
                        stage="draft",
                        percent=10 + int(85 * done / len(scenes)),
                        message=f"Notes written for {done} of {len(scenes)} scenes",
                        data={"scene": scene.key},
                    )
                )

        await asyncio.gather(*(annotate(label, scene) for label, scene in scenes))

    output = FullTextImport(
        article_title=request.article_title,
        kind=request.kind,
        parts=parsed.parts,
        stats=ImportStats(
            parts=len(parsed.parts),
            scenes=len(scenes),
            lines=parsed.line_count,
            notes=sum(len(scene.notes) for _, scene in scenes),
            skipped_front_matter=parsed.skipped_front_matter,
        ),
        warnings=warnings,
    )
    await emit(PipelineEvent(stage="validate", percent=97, message="Checking the import"))
    problems = validate(output, parsed_lines)
    if any(p.is_blocking for p in problems):
        failed = sorted({f"{p.code} ({p.item_ref})" for p in problems if p.is_blocking})
        raise ImportNoTextError(
            f"The import failed its own checks: {', '.join(failed[:6])}",
            details={"findings": [p.model_dump() for p in problems]},
        )
    await emit(PipelineEvent(stage="done", percent=100, message="Import ready for review"))
    return PipelineResult(
        output=output,
        findings=findings + problems,
        repairs=0,
        cached=False,
        usage=usage,
        prompt_version=PROMPT_VERSION,
    )


def summary_of(request: ImportInput) -> dict[str, Any]:
    """What the job row records: never the document itself, which can be megabytes."""
    return {
        "articleTitle": request.article_title,
        "kind": request.kind,
        "withNotes": request.with_notes,
        "source": request.document.filename if request.document else "text",
    }


__all__ = [
    "KEY",
    "PROMPT_VERSION",
    "VERSION",
    "ImportNoTextError",
    "ImportUnsupportedError",
    "apply_draft",
    "import_text",
    "normalise",
    "source_text",
    "summary_of",
    "validate",
]
