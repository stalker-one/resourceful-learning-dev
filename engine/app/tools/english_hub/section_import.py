"""One page of the English Hub filled from a content document (#961, reworked in #989).

The admin uploads a document and says (or lets us guess) which page it is for; the client sends
that page's **template** — its real content for another text, so every field is shown — and this
returns the same shape filled from the document, as a draft.

Why it works in pieces: the content team's documents are 70 to 300 thousand characters. One call
that reads all of it and writes a whole page back takes minutes; a call is cut off after a minute
and a job after two minutes without news, so the whole import failed. Now the document is cut at
its headings into pieces (`document.split`), each piece is read on its own — four at a time, with
progress after every piece and a heartbeat in between — and the pieces' answers are merged: list
items that are the same thing (same key, title, name or text) are joined, so a theme described in
the overview and again in its own chapter becomes one theme.

A piece that fails is halved and tried again; a piece that still fails is reported, not fatal.
An item the pieces left nearly empty (a character named in a list but whose own study was lost:
a call cut off, the study filed under another name) is read once more, on its own, from its own
section of the document (#1001). The Overview's long text (the historical context) is joined
from every piece that has some, not cut down to the longest one.
Editorial material (review flags, developer IDs, teacher-only notes) is left out by instruction,
and picture briefs are kept beside the picture they describe (`imageBrief`) as a hint for admins.
"""

from __future__ import annotations

import asyncio
import base64
import binascii
import contextlib
import json
import logging
import re
from collections.abc import AsyncIterator, Awaitable, Callable
from typing import Any, Literal

from pydantic import Field, model_validator
from pydantic_core import PydanticCustomError

from app.core.errors import EngineError
from app.core.llm import CallOptions, LlmService, Message
from app.core.llm.budget import TokenBudget
from app.core.llm.types import Usage
from app.core.pipeline import PipelineEvent, PipelineResult
from app.core.schemas.question import CamelModel
from app.hub.extract import UnsupportedDocument
from app.tools.english_hub.document import Block, Piece, outline, read_blocks, split
from app.tools.english_hub.schemas import SourceDocument, TextKind

log = logging.getLogger(__name__)

KEY = "english-hub"
PROMPT_VERSION = "english-hub.section-import@4"

SectionKey = Literal[
    "overview",
    "act-by-act",
    "characters",
    "themes",
    "context",
    "quotations",
    "essay-plans",
    "extract-walkthrough",
    "final-quiz",
]

#: Characters of document per call. Small enough that the reply is written well inside a call's
#: time limit; big enough that a play's worth of content is a couple of dozen calls.
PIECE_CHARS = 12_000
#: Pieces read at once.
CONCURRENCY = 4
#: A reply never needs more than this for one piece.
MAX_OUTPUT_TOKENS = 16_000
#: How often a quiet job says it is still working, under the runner's two-minute stall limit.
HEARTBEAT_SECONDS = 20.0
#: Smaller than this, a failed piece is not worth halving again.
MIN_SPLIT_CHARS = 2_500

#: An item with less text than this was not really read...
THIN_CHARS = 300
#: ...when the template's example of it has at least this much: a study, not a list entry.
RICH_TEMPLATE_CHARS = 1_500
#: An item missing this many of the template's main parts is read again too, even if the rest of
#: it came through (#1015): Lady Macbeth arrived with a journey and an analysis but no overview,
#: role, tagline, quotes or relationships, and was not "thin".
MISSING_PARTS = 2
#: One missing part is enough when it is a whole study tab in the template (#1134): a theme that
#: came back without its exam focus left the Exam Focus tab empty for every learner, and was never
#: read again. A small part (a tagline) alone still is not worth a call.
MAJOR_PART_CHARS = 300
#: Items read again at most, so a document that covers little cannot run up dozens of calls.
MAX_REFILLS = 20
#: The most of an item's section read again for it.
REFILL_CHARS = 40_000

BUDGET = TokenBudget(max_input_tokens=200_000, max_output_tokens=MAX_OUTPUT_TOKENS)

