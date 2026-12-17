"""The twelve blocks a worksheet is built from (#222).

A sheet is not a list of questions, it is a sequence of named panels: a header, a worked example,
some question blocks, a challenge, a well done panel, a self assessment. The client's design calls
them blocks and the template designer's palette lists exactly these twelve, so the names, their
order down the page and the one-line descriptions live here and nowhere else — the renderer stamps
them onto the markup, the tool serves the catalogue to the server, and the designer draws its
palette from it.

Width is the other half of the story. A block takes half a row by default, so two sit side by side;
one whose content needs the measure — a worked example with a long method, a question carrying a
wide figure, a set of things to match up — takes the whole row. ``print.css`` turns that into
``grid-column`` (#221).
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from typing import Any, Literal

BlockKind = Literal[
    "title",
    "worked-example",
    "short-questions",
    "picture-question",
    "word-problem",
    "fill-in-the-blanks",
    "multiple-choice",
    "matching",
    "table",
    "true-false",
    "multi-select",
    "challenge",
    "tip",
    "well-done",
    "self-assessment",
]

Span = Literal["full", "half"]

#: Where a block's content comes from (#242). ``dynamic`` is the point of the tool — the block is
#: generated for whatever key stage, year, subject and topic the learner picked, so one template
#: serves every lesson. ``static`` is content a school wrote once, which the generator leaves be.
BlockSource = Literal["dynamic", "static"]

#: The accents a block may print in. Named rather than free colour, so a sheet a school has
#: rearranged still reads as one family and still meets the contrast the key stage was built for.
BlockColour = Literal["primary", "accent", "success", "warning", "muted"]

#: Which part of the designer's palette a block belongs to: the question types, the things that
#: help a learner along, and the bits that make a primary sheet fun.
BlockGroup = Literal["questions", "support", "fun"]

#: The blocks that hold questions, and so become sections of the sheet (#263). The rest is
#: furniture: a title, a worked example, a hint box, a challenge, the panels at the foot. A
#: school places furniture to switch it on; a question block it places is written for.
QUESTION_BLOCKS: frozenset[str] = frozenset(
    {
        "short-questions",
        "picture-question",
        "word-problem",
        "fill-in-the-blanks",
        "multiple-choice",
        "matching",
        "table",
        "true-false",
        "multi-select",
        # The challenge is a question block too (#264): one or two harder questions that stretch a
        # confident learner, not the single line of encouragement it used to print.
        "challenge",
    }
)


@dataclass(frozen=True, slots=True)
class BlockSpec:
    """One entry in the palette: what it is called and what it is for."""

    kind: BlockKind
    label: str
    description: str
    group: BlockGroup


BLOCKS: Mapping[BlockKind, BlockSpec] = {
    spec.kind: spec
    for spec in (
        BlockSpec("title", "Title / Header", "Name, date, subject, logo", "support"),
        BlockSpec("worked-example", "Worked Example", "Step by step explanation", "support"),
        BlockSpec("short-questions", "Short Questions", "E.g. 4 + 5 = ?", "questions"),
        BlockSpec(
            "picture-question", "Picture Question", "Use images, counters or diagrams", "questions"
        ),
        BlockSpec("word-problem", "Word Problem", "Story based questions", "questions"),
        BlockSpec(
            "fill-in-the-blanks", "Fill in the Blanks", "Missing numbers or words", "questions"
        ),
        BlockSpec("multiple-choice", "Multiple Choice", "Choose the correct answer", "questions"),
        BlockSpec("matching", "Matching", "Match items, pairs or labels", "questions"),
        BlockSpec("table", "Complete the Table", "A table with cells to fill in", "questions"),
        BlockSpec("true-false", "True or False", "Judge each statement", "questions"),
        BlockSpec("multi-select", "Tick Two", "More than one answer is correct", "questions"),
        BlockSpec("challenge", "Challenge Box", "Harder question to stretch", "questions"),
        BlockSpec("tip", "Tip / Hint Box", "Help, hints or key information", "support"),
        BlockSpec("well-done", "Well Done Panel", "End of worksheet message", "fun"),
        # Feedback, not self assessment: the challenge block is where a learner finds out what
        # they can do, and this one asks how the sheet itself felt (#264).
        BlockSpec("self-assessment", "Feedback", "How the sheet felt - emojis or rating", "fun"),
    )
}

#: The order blocks appear down a sheet. The question blocks sit between the worked example and
#: the challenge in whatever order the key stage's section plan asked for them, so they share a
#: rank here; everything else has its fixed place.
BLOCK_ORDER: Sequence[BlockKind] = (
    "title",
    "worked-example",
    "tip",
    "short-questions",
    "picture-question",
    "fill-in-the-blanks",
    "multiple-choice",
    "matching",
    "table",
    "true-false",
    "multi-select",
    "word-problem",
    "challenge",
    "well-done",
    "self-assessment",
)

#: A stem this long is prose, not a sum, and reads badly in half a row.
_LONG_STEM = 140
#: Figures that are drawn wide; a narrow one (a shape, a clock) is happy in half a row.
_WIDE_FIGURES = frozenset({"bar-chart", "number-line", "table", "grid", "graph"})
#: What a gap in a sentence looks like once the model has written it.
_BLANK_MARKERS = ("___", "____", "□", "……")


def classify(questions: Sequence[Any]) -> BlockKind:
    """The kind of block a set of questions makes.

    Ordered by how much the shape of the question tells us: options make it multiple choice
    whatever else is true, a figure makes it a picture question, a gap makes it fill in the
    blanks, and a long stem makes it a word problem. Anything left is short questions, which is
    what most of a maths sheet is.
    """
    if not questions:
        return "short-questions"
    if any(_get(q, "options") for q in questions):
        return "multiple-choice"
    if any(_get(q, "figure") for q in questions):
        return "picture-question"
    stems = [str(_get(q, "stem") or "") for q in questions]
    if any(marker in stem for stem in stems for marker in _BLANK_MARKERS):
        return "fill-in-the-blanks"
    if any(len(stem) > _LONG_STEM for stem in stems):
        return "word-problem"
    return "short-questions"


def span_for(kind: BlockKind, questions: Sequence[Any] = (), *, is_primary: bool = False) -> Span:
    """Whether a block takes the whole row or half of it.

    Half is the default, because two panels side by side is what the sheet is designed around.
    A block asks for the full measure when its content would be cramped: a matching exercise, a
    wide figure, prose that runs on, or — past primary, where methods get long — a worked example.
    """
    if kind == "matching":
        return "full"
    if kind == "worked-example":
        return "half" if is_primary else "full"
    if any(_figure_is_wide(_get(q, "figure")) for q in questions):
        return "full"
    if any(len(str(_get(q, "stem") or "")) > _LONG_STEM for q in questions):
        return "full"
    return "half"


def _figure_is_wide(figure: Any) -> bool:
    if not isinstance(figure, dict):
        return False
    return str(figure.get("type", "")) in _WIDE_FIGURES


def _get(question: Any, field: str) -> Any:
    """Read a field from a question whether it arrives as a model or as plain JSON."""
    if isinstance(question, dict):
        return question.get(field)
    return getattr(question, field, None)


def catalogue() -> list[dict[str, str]]:
    """The palette, in the order blocks appear on a sheet — what the designer (#224) draws."""
    return [
        {
            "kind": spec.kind,
            "label": spec.label,
            "description": spec.description,
            "group": spec.group,
        }
        for spec in (BLOCKS[kind] for kind in BLOCK_ORDER)
    ]


def kind_of(section: Any, questions: Sequence[Any]) -> BlockKind:
    """The block a section is: what it was generated as if it says so, otherwise a guess (#263)."""
    named = str(_field(section, "block") or "")
    if named in BLOCKS:
        return named  # type: ignore[return-value]
    return classify(questions)


def _entry(section: Any, position: int, *, is_primary: bool) -> dict[str, Any]:
    questions = _field(section, "questions") or []
    kind = kind_of(section, questions)
    return {
        "id": kind,
        "section": section,
        "kind": kind,
        "span": span_for(kind, questions, is_primary=is_primary),
        "title": _field(section, "title"),
        "columns": None,
        "colour": None,
        "images": True,
        "source": "dynamic",
        "content": None,
        "position": position,
    }


def _take(spare: list[dict[str, Any]], block_id: str, kind: str) -> dict[str, Any] | None:
    """The section generated for this block: its own, else the first unclaimed one of its kind."""
    if block_id:
        for entry in spare:
            if str(_field(entry["section"], "blockId") or "") == block_id:
                spare.remove(entry)
                return entry
    for entry in spare:
        if entry["kind"] == kind:
            spare.remove(entry)
            return entry
    return None


def arrange(
    sections: Sequence[Any],
    choices: Sequence[Any] | None = None,
    *,
    is_primary: bool = False,
) -> list[dict[str, Any]]:
    """The question panels of a sheet, as the school's template arranged them (#224, #263).

    Each entry is a section plus the block it is, the width it will take and the heading to
    print. Without a template — a worksheet generated for a learner with nothing configured —
    the sheet keeps the order the key stage's plan produced.

    With one, the placed blocks *are* the sheet: one panel per placed block, in that order, and
    nothing else. The sections were generated for those blocks, since the plan is built from the
    same list, so each finds its own by id; an older document rendered under a newer template
    falls back to matching by kind. A section that matches no placed block is not printed, which
    is the point — a teacher who placed two blocks asked for two.
    """
    planned = [
        _entry(section, position, is_primary=is_primary)
        for position, section in enumerate(sections)
    ]
    listed = [
        choice for choice in (choices or ()) if str(_field(choice, "kind") or "") in QUESTION_BLOCKS
    ]
    if not listed:
        # Either no template at all, or one that arranges only furniture; the questions keep the
        # order they were planned in rather than disappearing. Switching every one of them off is
        # a different thing from never having listed any, and says print no question panels.
        return planned
    placed = [choice for choice in listed if _field(choice, "show") is not False]

    spare = list(planned)
    kept: list[dict[str, Any]] = []
    for choice in placed:
        kind = str(_field(choice, "kind") or "")
        entry = _take(spare, str(_field(choice, "id") or ""), kind)
        if entry is None:
            # The sheet holds nothing for this block. An empty panel would read as a mistake, and
            # with the plan built from this same list it cannot happen on a freshly made sheet.
            continue
        entry["id"] = str(_field(choice, "id") or kind)
        entry["kind"] = kind
        entry["span"] = _field(choice, "span") or entry["span"]
        entry["title"] = _field(choice, "title") or entry["title"]
        # What the school may say about the block itself (#242). The content is not on this
        # list: the questions, their difficulty and their marks are the generator's and the
        # curriculum's, and a school retyping them is how a sheet stops matching its topic.
        entry["columns"] = _field(choice, "columns")
        entry["colour"] = _field(choice, "colour")
        entry["images"] = _field(choice, "images") is not False
        entry["source"] = _field(choice, "source") or "dynamic"
        entry["content"] = _field(choice, "content")
        kept.append(entry)
    return kept


def pack(entries: Sequence[dict[str, Any]], columns: int = 2) -> list[dict[str, Any]]:
    """Close the gaps a row of half-width blocks leaves behind (#290).

    Blocks are laid out in a grid of ``columns``. A half-width block takes one column and expects
    a neighbour; when it has none — it is last, or the block beside it asked for the whole row —
    the other half of its row prints as white space, which reads as something missing rather than
    as a layout. So a half with no partner takes the row it is already occupying.

    The order never changes: a teacher placed these blocks in this order, and widening one is not
    a reason to move it.
    """
    if columns < 2:
        return [dict(entry, span="full") for entry in entries]
    packed = [dict(entry) for entry in entries]
    row: list[dict[str, Any]] = []
    for entry in packed:
        if entry.get("span") == "full":
            # Whatever was waiting for a neighbour is not getting one.
            if len(row) == 1:
                row[0]["span"] = "full"
            row = []
            continue
        row.append(entry)
        if len(row) == columns:
            row = []
    if len(row) == 1:
        row[0]["span"] = "full"
    return packed


def shows(choices: Sequence[Any] | None, kind: str, *, default: bool = True) -> bool:
    """Whether a piece of furniture prints.

    With no arrangement the key stage decides, as it always has — ``default`` is its answer. With
    one, the sheet is what was placed (#263): a well done panel appears because a teacher put it
    there, and does not appear because they did not.

    Placing it overrules the key stage, which is the point of placing it (#264). A KS3 sheet has
    no well done panel by default; a teacher who drags one onto the layout has said they want one
    on this template, and watching it do nothing is how the control looks broken.
    """
    if not choices:
        return default
    for choice in choices:
        if str(_field(choice, "kind") or "") == kind:
            return _field(choice, "show") is not False
    return False


def _field(item: Any, name: str) -> Any:
    """Read a field whether it arrives as a model or as plain JSON."""
    if isinstance(item, dict):
        return item.get(name)
    return getattr(item, name, None)


__all__ = [
    "BLOCKS",
    "BLOCK_ORDER",
    "QUESTION_BLOCKS",
    "BlockGroup",
    "BlockKind",
    "BlockSpec",
    "Span",
    "arrange",
    "catalogue",
    "classify",
    "kind_of",
    "pack",
    "shows",
    "span_for",
]
