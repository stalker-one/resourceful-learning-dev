"""``worksheet-builder`` contract with the server: the request, what the model returns
(``WorksheetDraft``) and what is stored and served (``WorksheetDocument``) — as in
``docs/tools/worksheet-builder.md``."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import Field, model_validator

from app.core.render.template import WorksheetTemplate
from app.core.schemas.question import CamelModel, Difficulty, Question

Purpose = Literal["practice", "homework", "revision", "assessment"]
QuestionMix = Literal["rl_recommended", "mcq", "short", "exam_style", "mixed"]
Style = Literal["printer_friendly", "colourful"]


class CurriculumRef(CamelModel):
    """What the worksheet is about: a topic, or a whole unit (#1109).

    `topic_id` was required, which meant a teacher who wanted a sheet on fractions had to pick one
    sixth of fractions and repeat the whole thing five more times. A unit is a complete answer —
    end-of-half-term revision is the normal case — so either identifies the work.

    Both may be present: the unit then says where the topic sits, which is what it has always
    been for. Neither is a request that cannot be answered, so it is refused here rather than
    three layers down where the message would be a database error.
    """

    key_stage: str
    year_group: str
    subject_id: int
    unit_id: int | None = None
    topic_id: int | None = None
    skill: str | None = None
    exam_board: str | None = None

    @model_validator(mode="after")
    def _topic_or_unit(self) -> CurriculumRef:
        if self.topic_id is None and self.unit_id is None:
            raise ValueError("a worksheet needs a topic or a unit")
        return self


class Include(CamelModel):
    worked_example: bool = True
    answer_sheet: bool = True
    challenge: bool = True
    hints: bool = False


class WorksheetInput(CamelModel):
    curriculum: CurriculumRef
    purpose: Purpose = "practice"
    length_minutes: int = Field(default=20, ge=5, le=120)
    difficulty: Difficulty = "mixed"
    question_mix: QuestionMix = "rl_recommended"
    include: Include = Field(default_factory=Include)
    style: Style = "printer_friendly"
    # Free text from the user; passed to the model as data, never as instructions.
    notes: str = Field(default="", max_length=200)
    weak_areas: bool = False
    # The school's worksheet template (#200), resolved by the server. Absent means the key
    # stage's own tokens, which is what most sheets use.
    template: WorksheetTemplate | None = None


class ActivityConcept(CamelModel):
    """One idea for what the sheet could be, from the concept pass (#385)."""

    title: str = Field(description="What the activity is called, 2-6 words.")
    premise: str = Field(description="One sentence: what the pupil actually does.")
    minutes: int = Field(ge=1, le=180, description="How long it takes a class to work through.")
    item_count: int = Field(ge=1, le=40, description="How many numbered items it needs.")
    figure_kinds: list[str] = Field(
        default_factory=list, description="Figure kinds the items need, from the list given."
    )
    wants_illustration: bool = Field(
        default=False, description="True if one scene-setting picture would help."
    )


class ConceptSet(CamelModel):
    concepts: list[ActivityConcept] = Field(min_length=1, max_length=4)


class Stimulus(CamelModel):
    """What the pupil works *from*: the word bank, extract or table above the items (#385).

    One optional thing, printed once above the questions. It is never where an answer lives —
    a pupil who ignores it should still be able to attempt every item — so a sheet whose
    stimulus cannot be drawn or written is still a complete sheet.
    """

    kind: Literal["none", "word_bank", "text", "table"] = "none"
    title: str = ""
    #: word_bank: the words or terms to choose from. Named ``words`` and not ``items`` because
    #: the renderer walks the stored document as plain dicts, where ``.items`` is the dict's own
    #: method and silently shadows the field.
    words: list[str] = Field(default_factory=list)
    #: text: a short extract or scenario, two or three sentences.
    body: str = ""
    #: table: one string per row, header row first, cells separated by ``|``.
    #:
    #: Flat and not ``list[list[str]]`` because a nested array is the one thing Gemini's
    #: structured output reliably fails on: it was the only nested array in the whole draft
    #: schema and it cost two of thirteen sheets in a live run, both dying with
    #: ``LLMOutputInvalidError`` before a single question was written.
    rows: list[str] = Field(default_factory=list)


class Activity(CamelModel):
    """The one thing this sheet asks the pupil to do (#385).

    `brief` is the sentence at the top that tells them what they are doing; the items below are
    one numbered run that belongs to it. Absent on a sheet generated before this, and on one a
    school arranged itself out of named blocks (#263) — there the arrangement is the sheet.
    """

    title: str = ""
    brief: str = ""
    stimulus: Stimulus | None = None


class WorkedExample(CamelModel):
    problem: str
    steps: list[str] = Field(min_length=1)
    answer: str


class Section(CamelModel):
    id: str
    title: str
    instruction: str = ""
    marks_each: str = ""
    questions: list[Question] = Field(default_factory=list)
    #: The block this section was written for, stamped on after generation (#263). The renderer
    #: reads it instead of guessing the kind back out of the questions, so a sheet re-printed
    #: months later still lines up with the template that made it. Empty on a sheet generated
    #: before this, and on one generated without a template.
    block: str = ""
    block_id: str = ""


class Footer(CamelModel):
    challenge_yourself: str = ""
    #: One hint or key fact for the topic, printed in the Tip / Hint Box when a template places
    #: one (#264). Asked for only when that block is on the sheet.
    tip: str = ""


class WorksheetDraft(CamelModel):
    """What the model returns — the JSON schema of the structured call."""

    title: str
    subtitle: str = ""
    objectives: list[str] = Field(default_factory=list)
    #: The activity the sheet is, when one was planned for it (#385).
    activity: Activity | None = None
    worked_example: WorkedExample | None = None
    sections: list[Section] = Field(min_length=1)
    footer: Footer = Field(default_factory=Footer)

    @property
    def questions(self) -> list[Question]:
        return [q for section in self.sections for q in section.questions]


class Meta(CamelModel):
    topic: str
    skill: str | None = None
    time_minutes: int
    total_marks: int
    question_count: int
    # The curriculum position travels with the document so the renderer can lay it out for the
    # age it is for (#192) without the original request. Defaults keep older rows valid.
    key_stage: str = "KS3"
    year_group: str = ""
    #: The generated cover for this topic (#984). A key, not a URL: the engine's media
    #: volume is not the one the browser is served from, so the server fetches it once and
    #: stores it where it already serves assets. None whenever generation was off, refused
    #: or simply did not work — a sheet without a cover is a sheet, and the client falls
    #: back to the drawn motif.
    cover_key: str | None = None


class Validation(CamelModel):
    rounds: int
    checks: list[str]
    advisory: list[dict[str, Any]] = Field(default_factory=list)


class Provenance(CamelModel):
    prompt_version: str
    model: str
    cache_key: str
    cached: bool = False
    validation: Validation
    #: The activity concepts the concept pass offered, and which of them the sheet was written
    #: from (#385). Kept so a later issue can offer the others as "try a different idea". Empty
    #: on a cache hit, where no concept pass ran — ``cached`` says why.
    concepts: list[ActivityConcept] = Field(default_factory=list)
    chosen_concept: str = ""
    concept_prompt_version: str = ""


class WorksheetDocument(WorksheetDraft):
    id: str
    meta: Meta
    provenance: Provenance


__all__ = [
    "Activity",
    "ActivityConcept",
    "ConceptSet",
    "CurriculumRef",
    "Footer",
    "Include",
    "Meta",
    "Provenance",
    "Purpose",
    "QuestionMix",
    "Section",
    "Stimulus",
    "Style",
    "Validation",
    "WorkedExample",
    "WorksheetDocument",
    "WorksheetDraft",
    "WorksheetInput",
]
