"""``english-hub`` contract: a set text imported into the English Hub's full-text shape (#924).

The shape is the #923 contract the client already renders (``client/src/features/english-hub/
types.ts``): **parts** group **scenes**, a scene holds **lines**, and some lines point at a
**note**. Plays and novels share it: a part is an act (or a book / stave), a scene is one reading
page (a scene, or a chapter), a line is a line of verse, a stage direction or a paragraph.

Everything the model writes is a draft. The lines themselves never come from the model — they are
parsed from the source, so they cannot be reworded, reordered or lost.
"""

from __future__ import annotations

from typing import Literal

from pydantic import Field, model_validator
from pydantic_core import PydanticCustomError

from app.core.schemas.question import CamelModel

TextKind = Literal["play", "novel"]
LineKind = Literal["speech", "direction", "paragraph"]
RelatedKind = Literal["theme", "context", "quotation", "character"]

#: The English Hub page each related-link kind opens. The model names the kind; the section key
#: is ours, so a note can never link to a page that does not exist.
SECTION_FOR_KIND: dict[str, str] = {
    "theme": "themes",
    "context": "context",
    "quotation": "quotations",
    "character": "characters",
}

#: Every English Hub section key a note may link to (the seeded learner nav).
SECTION_KEYS = frozenset(
    {
        "overview",
        "full-text",
        "act-by-act",
        "characters",
        "themes",
        "context",
        "quotations",
        "essay-plans",
        "extract-walkthrough",
    }
)

#: Notes the model is asked for per scene. Enough to cover the lines an exam asks about; more is
#: noise in the margin of a page a learner is trying to read.
NOTES_PER_SCENE = (4, 8)


# --- what the server sends ---------------------------------------------------------------------


class SourceDocument(CamelModel):
    """An uploaded file, base64-encoded. The extension picks the reader (PDF, Word, PowerPoint)."""

    filename: str = Field(min_length=1, max_length=200)
    content_base64: str = Field(min_length=1)


class ImportInput(CamelModel):
    """One set text to import: either its words, or the document they are in."""

    article_title: str = Field(min_length=1, max_length=200)
    kind: TextKind = "play"
    text: str | None = None
    document: SourceDocument | None = None
    #: Off for a quick structural preview (no model calls, no cost).
    with_notes: bool = True

    @model_validator(mode="after")
    def _one_source(self) -> ImportInput:
        if bool(self.text and self.text.strip()) == bool(self.document):
            # Not ValueError: that keeps the exception object in the error, which the engine's
            # error handler cannot serialise, so a bad request answered 500 instead of 422.
            raise PydanticCustomError("invalid_input", "send exactly one of `text` or `document`")
        return self


# --- the full-text shape (#923) ----------------------------------------------------------------


class Line(CamelModel):
    id: str
    kind: LineKind
    #: Set on the first line of a speech; later lines of the same speech leave it out.
    speaker: str | None = None
    text: str
    note_id: str | None = None


class Related(CamelModel):
    kind: RelatedKind
    label: str
    section_key: str


class Note(CamelModel):
    id: str
    quote: str
    meaning: str
    simple_english: str
    why_it_matters: str
    analysis: str | None = None
    related: list[Related] = Field(default_factory=list)


class Recap(CamelModel):
    what_happened: str
    why_it_matters: str
    quote: str
    #: Where "Check My Understanding" goes; set by the server once a quiz exists.
    check_href: str | None = None


class Scene(CamelModel):
    key: str
    label: str
    title: str
    location: str = ""
    lines: list[Line]
    notes: list[Note] = Field(default_factory=list)
    recap: Recap | None = None


class Part(CamelModel):
    key: str
    label: str
    scenes: list[Scene]


class ImportStats(CamelModel):
    parts: int
    scenes: int
    lines: int
    notes: int
    #: Lines before the first act or chapter (title page, cast list) that are not the text.
    skipped_front_matter: int = 0


class FullTextImport(CamelModel):
    """The draft an admin reviews. ``status`` is always ``draft``: nothing publishes from here."""

    article_title: str
    kind: TextKind
    status: Literal["draft"] = "draft"
    parts: list[Part]
    stats: ImportStats
    warnings: list[str] = Field(default_factory=list)


