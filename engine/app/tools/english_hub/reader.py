"""Read the full text out of a content-team document, scene by scene (#989).

The content team's "full reader" document is not a bare script. Each scene has a heading
("ACT 1 · SCENE 1 — The Witches Meet") and then a summary and recap, plain-English notes, exam
analysis, a quick check, review flags and only then the original text, laid out from a PDF with
line numbers and verse lines run together. The deterministic parser (`parse.py`) is for a bare
script and reads all of that as lines of the play.

So when a Word document's headings name scenes or chapters, each scene's part of the document is
given to the model, which returns the original text as lines (speaker, kind, words), the notes
the document already has for it, and its recap. Nothing is taken on trust:

* every line must be words that are in that part of the document (ignoring line numbers,
  punctuation and spacing) — a line that is not is dropped and reported, never published;
* every note must point at a line it returned, and quote that line's own words.

Nothing depends on the document's wording or IDs: only on headings that name an act and scene, a
scene, or a chapter, which every version of the format has.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from pydantic import BaseModel, Field

from app.core.llm import CallOptions, LlmService, Message
from app.core.llm.types import Usage
from app.tools.english_hub.document import Block, render
from app.tools.english_hub.parse import number_of
from app.tools.english_hub.schemas import (
    SECTION_FOR_KIND,
    Line,
    LineKind,
    Note,
    Recap,
    Related,
    RelatedKind,
    Scene,
    TextKind,
)

PROMPT_VERSION = "english-hub.scene-reader@2"

_NUM = r"([ivxlcdm]+|\d+|one|two|three|four|five|six|seven|eight|nine|ten)"
#: "ACT 1 · SCENE 1", "Act 2, Scene 3", "Act I Scene ii".
_ACT_SCENE = re.compile(rf"\bact\s+{_NUM}\b.*?\bscene\s+{_NUM}\b", re.IGNORECASE)
#: "Chapter 3", "Stave One", "Letter 4" (a novel's reading pages).
_CHAPTER = re.compile(rf"^(chapter|stave|letter)\s+{_NUM}\b", re.IGNORECASE)
#: "Book 2", "Part One", "Volume 1" (a novel's groups of chapters).
_BOOK = re.compile(rf"^(book|part|volume)\s+{_NUM}\b", re.IGNORECASE)
#: What follows the number, as the scene's title: "— The Witches Meet".
_TITLE = re.compile("[\u2014\u2013:-]\\s*(.+)$")


@dataclass(slots=True)
class ScenePart:
    """One scene's (or chapter's) stretch of the document."""

    part: int
    part_label: str
    number: int
    label: str
    title: str
    blocks: list[Block] = field(default_factory=list)

    @property
    def key(self) -> str:
        return f"{self.part}-{self.number}"


def scene_parts(blocks: list[Block], kind: TextKind) -> list[ScenePart]:
    """The document cut at headings naming scenes (a play) or chapters (a novel).

    Empty when there are fewer than two: then the document is not this kind and the plain-script
    parser should read it.
    """
    parts: list[ScenePart] = []
    book, book_label = 1, "Part 1"
    seen_book = False
    for block in blocks:
        if block.level:
            text = block.text.strip()
            named = _TITLE.search(text)
            title = named.group(1).strip() if named else ""
            act_scene = _ACT_SCENE.search(text)
            chapter = _CHAPTER.search(text)
            book_match = _BOOK.search(text)
            if act_scene:
                act = number_of(act_scene.group(1)) or 1
                scene = number_of(act_scene.group(2)) or 1
                parts.append(ScenePart(act, f"Act {act}", scene, f"Scene {scene}", title))
                continue
            if chapter and kind == "novel":
                word = chapter.group(1).capitalize()
                n = number_of(chapter.group(2)) or (len(parts) + 1)
                if not seen_book:
                    book_label = "Part 1"
                parts.append(ScenePart(book, book_label, n, f"{word} {n}", title))
                continue
            if book_match and kind == "novel":
                seen_book = True
                book = number_of(book_match.group(2)) or (book + 1)
                book_label = f"{book_match.group(1).capitalize()} {book}"
                continue
        if parts:
            parts[-1].blocks.append(block)
    # Keys must be unique even when a document numbers oddly (two "Scene 1" under one act).
    seen: set[str] = set()
    for part in parts:
        while part.key in seen:
            part.number += 100
        seen.add(part.key)
    return parts if len(parts) >= 2 else []


# --- what the model returns for one scene ------------------------------------------------------


class ReadLine(BaseModel):
    kind: LineKind
    speaker: str = ""
    text: str


class ReadRelated(BaseModel):
    kind: RelatedKind
    label: str


class ReadNote(BaseModel):
    #: 1-based number of the line in `lines` that the note is about.
    line: int
    quote: str
    meaning: str
    simple_english: str = ""
    why_it_matters: str
    analysis: str = ""
    related: list[ReadRelated] = Field(default_factory=list)


class ReadRecap(BaseModel):
    what_happened: str = ""
    why_it_matters: str = ""
    quote: str = ""


class SceneRead(BaseModel):
    title: str = ""
    lines: list[ReadLine] = Field(default_factory=list)
    notes: list[ReadNote] = Field(default_factory=list)
    recap: ReadRecap = Field(default_factory=ReadRecap)


SYSTEM = """\
You read one scene (or chapter) of a set text out of a teacher's content document for a GCSE
English Literature website. The document's part for this scene may hold a summary and recap,
plain-English notes, exam analysis, quiz questions, review flags — and the ORIGINAL TEXT of the
scene. Return JSON with:

- `title`: the scene's short title as the document gives it (2-6 words).
- `lines`: the ORIGINAL TEXT only, in order, copied word for word. One item per line of verse,
  stage direction or prose paragraph. `kind` is "speech", "direction" or "paragraph". `speaker` is
  the speaker's name in normal capitals (e.g. "First Witch") on the first line of each speech,
  "" otherwise. Where verse lines are run together, split them back into separate lines. Leave out
  line numbers, page numbers and anything that is not the text itself (summaries, notes, quiz,
  review flags, IDs). Never modernise, correct or add words.
- `notes`: the document's own notes for this scene (plain-English meanings, analysis), each on the
  line its phrase or quotation comes from: `line` is that line's number in your `lines` (1 = the
  first), `quote` the exact words from that line — a complete phrase or sentence, never cut off
  part-way — then `meaning`, `simple_english`, `why_it_matters`, `analysis` and `related` (up to
  two links: kind is theme, context, quotation or character, with a short label such as
  "Themes: Ambition"). Fill every field of every note. Take them from the document where it has
  them; where it does not, write them yourself as an experienced GCSE English teacher:
  `simple_english` explains the meaning to a 13-year-old, `analysis` names the writer's method and
  its effect. If the document has fewer than four notes for a scene, add notes of your own on the
  most important lines, up to six in all.
- `recap`: `what_happened`, `why_it_matters` and `quote` (the key quotation) from the document's
  summary for this scene.

The text, title and recap come only from the document. Never invent, modernise or correct a
line; never quote words that are not in your `lines`.
"""


_NOT_WORD = re.compile(r"[^a-z]+")


def _letters(text: str) -> str:
    """For checking a line is in the source: letters only, so numbers, punctuation and spacing
    from the PDF layout do not matter."""
    return _NOT_WORD.sub("", text.lower().replace("\u2019", "'"))


@dataclass(slots=True)
class SceneResult:
    scene: Scene
    warnings: list[str]
    usage: Usage


async def read_scene(llm: LlmService, article_title: str, part: ScenePart) -> SceneResult:
    source = render(part.blocks)
    prompt = (
        f"Text: {article_title}\nScene: {part.part_label}, {part.label}"
        f"{f' — {part.title}' if part.title else ''}\n\n"
        f"THE DOCUMENT'S PART FOR THIS SCENE:\n{source}\n"
    )
    result = await llm.generate_structured(
        SceneRead,
        [Message("system", SYSTEM), Message("user", prompt)],
        tool="english-hub",
        options=CallOptions(
            temperature=0,
            max_output_tokens=24_000,
            thinking_budget=0,
            tags={"prompt": PROMPT_VERSION, "scene": part.key},
        ),
    )
    read = result.value
    where = f"{part.part_label}, {part.label}"
    warnings: list[str] = []
    haystack = _letters(source)

    kept: list[Line] = []
    index_of: dict[int, int] = {}
    dropped = 0
    for number, line in enumerate(read.lines, start=1):
        words = " ".join(line.text.split())
        letters = _letters(words)
        if not letters:
            continue
        if letters not in haystack:
            dropped += 1
            continue
        index_of[number] = len(kept)
        speaker = " ".join(line.speaker.split()).title() or None
        kept.append(Line(id=f"l{len(kept) + 1}", kind=line.kind, text=words, speaker=speaker))
    if dropped:
        warnings.append(
            f"{where}: {dropped} line(s) were not found word for word in the document and were "
            "left out; check this scene."
        )

    def anchor(quote: str, suggested: int | None) -> int | None:
        """The line a note's quote is really on: the model's choice if the words are there, else
        the first free line holding them (or the line its opening words are on, for a quote that
        runs over two lines). The model's line number alone is not trusted."""
        letters = _letters(quote)
        if not letters:
            return suggested
        if suggested is not None and letters in _letters(kept[suggested].text):
            return suggested
        free = [i for i, line in enumerate(kept) if line.note_id is None]
        for i in free:
            if letters in _letters(kept[i].text):
                return i
        opening = _letters(" ".join(quote.split()[:4]))
        if len(opening) >= 8:
            for i in free:
                if opening in _letters(kept[i].text):
                    return i
        return None

    notes: list[Note] = []
    for draft in read.notes:
        quote = " ".join(draft.quote.split())
        position = anchor(quote, index_of.get(draft.line))
        if position is None:
            continue
        target = kept[position]
        if target.note_id is not None:
            continue
        if not quote or _letters(quote) not in _letters(target.text):
            quote = target.text
        if not (draft.meaning.strip() and draft.why_it_matters.strip()):
            continue
        note = Note(
            id=f"n{len(notes) + 1}",
            quote=quote,
            meaning=draft.meaning.strip(),
            simple_english=draft.simple_english.strip(),
            why_it_matters=draft.why_it_matters.strip(),
            analysis=draft.analysis.strip() or None,
            related=[
                Related(kind=r.kind, label=r.label.strip(), section_key=SECTION_FOR_KIND[r.kind])
                for r in draft.related
                if r.label.strip()
            ][:2],
        )
        notes.append(note)
        target.note_id = note.id

    recap = None
    if read.recap.what_happened.strip():
        quote = read.recap.quote.strip()
        if quote and _letters(quote) not in _letters(" ".join(line.text for line in kept)):
            quote = notes[0].quote if notes else ""
        recap = Recap(
            what_happened=read.recap.what_happened.strip(),
            why_it_matters=read.recap.why_it_matters.strip(),
            quote=quote,
        )

    title = " ".join((read.title or part.title or part.label).split())[:80]
    scene = Scene(
        key=part.key,
        label=part.label,
        title=title,
        location="",
        lines=kept,
        notes=notes,
        recap=recap,
    )
    return SceneResult(scene=scene, warnings=warnings, usage=result.usage)


__all__ = ["ScenePart", "SceneResult", "read_scene", "scene_parts"]
