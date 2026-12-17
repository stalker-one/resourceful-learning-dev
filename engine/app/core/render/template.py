"""A school's own worksheet template: the key-stage tokens, overridden where they want (#200).

The tokens in :mod:`app.core.render.key_stage` are what a worksheet looks like when nobody has
said otherwise. A school can say otherwise: its own logo and colours, larger type for a class that
needs it, marks hidden at KS3, a different word for the challenge. This module is that override —
a small, entirely optional patch on top of a token set, stored by the server and handed to the
renderer with the document.

Nothing here decides *which* template applies; that is the server's job (school, key stage, year
group, subject). The engine only ever receives one and applies it.
"""

from __future__ import annotations

import dataclasses
import hashlib
import json
from typing import Any, Literal

from pydantic import Field, model_validator

from app.core.render.blocks import (
    QUESTION_BLOCKS,
    BlockColour,
    BlockKind,
    BlockSource,
    Span,
)
from app.core.render.key_stage import AnswerSpace, KeyStageTokens, SectionStyle, number
from app.core.render.pictures import PictureAlign, PictureRole
from app.core.schemas.question import CamelModel


class BrandOverride(CamelModel):
    """The school's own name on the page. Every field is optional."""

    name: str | None = Field(default=None, max_length=80)
    tagline: str | None = Field(default=None, max_length=120)
    #: An absolute URL the renderer can fetch; a data URI also works for an offline render.
    logo_url: str | None = Field(default=None, max_length=1024)
    primary: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")
    ink: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")
    accent_soft: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")


class TypeOverride(CamelModel):
    """Type sizes in points, and the line height that goes with them."""

    body_pt: float | None = Field(default=None, ge=6, le=36)
    heading_pt: float | None = Field(default=None, ge=10, le=60)
    section_pt: float | None = Field(default=None, ge=8, le=40)
    small_pt: float | None = Field(default=None, ge=5, le=24)
    line_height: float | None = Field(default=None, ge=1, le=2.5)


class SpacingOverride(CamelModel):
    """How much air the page has, in millimetres."""

    section_gap_mm: float | None = Field(default=None, ge=0, le=30)
    question_gap_mm: float | None = Field(default=None, ge=0, le=30)
    page_margin_mm: float | None = Field(default=None, ge=6, le=30)


class SectionsOverride(CamelModel):
    """How a section announces itself."""

    style: SectionStyle | None = None
    columns: int | None = Field(default=None, ge=1, le=2)
    panel_tints: list[str] | None = Field(default=None, max_length=6)
    #: ``per-panel`` gives a) b) c) inside each panel, ``continuous`` numbers the whole sheet.
    numbering: str | None = Field(default=None, pattern=r"^(per-panel|continuous)$")


class AnswersOverride(CamelModel):
    space: AnswerSpace | None = None
    box_mm: float | None = Field(default=None, ge=4, le=40)
    lines_per_mark: float | None = Field(default=None, ge=0.5, le=4)


class InstructionsOverride(CamelModel):
    words: int | None = Field(default=None, ge=3, le=60)
    tone: str | None = Field(default=None, max_length=160)


#: The four corners a mascot may sit in (#291). All four are places in the flow of the page, not
#: coordinates: a mascot that is laid out cannot land on a question, which is what positioning it
#: absolutely did (#262).
MascotPosition = Literal["top-left", "top-right", "bottom-left", "bottom-right"]


class ShowOverride(CamelModel):
    """The furniture: on, off, or leave it to the key stage."""

    marks: bool | None = None
    self_check: bool | None = None
    mascot: bool | None = None
    #: Which corner it sits in. Absent keeps the top of the sheet, where it has always been.
    mascot_position: MascotPosition | None = None
    objective: bool | None = None
    meta_strip: bool | None = None
    key_skills: bool | None = None
    next_steps: bool | None = None
    well_done: bool | None = None