# --- what the model writes for one scene -------------------------------------------------------


class DraftRelated(CamelModel):
    kind: RelatedKind
    label: str


class DraftNote(CamelModel):
    """A note on one line. ``line_id`` must be one of the ids the scene was sent with."""

    line_id: str
    quote: str
    meaning: str
    simple_english: str
    why_it_matters: str
    analysis: str = ""
    related: list[DraftRelated] = Field(default_factory=list)


class DraftRecap(CamelModel):
    what_happened: str
    why_it_matters: str
    quote: str


class SceneDraft(CamelModel):
    """The model's whole answer for one scene: a short title, notes and a recap."""

    title: str
    notes: list[DraftNote] = Field(default_factory=list)
    recap: DraftRecap


# --- quizzes (#927) ----------------------------------------------------------------------------

QuizKind = Literal["check", "final"]
SkillTag = Literal["Recall", "Understanding", "Analysis", "Context"]

#: How many questions each kind of quiz holds: a quick check after one act, a final quiz after
#: the whole text.
QUESTION_COUNTS: dict[str, tuple[int, int]] = {"check": (5, 7), "final": (10, 15)}
OPTIONS_PER_QUESTION = 4


class QuizScene(CamelModel):
    """A scene as the quiz writer sees it: the imported lines, notes and recap."""

    key: str
    label: str
    title: str = ""
    lines: list[Line] = Field(default_factory=list)
    notes: list[Note] = Field(default_factory=list)
    recap: Recap | None = None


class QuizPart(CamelModel):
    key: str
    label: str
    scenes: list[QuizScene]


class QuizInput(CamelModel):
    """One quiz to write: a check on one part (an act), or the final quiz on the whole text."""

    article_title: str = Field(min_length=1, max_length=200)
    kind: QuizKind = "check"
    #: The part a check covers (e.g. ``act-1``); ignored for the final quiz.
    unit_key: str | None = None
    #: Defaults to the top of the range for the kind; clamped into it.
    count: int | None = None
    parts: list[QuizPart] = Field(min_length=1)
    #: Prompts already in use, so a regenerated quiz asks something new.
    avoid: list[str] = Field(default_factory=list)

    @model_validator(mode="after")
    def _unit_exists(self) -> QuizInput:
        if self.kind == "check":
            if not self.unit_key:
                raise PydanticCustomError(
                    "invalid_input", "a check needs `unitKey`: the part it covers"
                )
            if not any(part.key == self.unit_key for part in self.parts):
                raise PydanticCustomError(
                    "invalid_input", f"`unitKey` {self.unit_key!r} is not one of the parts sent"
                )
        return self


class QuizOption(CamelModel):
    id: str
    label: str


class QuizQuestion(CamelModel):
    """The #923 quiz question, plus the scene it is about so it can be traced and checked."""

    id: str
    tag: SkillTag
    prompt: str
    options: list[QuizOption]
    answer_id: str
    explanation: str
    takeaway: str | None = None
    scene_key: str


class HubQuiz(CamelModel):
    """A quiz draft. ``key`` is the part key for a check (``act-1``) and ``final`` for the final."""

    key: str
    kind: QuizKind
    title: str
    status: Literal["draft"] = "draft"
    questions: list[QuizQuestion]
    warnings: list[str] = Field(default_factory=list)


class QuizSetInput(CamelModel):
    """Every quiz for a text at once: a check per part, and (optionally) the final quiz."""

    article_title: str = Field(min_length=1, max_length=200)
    parts: list[QuizPart] = Field(min_length=1)
    include_final: bool = True


class QuizSet(CamelModel):
    quizzes: list[HubQuiz]
    warnings: list[str] = Field(default_factory=list)


# --- what the model writes for one quiz --------------------------------------------------------


class DraftQuestion(CamelModel):
    tag: SkillTag
    prompt: str
    options: list[str]
    correct_index: int
    explanation: str
    takeaway: str = ""
    scene_key: str


class QuizDraft(CamelModel):
    questions: list[DraftQuestion]
