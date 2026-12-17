"""Deterministic parsing of a set text into parts → scenes → lines (#924).

No model touches the text. A play is split on its ``ACT`` / ``SCENE`` headings; a speech starts at
a speaker name (``MACBETH.`` on its own line, ``MACBETH. So foul…`` inline, or
``Macbeth: So foul…``) and every following line belongs to it until the next speaker; stage
directions (``[Exeunt.]``, ``_Enter Macbeth._``, ``Enter three Witches.``) become their own lines.
A novel is split on its ``CHAPTER`` / ``STAVE`` (and optional ``BOOK`` / ``PART``) headings and
kept as paragraphs.

What it promises: every line of the text after the first heading is in the output, in order, with
its words unchanged. Wrapping markup around a stage direction (brackets, underscores) is dropped,
and a novel's hard-wrapped lines are joined back into their paragraph; nothing else is touched.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from app.tools.english_hub.schemas import Line, Part, Scene, TextKind

_ROMAN = {"I": 1, "V": 5, "X": 10, "L": 50, "C": 100, "D": 500, "M": 1000}
_WORDS = {
    "ONE": 1, "TWO": 2, "THREE": 3, "FOUR": 4, "FIVE": 5, "SIX": 6, "SEVEN": 7, "EIGHT": 8,
    "NINE": 9, "TEN": 10, "ELEVEN": 11, "TWELVE": 12, "FIRST": 1, "SECOND": 2, "THIRD": 3,
    "FOURTH": 4, "FIFTH": 5, "LAST": 0,
}  # fmt: skip

_NUMBER = r"([IVXLCDM]+|\d+|[A-Za-z]+)"
_ACT = re.compile(rf"^ACT\s+{_NUMBER}\b[.:]?\s*(.*)$", re.IGNORECASE)
_SCENE = re.compile(rf"^SCENE\s+{_NUMBER}\b[.:]?\s*(.*)$", re.IGNORECASE)
_SPECIAL_SCENE = re.compile(
    r"^(?:THE\s+)?(PROLOGUE|EPILOGUE|INDUCTION)\b[.:]?\s*(.*)$", re.IGNORECASE
)
#: What sits between "ACT 1" and the scene or title after it: "ACT 1 · SCENE 2 — The Brawl".
_SEPARATOR = re.compile(r"^[\s\u00b7\u2022\u2013\u2014,:;|/.\-]+")
_BOOK = re.compile(rf"^(BOOK|PART|VOLUME)\s+{_NUMBER}\b[.:]?\s*(.*)$", re.IGNORECASE)
_CHAPTER = re.compile(rf"^(CHAPTER|STAVE)\s+{_NUMBER}\b[.:]?\s*(.*)$", re.IGNORECASE)

#: A speaker on a line of their own: ``MACBETH.`` / ``FIRST WITCH`` / ``LADY MACBETH:``.
_SPEAKER_ALONE = re.compile(r"^([A-Z][A-Z\u2019' \-]{0,38}[A-Z])[.:]?$")
#: A speaker at the start of the line: ``MACBETH. So foul and fair…``.
_SPEAKER_INLINE = re.compile(r"^([A-Z][A-Z\u2019' \-]{0,38}[A-Z])[.:]\s+(\S.*)$")
#: A title-case speaker with a colon: ``First Witch: When shall we three meet again?``.
_SPEAKER_COLON = re.compile(r"^([A-Z][a-z\u2019']+(?: [A-Z][a-z\u2019']+){0,3}):\s+(\S.*)$")

_DIRECTION_WORDS = re.compile(
    r"^(Enter|Re-enter|Reenter|Exit|Exeunt|Manet|Thunder|Lightning|Alarum|Alarums|Flourish|"
    r"Sennet|Hautboys|Drum|Drums|Trumpets?|Knock|Knocking|Music|Retreat|Dies|Dying|They fight|"
    r"Aside|Ghost rises|Ghost vanishes|Descends|Vanish|Vanishes)\b"
)

#: Words that look like an all-caps speaker but are not one.
_NOT_SPEAKERS = frozenset({"ACT", "SCENE", "THE END", "FINIS", "DRAMATIS PERSONAE"})


def number_of(token: str) -> int | None:
    """``IV`` → 4, ``12`` → 12, ``ONE`` → 1; ``None`` for anything else."""
    raw = token.strip().upper()
    if raw.isdigit():
        return int(raw)
    if raw in _WORDS:
        return _WORDS[raw]
    if raw and all(ch in _ROMAN for ch in raw):
        total = 0
        for i, ch in enumerate(raw):
            value = _ROMAN[ch]
            nxt = _ROMAN[raw[i + 1]] if i + 1 < len(raw) else 0
            total += -value if value < nxt else value
        return total
    return None


def speaker_name(raw: str) -> str:
    """``FIRST WITCH`` → ``First Witch``; ``LADY MACBETH`` → ``Lady Macbeth``."""
    words = re.split(r"(\s+|-)", raw.strip().rstrip(".:"))
    return "".join(w.capitalize() if w.strip() and w != "-" else w for w in words)


def _unwrap_direction(text: str) -> str | None:
    """The direction's words if the whole line is a stage direction, else ``None``."""
    stripped = text.strip()
    for opening, closing in (("[", "]"), ("(", ")")):
        if stripped.startswith(opening) and stripped.endswith(closing):
            return stripped[1:-1].strip(" _*").strip()
    if len(stripped) > 2 and stripped.startswith("_") and stripped.endswith("_"):
        return stripped.strip("_").strip()
    if _DIRECTION_WORDS.match(stripped) and not stripped.endswith((",", ";")):
        return stripped
    return None