#: What each page is, in words the model needs beyond the template.
GUIDANCE: dict[str, str] = {
    "overview": "The overview page of a set text: hero banner, key facts, what it is about, "
    "key themes, why it matters for exams, a revision tip, the plot in beats, the main "
    "characters, theme cards, historical context, FAQs and a quotation for the sidebar. "
    "`context.body` is the historical context IN FULL: every point this part makes about the "
    "time the text was written in and why it matters (the ruler, beliefs, events, the "
    "audience), as one or more paragraphs separated by a blank line. Never cut it down to a "
    "sentence. `about.text` likewise keeps the whole description.",
    "act-by-act": "One entry in `acts` per act (or a novel's top-level division). `key` is "
    "`act-1`, `act-2`…; each act's `scenes` use `sceneKey` `<act>-<scene>` (e.g. `1-3`). "
    "An act's quick-check questions go in that act's `quiz` if the template has one.",
    "characters": "One entry in `characters` per character. `key` is the name in kebab-case "
    "(e.g. `lady-macbeth`).",
    "themes": "One entry in `themes` per theme. `key` is the theme's name in kebab-case "
    "(e.g. `guilt-and-conscience`). `icon` is one of ambition, guilt, power, fate, appearance, "
    "supernatural, violence, gender, nature, idea.",
    "context": "`topics` holds each context topic; `key` is kebab-case.",
    "quotations": "One entry in `quotations` per quotation; `key` is a short kebab-case name for "
    "the quotation; `act` and `scene` are numbers; `essential` marks the must-learn ones.",
    "essay-plans": "One entry in `essays` per essay question; `key` is kebab-case; "
    "`category` is characters, themes or methods.",
    "extract-walkthrough": "One entry in `extracts` per extract; each annotation's `phrase` "
    "must be words copied exactly from one of that extract's `lines`.",
    "final-quiz": "`quiz.key` is `final` and `quiz.kind` is `final`. `quiz.questions` holds "
    "EVERY question in this part, however many there are: never stop at a set number and never "
    "pick a selection. Each question's `id` is `q` and its number in the document (`q1`, `q2`... "
    "`q36`). Every question has options with ids a, b, c, d and an `answerId` that is one of them.",
}

#: A novel keeps the page's shape but takes its divisions from the document (#964).
NOVEL = (
    "This text is a novel, not a play. Wherever the template has acts and scenes, use the "
    "novel's own divisions as the document names them (Chapter, Stave, Book, Part, Letter...): "
    "each entry in `acts` is one top-level division with `label` set to its heading (e.g. "
    "`Stave 1`) and keys still `act-1`, `act-2`... in order. `act` numbers are that "
    "division's number and `scene` is 0 when the novel has no smaller division."
)

SYSTEM = """\
You turn ONE PART of a teacher's content document into structured content for a GCSE English
Literature study website. You are given a JSON TEMPLATE — an example of the page, written for
another text — and one part of the document. Return ONE JSON object with the template's structure
(the same keys at every level, the same types) holding what THIS PART of the document says.

Rules:
- Use only this part of the document. Do not invent anything. Copy quotations exactly.
- Never reuse the template's example wording: it is there to show the shape only.
- Lists hold one item per thing this part covers (a character, theme, quotation, essay, act,
  scene, question...). Leave out items this part says nothing about: other parts fill them in.
- Give every list item a stable `key` where the template has one: its name in lowercase
  kebab-case, so the same thing gets the same key in every part and the parts can be joined.
  The template's items are about something else: never reuse their `key` or name for a
  different item (a study of Lady Macbeth is `lady-macbeth`, not the template's `macbeth`).
- A field this part has nothing for is "", [], false, 0 or null.
- Leave out editorial material: review or approval status, checklists, developer or upload IDs,
  source and licence notices, "verify" markers, teacher-only or tutor-only notes.
- Every `imageUrl` is "". Where the document describes a picture for something that has an
  `imageUrl` (an image or illustration brief), put that description in a sibling `imageBrief`.
- Return the JSON object only.
"""