class BlockChoice(CamelModel):
    """One block as a school placed it: whether it appears, how wide, and what it is called.

    The list is the sheet (#263). It decides what the generator is asked for, in what order, and
    nothing outside it is written or printed — so a teacher who places *Multiple Choice* and
    *Short Questions* gets those two and no more. A kind may be placed more than once, each
    placing its own panel with its own heading, settings and picture, which is why :attr:`id`
    rather than :attr:`kind` is what the rest of the system refers to.
    """

    #: This placing's own identity. A template saved before blocks could repeat has none, and
    #: :class:`WorksheetTemplate` fills it in from the kind.
    id: str = Field(default="", max_length=64)
    kind: BlockKind
    #: ``False`` removes the block from the sheet. Absent means keep it.
    show: bool | None = None
    #: Force the width instead of letting the content decide.
    span: Span | None = None
    #: A school's own heading for the block, e.g. "Warm up" for the short questions.
    title: str | None = Field(default=None, max_length=60)
    #: Where the content comes from (#242). ``dynamic`` — the default and the point of the tool —
    #: means the block is generated for whatever the learner picked. ``static`` pins content the
    #: school wrote once and the generator leaves alone.
    source: BlockSource | None = None
    #: The fixed content, when :attr:`source` is ``static``.
    content: str | None = Field(default=None, max_length=2000)
    #: Narrow a dynamic block to one subject, leaving the rest of the sheet as chosen.
    subject_id: int | None = None
    #: Narrow a dynamic block to one topic.
    topic_id: int | None = None
    #: How many columns this block lays its questions in, overriding the sheet default.
    columns: int | None = Field(default=None, ge=1, le=3)
    #: ``False`` keeps figures out of this block even where the question would carry one.
    images: bool | None = None
    #: Which of the key stage's accents the block prints in.
    colour: BlockColour | None = None


class TemplateImage(CamelModel):
    """A picture a teacher uploaded against the template (#245).

    The school owns where it goes and what it is for; it does not own the sheet's own figures,
    which the generator attaches to the questions that need them.
    """

    url: str = Field(max_length=1024)
    alt: str = Field(default="", max_length=120)
    #: ``mascot`` sits in the header corner, ``decoration`` is scattered into blocks,
    #: ``counter`` is repeated inside a counting question.
    role: PictureRole = "decoration"
    align: PictureAlign = "auto"
    #: Pin it to one placed block instead of letting it be spread. The id of that block, so two
    #: Short Questions panels can carry different pictures (#263).
    block_id: str | None = Field(default=None, max_length=64)
    #: How a template written before blocks could repeat pinned a picture: to the first block of
    #: this kind. Still honoured, still saved by nothing new.
    block_kind: BlockKind | None = None