@dataclass
class ParsedText:
    parts: list[Part]
    skipped_front_matter: int = 0
    warnings: list[str] = field(default_factory=list)

    @property
    def scenes(self) -> list[Scene]:
        return [scene for part in self.parts for scene in part.scenes]

    @property
    def line_count(self) -> int:
        return sum(len(scene.lines) for scene in self.scenes)


@dataclass
class _SceneBuilder:
    key: str
    label: str
    location: str
    lines: list[Line] = field(default_factory=list)
    speaker: str | None = None
    #: The speaker's name is shown again on the first line after a direction interrupts them.
    label_next: bool = False
    #: Opened by a SCENE heading. An act with no scene headings (An Inspector Calls) is read in
    #: parts instead, labelled "Part 1", "Part 2"... once the act is done (#1134).
    explicit: bool = True

    def add(self, kind: str, text: str, speaker: str | None = None) -> None:
        self.lines.append(Line(id=f"l{len(self.lines) + 1}", kind=kind, text=text, speaker=speaker))

    def build(self) -> Scene:
        title = self.location.rstrip(".").strip() or self.label
        return Scene(key=self.key, label=self.label, title=title, location=self.location,
                     lines=self.lines)  # fmt: skip


def _clean(text: str) -> list[str]:
    """Normalised line endings and no trailing spaces; a byte-order mark is not part of the text."""
    return [line.rstrip() for line in text.replace("﻿", "").replace("\r\n", "\n").split("\n")]


# --- plays -------------------------------------------------------------------------------------