class SectionImportInput(CamelModel):
    article_title: str = Field(min_length=1, max_length=200)
    section_key: SectionKey
    #: A play has acts and scenes; a novel has whatever divisions its document uses.
    kind: TextKind = "play"
    #: The page's content for another text: its shape is what comes back.
    template: dict[str, Any]
    text: str | None = None
    document: SourceDocument | None = None

    @model_validator(mode="after")
    def _one_source(self) -> SectionImportInput:
        if bool(self.text and self.text.strip()) == bool(self.document):
            raise PydanticCustomError("invalid_input", "send exactly one of `text` or `document`")
        return self


class SectionImport(CamelModel):
    section_key: SectionKey
    status: Literal["draft"] = "draft"
    data: dict[str, Any]
    warnings: list[str] = Field(default_factory=list)


class SectionNoTextError(EngineError):
    status_code = 422
    code = "ENGLISH_HUB_NO_TEXT"


class SectionUnreadableError(EngineError):
    status_code = 422
    code = "ENGLISH_HUB_SECTION_UNREADABLE"


Emit = Callable[[str, int, str], Awaitable[None]]


# --- reading -----------------------------------------------------------------------------------


def document_blocks(text: str | None, document: SourceDocument | None) -> tuple[list[Block], str]:
    """The source as headed blocks, and a name for it."""
    if text and text.strip():
        return read_blocks(text.encode("utf-8"), "pasted.txt"), "pasted text"
    assert document is not None
    try:
        blob = base64.b64decode(document.content_base64, validate=True)
        blocks = read_blocks(blob, document.filename)
    except (binascii.Error, ValueError, UnsupportedDocument) as exc:
        raise SectionNoTextError(
            f"{document.filename} could not be read (Word, PDF, PowerPoint or text only)"
        ) from exc
    if not any(b.text.strip() for b in blocks):
        raise SectionNoTextError("No text could be read from the document")
    return blocks, document.filename


def parse_json(raw: str) -> dict[str, Any]:
    """The object in a model's reply, tolerating code fences and stray words around it."""
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw.strip())
    start, end = cleaned.find("{"), cleaned.rfind("}")
    if start < 0 or end <= start:
        msg = "no JSON object in the reply"
        raise ValueError(msg)
    value = json.loads(cleaned[start : end + 1])
    if not isinstance(value, dict):
        msg = "the reply is not a JSON object"
        raise ValueError(msg)
    return value


# --- merging the pieces ------------------------------------------------------------------------

#: Fields that name an item, in the order they are trusted to say two items are the same thing.
_IDENTITY = ("key", "sceneKey", "slug", "name", "title", "label", "prompt", "question", "text")
#: Short naming fields: the first value found is kept rather than the longest.
_NAMING = {"key", "id", "sceneKey", "slug", "name", "title", "label", "icon", "kind", "answerId"}


def _norm(value: Any) -> str:
    return re.sub(r"[^a-z0-9]+", "", str(value).lower())


#: When two items have different keys, only these can still say they are the same thing.
_CONTENT_IDENTITY = {"name", "title", "prompt", "question", "text"}


def _same(a: dict[str, Any], b: dict[str, Any]) -> bool:
    left_key, right_key = _norm(a.get("key") or ""), _norm(b.get("key") or "")
    keys_differ = bool(left_key and right_key and left_key != right_key)
    for field_name in _IDENTITY:
        if keys_differ and field_name not in _CONTENT_IDENTITY:
            continue
        left, right = a.get(field_name), b.get(field_name)
        if (
            isinstance(left, str | int)
            and isinstance(right, str | int)
            and _norm(left)
            and _norm(left) == _norm(right)
        ):
            return True
    return False


def _empty(value: Any) -> bool:
    if value is None or value is False or value == 0:
        return True
    if isinstance(value, str):
        return not value.strip()
    if isinstance(value, list):
        return all(_empty(v) for v in value)
    if isinstance(value, dict):
        return all(_empty(v) for v in value.values())
    return False


