"""The question contract every tool shares (worksheets, tests, quizzes) — camelCase on the wire.

``expression`` is what the maths verifier evaluates (``x^2-5x+6=0``, ``3/4*24``); a maths
question without one cannot be verified and is treated as a blocking finding by tools that
promise verified answers. ``latex`` tells the renderer to typeset the maths in ``stem`` /
``answer``; ``figure`` is an optional drawing spec (``app.core.render.figures``).
"""

from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator
from pydantic.alias_generators import to_camel

from app.core.schemas.figure import FigureKind, QuestionFigure
from app.core.schemas.text import all_said, said, said_or_none

#: What a question can be. The first three are what this contract started with; the rest are the
#: shapes a real worksheet is made of, which the model was already writing unprompted and had
#: nowhere to put (#398). A fill-in-the-blanks question forced into `short` loses its word bank
#: and its gaps; a "complete the table" question forced into `short` becomes a sentence.
QuestionType = Literal[
    "mcq",
    "short",
    "exam_style",
    "cloze",
    "table",
    "matching",
    "true_false",
    "multi_select",
]
Difficulty = Literal["foundation", "mixed", "higher"]


class CamelModel(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class Question(CamelModel):
    id: str
    type: QuestionType = "short"
    stem: str
    latex: bool = False
    options: list[str] | None = None
    correct_index: int | None = None
    #: One SVG per option, in the same order (#402). Where the options *are* the things being
    #: compared — "which shape is a circle?" — the picture belongs on each option, not beside
    #: the stem. Putting one circle above the words Circle/Triangle/Square/Rectangle shows the
    #: child the answer; drawing all four and asking them to pick is the actual question.
    #: A flat list of strings, like every other field here: an array of arrays is the one shape
    #: Gemini's structured output reliably fails on.
    option_figures: list[str] = Field(
        default_factory=list,
        description="One SVG per option, same order as `options`. Use where the options are "
        "the things being compared, so the question is not given away by a single picture.",
    )
    answer: str
    expression: str | None = None
    marks: int = Field(default=1, ge=1, le=20)
    difficulty: Literal["foundation", "higher"] = "foundation"
    solution: list[str] = Field(default_factory=list)
    hint: str | None = None
    topic_ref: int | None = None
    # {"svg": "<svg …>", "shows": "…"} for a drawn figure, or a legacy {"kind", "params"} spec.
    figure: QuestionFigure | None = None

    # --- what each question type needs beyond a stem and an answer (#398) --------------------
    #
    # Every one of these is a flat list of strings or ints. Nothing nests: an array of arrays is
    # the one shape Gemini's structured output reliably fails on, and it cost two sheets in a
    # live run before `Stimulus.rows` was flattened the same way.

    #: cloze: what goes in each `___` in the stem, in order. The stem keeps the gaps.
    gaps: list[str] = Field(
        default_factory=list, description="cloze: the answers to the ___ gaps, in order."
    )
    #: cloze / matching: the words offered, which may include more than are needed.
    word_bank: list[str] = Field(
        default_factory=list, description="cloze/matching: words to choose from."
    )
    #: table: one string per row, cells separated by `|`, header row first. A cell written as
    #: `_` is a blank for the pupil; a cell with a value is given to them.
    rows: list[str] = Field(
        default_factory=list,
        description="table: a row per string, cells split by | , header first, _ for a blank.",
    )
    #: matching: the items down the left, and what each one pairs with. `right` is printed
    #: shuffled, and `right[i]` is the correct partner for `left[i]`.
    left: list[str] = Field(default_factory=list, description="matching: the items to match.")
    right: list[str] = Field(
        default_factory=list, description="matching: right[i] is the partner of left[i]."
    )
    #: multi_select: which of `options` are correct. Two or more, or it is an mcq.
    correct_indexes: list[int] = Field(
        default_factory=list, description="multi_select: indexes into options that are correct."
    )
    #: A sentence starter, a worked first row, a formula to use — the help a teacher writes in
    #: so the pupil can begin. Printed under the stem, above the answer space.
    scaffold: str = Field(
        default="", description="A sentence starter or worked first step, printed under the stem."
    )

    #: Structured output cannot leave a required string out, so a question that needs no
    #: scaffold comes back with the word the model would have written in JSON: "null". It was
    #: printed under every stem on the sheet. See `app.core.schemas.text`.
    _blank_scaffold = field_validator("scaffold", mode="before")(
        classmethod(lambda cls, value: said(value))
    )
    _blank_hint = field_validator("hint", mode="before")(
        classmethod(lambda cls, value: said_or_none(value))
    )
    _drop_empty_solution_lines = field_validator("solution", mode="before")(
        classmethod(lambda cls, value: all_said(value) if isinstance(value, list) else value)
    )


__all__ = ["CamelModel", "Difficulty", "FigureKind", "Question", "QuestionFigure", "QuestionType"]