def parse_play(text: str) -> ParsedText:
    lines = _clean(text)
    parts: list[Part] = []
    result = ParsedText(parts=parts)
    act_no = 0
    scene: _SceneBuilder | None = None
    current_part: Part | None = None
    seen_heading = False
    #: Scene keys already used. A text whose act headings were not recognised restarts its scene
    #: numbers, and two scenes keyed ``1-1`` would fail the import: the second becomes ``1-1-2``.
    used_keys: set[str] = set()
    #: Which acts had scenes without a SCENE heading, to label them as parts at the end.
    implicit: dict[str, list[bool]] = {}
    #: A prologue that comes before the act it opens (Romeo and Juliet's sonnet), held until the
    #: act heading arrives.
    held = Part(key="prologue", label="Prologue", scenes=[])

    def close_scene() -> None:
        nonlocal scene
        if scene is not None and current_part is not None:
            if scene.lines:
                key, n = scene.key, 2
                while key in used_keys:
                    key, n = f"{scene.key}-{n}", n + 1
                used_keys.add(key)
                scene.key = key
                current_part.scenes.append(scene.build())
                implicit.setdefault(current_part.key, []).append(not scene.explicit)
            else:
                result.warnings.append(f"{current_part.label}, {scene.label} has no lines")
        scene = None

    def open_act(number: int) -> bool:
        """Go to act ``number``. False when it is the act already open: a running header, a
        document that repeats the act above each scene, or the act's next part (#1134)."""
        nonlocal current_part, act_no
        if current_part is not None and current_part is not held and act_no == number:
            return False
        close_scene()
        act_no = number
        part_key = f"act-{number}"
        existing = next((p for p in parts if p.key == part_key), None)
        if existing is not None and not existing.scenes:
            # Named before with nothing under it: a contents page. This is the act itself.
            current_part = existing
        else:
            if existing is not None:
                part_key = f"{part_key}-{len(parts) + 1}"
            current_part = Part(key=part_key, label=f"Act {number}", scenes=[])
            parts.append(current_part)
        if held.scenes:
            for prologue in held.scenes:
                prologue.key = f"{number}-prologue"
            current_part.scenes[:0] = held.scenes
            implicit.setdefault(current_part.key, [])[:0] = [False] * len(held.scenes)
            held.scenes = []
            if held in parts:
                parts.remove(held)
        return True

    def open_scene(number: int | None, label: str, location: str, *, explicit: bool = True) -> None:
        nonlocal scene
        if current_part is None:
            open_act(1)
        assert current_part is not None
        close_scene()
        index = number if number is not None else len(current_part.scenes) + 1
        scene = _SceneBuilder(
            key=f"{act_no}-{index}", label=label, location=location.strip(), explicit=explicit
        )

    def open_special(name: str, location: str) -> None:
        nonlocal current_part, act_no
        # Before any act, or under an act that is only an entry in a contents page: it opens the
        # act that follows, not the last one listed (#1134).
        contents_entry = (
            current_part is not None
            and current_part is not held
            and not current_part.scenes
            and scene is None
            and len(parts) >= 2
            and not parts[-2].scenes
        )
        if name != "Epilogue" and (current_part is None or contents_entry):
            close_scene()
            if held not in parts:
                parts.append(held)
            current_part, act_no = held, 0
        elif current_part is None:
            open_act(1)
        open_scene(None, name, location)
        assert scene is not None
        scene.key = f"{act_no}-{name.lower()}"

    for raw in lines:
        stripped = raw.strip()
        if not stripped:
            continue

        act = _ACT.match(stripped)
        if act and number_of(act.group(1)) is not None:
            seen_heading = True
            moved = open_act(number_of(act.group(1)) or len(parts) + 1)
            rest = _SEPARATOR.sub("", act.group(2)).strip()
            inner = _SCENE.match(rest)
            special_inner = _SPECIAL_SCENE.match(rest)
            if inner and number_of(inner.group(1)) is not None:
                n = number_of(inner.group(1))
                open_scene(n, f"Scene {n}", _SEPARATOR.sub("", inner.group(2)))
            elif special_inner:
                open_special(special_inner.group(1).capitalize(), special_inner.group(2))
            elif rest and (moved or (scene is not None and scene.lines)):
                # "ACT 1 — The Dinner Party": an act read in titled parts, not scenes.
                open_scene(None, "Scene", rest, explicit=False)
            continue

        scene_heading = _SCENE.match(stripped)
        if scene_heading and number_of(scene_heading.group(1)) is not None:
            seen_heading = True
            n = number_of(scene_heading.group(1))
            open_scene(n, f"Scene {n}", _SEPARATOR.sub("", scene_heading.group(2)))
            continue

        special = _SPECIAL_SCENE.match(stripped)
        if special and len(stripped) < 60:
            seen_heading = True
            open_special(special.group(1).capitalize(), special.group(2))
            continue

        if not seen_heading:
            result.skipped_front_matter += 1
            continue
        if scene is None:
            # Lines between an ACT heading and its first SCENE (a chorus, say) are a scene too.
            open_scene(None, "Scene", "", explicit=False)
        assert scene is not None

        direction = _unwrap_direction(stripped)
        if direction is not None:
            scene.add("direction", direction)
            scene.label_next = scene.speaker is not None
            continue

        alone = _SPEAKER_ALONE.match(stripped)
        if (
            alone
            and alone.group(1).strip() not in _NOT_SPEAKERS
            and len(alone.group(1).split()) <= 5
        ):
            scene.speaker = speaker_name(alone.group(1))
            scene.label_next = True
            continue

        inline = _SPEAKER_INLINE.match(stripped) or _SPEAKER_COLON.match(stripped)
        if inline and inline.group(1).strip() not in _NOT_SPEAKERS:
            scene.speaker = speaker_name(inline.group(1))
            scene.add("speech", inline.group(2).strip(), speaker=scene.speaker)
            scene.label_next = False
            continue

        if scene.speaker is None:
            scene.add("paragraph", stripped)
            continue
        scene.add("speech", stripped, speaker=scene.speaker if scene.label_next else None)
        scene.label_next = False

    close_scene()
    result.parts = [part for part in parts if part.scenes]
    # Scenes without a SCENE heading: one in an act is "Scene 1"; several are the act's parts.
    for part in result.parts:
        flags = implicit.get(part.key, [])
        unheaded = [s for s, flag in zip(part.scenes, flags, strict=False) if flag]
        only = len(unheaded) == len(part.scenes)
        for number, unnamed in enumerate(unheaded, start=1):
            if only:
                unnamed.label = f"Part {number}" if len(unheaded) > 1 else "Scene 1"
            else:
                # Lines before an act's first SCENE heading (a chorus): never a second "Scene 1".
                unnamed.label = "Opening" if len(unheaded) == 1 else f"Opening {number}"
            if unnamed.title in ("Scene", ""):
                unnamed.title = unnamed.label
    if not result.parts:
        result.warnings.append("No ACT or SCENE headings were found")
    return result