def _joined(into: str, new: str) -> str:
    """Two pieces' text on the same thing, each kept once."""
    have, add = _norm(into), _norm(new)
    if add in have:
        return into
    if have in add:
        return new
    return f"{into.rstrip()}\n\n{new.strip()}"


def merge(into: Any, new: Any, field_name: str = "", joined: frozenset[str] = frozenset()) -> Any:
    """``new`` folded into ``into``: lists joined item by item, text kept at its fullest.

    A field named in ``joined`` keeps the text of both (the Overview's historical context is
    spread over several parts of a document).
    """
    if isinstance(into, dict) and isinstance(new, dict):
        out = dict(into)
        for key, value in new.items():
            out[key] = merge(out[key], value, key, joined) if key in out else value
        return out
    if isinstance(into, list) and isinstance(new, list):
        out_list = list(into)
        for item in new:
            if _empty(item):
                continue
            if isinstance(item, dict):
                match = next(
                    (
                        i
                        for i, have in enumerate(out_list)
                        if isinstance(have, dict) and _same(have, item)
                    ),
                    None,
                )
                if match is not None:
                    out_list[match] = merge(out_list[match], item, joined=joined)
                    continue
            elif item in out_list:
                continue
            out_list.append(item)
        return out_list
    if _empty(new):
        return into
    if _empty(into):
        return new
    if isinstance(into, str) and isinstance(new, str) and field_name in joined:
        return _joined(into, new)
    if isinstance(into, str) and isinstance(new, str) and field_name not in _NAMING:
        return new if len(new.strip()) > len(into.strip()) else into
    return into


#: Long text the Overview gathers from every part rather than the longest one.
JOINED_FIELDS: dict[str, frozenset[str]] = {"overview": frozenset({"body"})}


# --- items the pieces left nearly empty --------------------------------------------------------

_SKIP_SIZE = _NAMING | {"imageUrl", "imageBrief", "role", "ref"}


def _text_size(value: Any, field_name: str = "") -> int:
    """How much an item says: its text, leaving out names, keys and picture fields."""
    if field_name in _SKIP_SIZE:
        return 0
    if isinstance(value, str):
        return len(value.strip())
    if isinstance(value, dict):
        return sum(_text_size(v, k) for k, v in value.items())
    if isinstance(value, list):
        return sum(_text_size(v) for v in value)
    return 0


def _label(item: dict[str, Any]) -> str:
    for field_name in ("name", "title", "label"):
        value = item.get(field_name)
        if isinstance(value, str) and value.strip():
            return value.strip()
    key = item.get("key")
    return key.replace("-", " ").strip() if isinstance(key, str) else ""


_NOT_PARTS = _NAMING | {"imageUrl", "imageBrief"}


def _parts(example: dict[str, Any]) -> list[str]:
    """The template item's main parts: every top-level field its example fills in."""
    return [k for k, v in example.items() if k not in _NOT_PARTS and _text_size(v) > 0]


def thin_items(
    data: dict[str, Any], template: dict[str, Any]
) -> list[tuple[str, int, str, list[str]]]:
    """``(list, index, label, missing parts)`` of each study item to read again: one that came
    back with next to nothing in it, or one missing several of the template's main parts."""
    found: list[tuple[str, int, str, list[str]]] = []
    for key, example in template.items():
        if not (isinstance(example, list) and example and isinstance(example[0], dict)):
            continue
        if _text_size(example[0]) < RICH_TEMPLATE_CHARS:
            continue
        parts = _parts(example[0])
        for index, item in enumerate(data.get(key) or []):
            if not (isinstance(item, dict) and _label(item)):
                continue
            missing = [part for part in parts if _text_size(item.get(part)) == 0]
            major = [
                part
                for part in missing
                if _text_size(example[0].get(part), part) >= MAJOR_PART_CHARS
            ]
            if _text_size(item) < THIN_CHARS or len(missing) >= MISSING_PARTS or major:
                found.append((key, index, _label(item), missing))
    return found