class WorksheetTemplate(CamelModel):
    """One school's worksheet template. Every part is optional; what is absent keeps its default."""

    #: Where it came from, for the footer of a rendered sheet and for support questions.
    id: str = ""
    name: str = ""
    version: int = 1
    brand: BrandOverride = Field(default_factory=BrandOverride)
    type: TypeOverride = Field(default_factory=TypeOverride)
    spacing: SpacingOverride = Field(default_factory=SpacingOverride)
    sections: SectionsOverride = Field(default_factory=SectionsOverride)
    answers: AnswersOverride = Field(default_factory=AnswersOverride)
    instructions: InstructionsOverride = Field(default_factory=InstructionsOverride)
    show: ShowOverride = Field(default_factory=ShowOverride)
    #: The blocks in the order the school arranged them (#224), and what the sheet is made of
    #: (#263). Absent — not empty — keeps the key stage's own plan, which is what a worksheet
    #: generated without a template uses.
    blocks: list[BlockChoice] | None = None
    #: Pictures the teacher uploaded against this template, spread by :func:`scatter` (#245).
    images: list[TemplateImage] = Field(default_factory=list)
    challenge_label: str | None = Field(default=None, max_length=40)
    footer_tagline: str | None = Field(default=None, max_length=120)

    @model_validator(mode="after")
    def _name_every_block(self) -> WorksheetTemplate:
        """Give each placed block an id, so two of a kind are still two things (#263).

        A template saved before blocks could repeat has none; its kind is its id, which is also
        what its pictures were pinned by. A collision — two blocks that both want ``challenge`` —
        takes a suffix, so the ids stay unique however the list was written.
        """
        seen: set[str] = set()
        for position, block in enumerate(self.blocks or ()):
            name = block.id or block.kind
            if name in seen:
                name = f"{block.kind}-{position + 1}"
            while name in seen:
                name = f"{name}x"
            seen.add(name)
            block.id = name
        return self

    def question_blocks(self) -> list[BlockChoice]:
        """The placed blocks that hold questions, in order — the sections of the sheet (#263).

        Furniture (the title, the worked example, the challenge, the panels at the foot) is not
        here: it is switched on by being placed, not filled with questions.
        """
        return [
            block
            for block in (self.blocks or ())
            if block.kind in QUESTION_BLOCKS and block.show is not False
        ]

    def apply(self, tokens: KeyStageTokens) -> KeyStageTokens:
        """The key stage's tokens with this template's overrides on top."""
        changes: dict[str, Any] = {}

        for source, field, target in (
            (self.type, "body_pt", "body_pt"),
            (self.type, "heading_pt", "heading_pt"),
            (self.type, "section_pt", "section_pt"),
            (self.type, "small_pt", "small_pt"),
            (self.type, "line_height", "line_height"),
            (self.spacing, "section_gap_mm", "section_gap_mm"),
            (self.spacing, "question_gap_mm", "question_gap_mm"),
            (self.sections, "style", "section_style"),
            (self.sections, "columns", "columns"),
            (self.answers, "space", "answer_space"),
            (self.answers, "box_mm", "answer_box_mm"),
            (self.answers, "lines_per_mark", "answer_lines_per_mark"),
            (self.instructions, "words", "instruction_words"),
            (self.instructions, "tone", "instruction_tone"),
            (self.show, "marks", "show_marks"),
            (self.show, "self_check", "show_self_check"),
            (self.show, "mascot", "show_mascot"),
            (self.show, "objective", "show_objective"),
            (self.show, "meta_strip", "show_meta_strip"),
            (self.show, "key_skills", "show_key_skills"),
            (self.show, "next_steps", "show_next_steps"),
            (self.show, "well_done", "show_well_done"),
        ):
            value = getattr(source, field)
            if value is not None:
                changes[target] = value

        if self.sections.panel_tints is not None:
            changes["panel_tints"] = tuple(self.sections.panel_tints)
        if self.challenge_label:
            changes["challenge_label"] = self.challenge_label

        return dataclasses.replace(tokens, **changes) if changes else tokens

    @property
    def numbering(self) -> str | None:
        """``per-panel`` or ``continuous`` when the school has an opinion, otherwise None."""
        return self.sections.numbering

    def css(self) -> str:
        """The parts a token set cannot carry: brand colours and the page margin."""
        rules: list[str] = []
        variables = {
            "--accent": self.brand.primary,
            "--ink": self.brand.ink,
            "--accent-soft": self.brand.accent_soft,
            "--bar": self.brand.primary,
        }
        body = " ".join(f"{name}: {value};" for name, value in variables.items() if value)
        if body:
            # `html[data-theme]`, not `:root`: the theme blocks in print.css are themselves
            # `html[data-theme="colourful"]`, which outranks `:root`, so a school that set its
            # brand colour watched the sheet keep printing the platform blue (#245). Same
            # specificity and later in the file, so the school wins.
            rules.append(f"html[data-theme] {{ {body} }}")
        if self.spacing.page_margin_mm is not None:
            rules.append(f"@page {{ margin: {number(self.spacing.page_margin_mm)}mm; }}")
        return "\n".join(rules)

    def fingerprint(self) -> str:
        """A short hash of everything that changes the page, for the render cache key."""
        payload = json.dumps(
            self.model_dump(mode="json", by_alias=True, exclude={"name"}),
            sort_keys=True,
            separators=(",", ":"),
        )
        digest = hashlib.sha1(payload.encode("utf-8"), usedforsecurity=False)
        return digest.hexdigest()[:16]


#: What a template looks like when a school has not made one: nothing overridden.
DEFAULT_TEMPLATE = WorksheetTemplate()


def parse_template(value: dict[str, Any] | WorksheetTemplate | None) -> WorksheetTemplate | None:
    """A template from the wire, or None when the request did not send one."""
    if value is None:
        return None
    if isinstance(value, WorksheetTemplate):
        return value
    return WorksheetTemplate.model_validate(value)


__all__ = [
    "DEFAULT_TEMPLATE",
    "AnswersOverride",
    "BrandOverride",
    "InstructionsOverride",
    "SectionsOverride",
    "ShowOverride",
    "SpacingOverride",
    "TypeOverride",
    "WorksheetTemplate",
    "parse_template",
]