# --- novels ------------------------------------------------------------------------------------


def parse_novel(text: str) -> ParsedText:
    lines = _clean(text)
    parts: list[Part] = []
    result = ParsedText(parts=parts)
    current_part: Part | None = None
    chapter: _SceneBuilder | None = None
    paragraph: list[str] = []
    seen_heading = False

    def flush() -> None:
        if paragraph and chapter is not None:
            chapter.add("paragraph", " ".join(paragraph))
        paragraph.clear()

    def close_chapter() -> None:
        nonlocal chapter
        flush()
        if chapter is not None and current_part is not None:
            if chapter.lines:
                current_part.scenes.append(chapter.build())
            else:
                result.warnings.append(f"{chapter.label} has no text")
        chapter = None

    def open_part(kind: str, number: int) -> None:
        nonlocal current_part
        close_chapter()
        current_part = Part(key=f"part-{len(parts) + 1}", label=f"{kind} {number}", scenes=[])
        parts.append(current_part)

    for raw in lines:
        stripped = raw.strip()
        book = _BOOK.match(stripped) if stripped else None
        if book and number_of(book.group(2)) is not None:
            seen_heading = True
            open_part(book.group(1).capitalize(), number_of(book.group(2)) or len(parts) + 1)
            continue
        heading = _CHAPTER.match(stripped) if stripped else None
        if heading and number_of(heading.group(2)) is not None:
            seen_heading = True
            if current_part is None:
                open_part("Part", 1)
            assert current_part is not None
            close_chapter()
            kind = heading.group(1).capitalize()
            n = number_of(heading.group(2)) or len(current_part.scenes) + 1
            chapter = _SceneBuilder(
                key=f"{len(parts)}-{len(current_part.scenes) + 1}",
                label=f"{kind} {n}",
                location=heading.group(3).strip(" .:"),
            )
            continue
        if not seen_heading:
            if stripped:
                result.skipped_front_matter += 1
            continue
        if chapter is None:
            continue
        if not stripped:
            flush()
            continue
        paragraph.append(stripped)

    close_chapter()
    result.parts = [part for part in parts if part.scenes]
    if not result.parts:
        result.warnings.append("No CHAPTER or STAVE headings were found")
    return result


def parse(text: str, kind: TextKind) -> ParsedText:
    """Parse as asked; a "play" with no act or scene headings is retried as a novel."""
    if kind == "play":
        parsed = parse_play(text)
        if parsed.parts:
            return parsed
        novel = parse_novel(text)
        if novel.parts:
            novel.warnings.insert(0, "No ACT or SCENE headings were found; read as chapters")
            return novel
        return parsed
    return parse_novel(text)


__all__ = ["ParsedText", "number_of", "parse", "parse_novel", "parse_play", "speaker_name"]