def _parts_of(template: dict[str, Any], list_key: str) -> list[str]:
    example = template.get(list_key)
    return (
        _parts(example[0])
        if isinstance(example, list) and example and isinstance(example[0], dict)
        else []
    )


def _words(value: str) -> str:
    return f" {re.sub(r'[^a-z0-9]+', ' ', value.lower()).strip()} "


def blocks_about(blocks: list[Block], label: str, others: list[str]) -> list[Block]:
    """The document's own section on ``label``: the biggest heading that names it and what is
    under that heading. A heading with a longer name that holds this one ("Lady Macbeth" when
    looking for "Macbeth") is about someone else."""
    want = _words(label)
    longer = [_words(o) for o in others if want in _words(o) and _words(o) != want]
    best: list[Block] = []
    for index, block in enumerate(blocks):
        if not block.level:
            continue
        heading = _words(block.text)
        if want not in heading or any(o in heading for o in longer):
            continue
        end = index + 1
        while end < len(blocks) and not (blocks[end].level and blocks[end].level <= block.level):
            end += 1
        span = blocks[index:end]
        if sum(len(b.text) for b in span) > sum(len(b.text) for b in best):
            best = span
    kept: list[Block] = []
    size = 0
    for block in best:
        size += len(block.text) + 1
        if size > REFILL_CHARS:
            break
        kept.append(block)
    return kept


def _renumber_ids(value: Any) -> Any:
    """Within any list, items whose ``id`` repeats (each piece numbers from q1) get fresh ones."""
    if isinstance(value, dict):
        return {k: _renumber_ids(v) for k, v in value.items()}
    if isinstance(value, list):
        items = [_renumber_ids(v) for v in value]
        ids = [i.get("id") for i in items if isinstance(i, dict) and isinstance(i.get("id"), str)]
        if ids and len(set(ids)) != len(ids):
            prefix = re.sub(r"\d+$", "", str(ids[0])) or "item"
            for n, item in enumerate(i for i in items if isinstance(i, dict) and "id" in i):
                item["id"] = f"{prefix}{n + 1}"
        return items
    return value


def conform(data: dict[str, Any], template: dict[str, Any]) -> tuple[dict[str, Any], list[str]]:
    """Make sure every top-level key of the template is there with the right kind of value."""
    out = dict(data)
    warnings: list[str] = []
    for key, example in template.items():
        value = out.get(key)
        if isinstance(example, list) and not isinstance(value, list):
            out[key] = []
        elif isinstance(example, dict) and not isinstance(value, dict):
            out[key] = example if key in {"filters"} else {}
        elif isinstance(example, str) and not isinstance(value, str):
            out[key] = ""
        elif key not in out:
            out[key] = None
    for key, example in template.items():
        if isinstance(example, list) and example and not out.get(key):
            warnings.append(f"No `{key}` were found in the document")
    return out, warnings


# --- the import --------------------------------------------------------------------------------


@contextlib.asynccontextmanager
async def heartbeat(emit: Emit, progress: Callable[[], int], message: str) -> AsyncIterator[None]:
    """Say "still working" every few seconds while slow calls run, so the job is not stopped."""

    async def beat() -> None:
        while True:
            await asyncio.sleep(HEARTBEAT_SECONDS)
            await emit("draft", progress(), message)

    task = asyncio.create_task(beat())
    try:
        yield
    finally:
        task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await task


def _prompt(
    request: SectionImportInput, source: str, plan: str, piece: Piece, n: int, total: int
) -> str:
    where = " > ".join(piece.under) or "the start of the document"
    return (
        f"Text studied: {request.article_title}\n"
        f"Page: {request.section_key}\n"
        f"{GUIDANCE[request.section_key]}\n"
        f"{NOVEL if request.kind == 'novel' else ''}\n\n"
        f"TEMPLATE:\n{json.dumps(request.template, ensure_ascii=False)}\n\n"
        f"The document is {source}. Its headings:\n{plan}\n\n"
        f"This is part {n} of {total}; it sits under: {where}\n\n"
        f"PART OF THE DOCUMENT:\n{piece.render()}\n"
    )


async def _read_piece(
    llm: LlmService, request: SectionImportInput, prompt: str, ref: str
) -> tuple[dict[str, Any], Usage]:
    """One piece's answer, with one repair round when the reply is not JSON."""
    messages = [Message("system", SYSTEM), Message("user", prompt)]
    options = CallOptions(
        temperature=0.1,
        max_output_tokens=MAX_OUTPUT_TOKENS,
        thinking_budget=0,
        json_reply=True,
        tags={"prompt": PROMPT_VERSION, "section": request.section_key, "piece": ref},
    )
    result = await llm.generate_text(messages, tool=KEY, budget=BUDGET, options=options)
    try:
        return parse_json(result.text), result.usage
    except (ValueError, json.JSONDecodeError) as exc:
        retry = await llm.generate_text(
            [
                *messages,
                Message("assistant", result.text[:20_000]),
                Message("user", f"That was not valid JSON ({exc}). Return the JSON object only."),
            ],
            tool=KEY,
            budget=BUDGET,
            options=options,
        )
        return parse_json(retry.text), result.usage + retry.usage


def _halves(piece: Piece) -> list[Piece] | None:
    if piece.size < MIN_SPLIT_CHARS or len(piece.blocks) < 2:
        return None
    middle = len(piece.blocks) // 2
    return [
        Piece(blocks=piece.blocks[:middle], under=piece.under),
        Piece(blocks=piece.blocks[middle:], under=piece.under),
    ]


async def import_section(
    llm: LlmService, request: SectionImportInput, sink: Any | None = None
) -> PipelineResult[SectionImport]:
    async def emit(stage: str, percent: int, message: str) -> None:
        if sink is not None:
            await sink(PipelineEvent(stage=stage, percent=percent, message=message))

    await emit("context", 3, "Reading the document")
    blocks, source = document_blocks(request.text, request.document)
    pieces = split(blocks, PIECE_CHARS)
    plan = outline(blocks)
    total = len(pieces)
    await emit("draft", 5, f"Reading the document in {total} parts")

    answers: list[tuple[int, dict[str, Any]]] = []
    warnings: list[str] = []
    usage = Usage()
    done = 0
    gate = asyncio.Semaphore(CONCURRENCY)
    lock = asyncio.Lock()

    def progress() -> int:
        return 5 + int(88 * done / max(total, 1))

    async def read(index: int, piece: Piece, depth: int = 0) -> None:
        nonlocal usage
        ref = f"{index + 1}" + ("." * depth)
        prompt = _prompt(request, source, plan, piece, index + 1, total)
        try:
            async with gate:
                answer, used = await _read_piece(llm, request, prompt, ref)
            async with lock:
                answers.append((index, answer))
                usage = usage + used
        except Exception as exc:  # one piece must not cost the admin the whole document
            halves = _halves(piece) if depth < 2 else None
            if halves:
                log.info("piece halved", extra={"piece": ref, "reason": str(exc)})
                for half in halves:
                    await read(index, half, depth + 1)
                return
            where = " > ".join(piece.under[-2:]) or "the start"
            log.warning("piece failed", extra={"piece": ref, "reason": str(exc)})
            async with lock:
                warnings.append(f"Part {index + 1} ({where}) could not be read; check that part.")

    async def run(index: int, piece: Piece) -> None:
        nonlocal done
        await read(index, piece)
        async with lock:
            done += 1
        await emit("draft", progress(), f"Read {done} of {total} parts")

    async with heartbeat(emit, progress, "Still reading the document"):
        await asyncio.gather(*(run(i, p) for i, p in enumerate(pieces)))

    if not answers:
        raise SectionUnreadableError("The document could not be turned into this page's content")

    joined = JOINED_FIELDS.get(request.section_key, frozenset())
    data: dict[str, Any] = {}
    for _, answer in sorted(answers, key=lambda pair: pair[0]):
        data = merge(data, answer, joined=joined)

    thin = thin_items(data, request.template)[:MAX_REFILLS]
    if thin:
        await emit("draft", 94, f"Reading {len(thin)} more in full")
        async with heartbeat(emit, lambda: 94, "Still reading"):
            refills = await asyncio.gather(
                *(
                    _refill(
                        llm,
                        request,
                        source,
                        plan,
                        blocks,
                        data,
                        list_key,
                        index,
                        label,
                        missing,
                        gate,
                    )
                    for list_key, index, label, missing in thin
                )
            )
        for (list_key, index, label, _), (item, used) in zip(thin, refills, strict=True):
            usage = usage + used
            if item is not None:
                data[list_key][index] = merge(data[list_key][index], item)
            still = [
                p
                for p in _parts_of(request.template, list_key)
                if not _text_size(data[list_key][index].get(p))
            ]
            if _text_size(data[list_key][index]) < THIN_CHARS:
                warnings.append(f"{label} has very little content: check the document covers it.")
            elif len(still) >= MISSING_PARTS:
                warnings.append(
                    f"{label} has no {', '.join(still)}: check the document covers them."
                )

    await emit("validate", 95, "Putting the parts together")
    data = _renumber_ids(data)
    data, missing = conform(data, request.template)
    await emit("done", 100, "Ready for review")
    return PipelineResult(
        output=SectionImport(
            section_key=request.section_key, data=data, warnings=warnings + missing
        ),
        findings=[],
        repairs=0,
        cached=False,
        usage=usage,
        prompt_version=PROMPT_VERSION,
    )


async def _refill(
    llm: LlmService,
    request: SectionImportInput,
    source: str,
    plan: str,
    blocks: list[Block],
    data: dict[str, Any],
    list_key: str,
    index: int,
    label: str,
    missing: list[str],
    gate: asyncio.Semaphore,
) -> tuple[dict[str, Any] | None, Usage]:
    """One thin item read again from its own section of the document, on its own."""
    item = data[list_key][index]
    others = [_label(i) for i in data[list_key] if isinstance(i, dict) and i is not item]
    section = blocks_about(blocks, label, others)
    if not section:
        return None, Usage()
    key = item.get("key") if isinstance(item.get("key"), str) else ""
    focus = (
        f"\nFOCUS: this part is the document's section on {label}. Fill ONLY the "
        f"`{list_key}` entry for {label}"
        + (f" (key `{key}`)" if key else "")
        + f", as fully as the template's example, from everything this part says about {label}. "
        + (
            f"Above all fill its {', '.join(f'`{m}`' for m in missing)}, which are empty so far. "
            "Where the document gives nothing for one of them and it is guidance a teacher writes "
            "(exam focus, advice, analysis, explanations, tips, model sentences), write it "
            f"yourself as an experienced GCSE English Literature teacher, accurate to "
            f"{request.article_title}. Quotations are still copied exactly from the document; "
            "never invent quotations, events or characters. "
            if missing
            else ""
        )
        + f"`{list_key}` holds that one entry; leave everything else empty."
    )
    prompt = _prompt(request, source, plan, Piece(blocks=section), 1, 1) + focus
    try:
        async with gate:
            answer, used = await _read_piece(llm, request, prompt, f"refill:{key or label}")
    except Exception as exc:  # the item stays as it was, and the admin is told
        log.warning("refill failed", extra={"item": label, "reason": str(exc)})
        return None, Usage()
    found = answer.get(list_key)
    entries = [e for e in found if isinstance(e, dict)] if isinstance(found, list) else []
    match = next((e for e in entries if _same(e, item)), entries[0] if len(entries) == 1 else None)
    if match is None:
        return None, used
    return ({**match, "key": key} if key else match), used


def summary_of(request: SectionImportInput) -> dict[str, Any]:
    return {
        "articleTitle": request.article_title,
        "sectionKey": request.section_key,
        "source": request.document.filename if request.document else "text",
    }


__all__ = [
    "SectionImport",
    "SectionImportInput",
    "conform",
    "import_section",
    "merge",
    "parse_json",
    "summary_of",
    "thin_items",
]
