"""``skill-quest-quiz`` contract: multiple-choice questions for one Skill Quest topic.

The engine returns questions **with** their answers; the server keeps those for marking and never
forwards them to the browser (docs/tools/skill-quest-quiz.md).

Unlike ``test-me``, the curriculum arrives as **labels** rather than Resource Hub ids. Skill Quest's
curriculum lives in the admin Content Manager (MongoDB), which it keeps (`CLAUDE.md`), so there is
nothing in the Postgres mirror to resolve a topic id against. The server walks
Topic → Unit → Subject → Grade → KeyStage itself and sends the names.
"""

from __future__ import annotations

from typing import Literal

from pydantic import Field, field_validator

from app.core.schemas.question import CamelModel, Question
from app.core.schemas.visual import MAX_COUNT, QuestionVisual, VisualObject

Band = Literal["foundation", "mixed", "higher"]

OPTIONS_PER_QUESTION = 4
"""Four options, one right. The quiz screen and its review page assume exactly this."""

MAX_BATCH = 20
"""The most one call will write. A pool is topped up over several calls, not asked for at once."""


class QuizLabels(CamelModel):
    """Where the topic sits, in the words the admin curriculum uses."""

    key_stage: str = Field(min_length=1, max_length=16)
    year_group: str = Field(default="", max_length=48)
    subject: str = Field(min_length=1, max_length=64)
    unit: str = Field(default="", max_length=160)
    topic: str = Field(min_length=1, max_length=160)

    @field_validator("key_stage", "subject", "topic", mode="before")
    @classmethod
    def _trimmed(cls, value: object) -> str:
        return str(value or "").strip()


class QuizInput(CamelModel):
    """One batch of questions for one topic."""

    labels: QuizLabels
    count: int = Field(default=8, ge=1, le=MAX_BATCH)
    difficulty: Band = "mixed"
    #: Stems already in the server's pool, so a top-up does not write the same question again.
    avoid: list[str] = Field(default_factory=list, max_length=60)


class QuizQuestion(Question):
    """A quiz question: the shared contract, narrowed to multiple choice, plus its explanation."""

    type: Literal["mcq"] = "mcq"
    explanation: str = ""
    #: The picture the question is about, as data for the browser to draw (#911). Required
    #: whenever the stem asks the learner to see, count or pick something out — a question that
    #: promises a picture and ships none is dropped rather than shown.
    visual: QuestionVisual | None = Field(
        default=None,
        description="Drawing instructions for a question that asks the learner to look at "
        "something. Never artwork: give the numbers and the browser draws them exactly.",
    )
    #: "Which picture shows exactly 6 circles?" — one picture per option instead of one above
    #: them, because a single picture over four numbers would be the answer in plain sight.
    #: A flat list of ints, in the same order as `options`.
    option_counts: list[int] = Field(
        default_factory=list,
        description="How many objects each option's picture shows, in the order of `options`. "
        "Use for 'which picture shows …' questions; leave empty otherwise.",
    )
    option_object: VisualObject = Field(
        default="circle", description="What the option pictures are made of."
    )

    @field_validator("option_counts")
    @classmethod
    def _countable(cls, value: list[int]) -> list[int]:
        """Reject nonsense early so the findings below are about real disagreements."""
        return [count for count in value if 0 <= count <= MAX_COUNT]


class QuestionSet(CamelModel):
    """What the generator must return.

    Deliberately unbounded: a length limit on a nested array makes Gemini refuse the schema
    ("too many states for serving"), so the batch size is asked for in the prompt and checked in
    code instead — the same reason ``test-me`` does it that way.
    """

    questions: list[QuizQuestion]


class QuizBatch(CamelModel):
    """The answer: what survived validation, and what was thrown away."""

    questions: list[QuizQuestion]
    requested: int
    kept: int
    model: str
    prompt_version: str


__all__ = [
    "MAX_BATCH",
    "OPTIONS_PER_QUESTION",
    "Band",
    "QuestionSet",
    "QuestionVisual",
    "QuizBatch",
    "QuizInput",
    "QuizLabels",
    "QuizQuestion",
    "VisualObject",
]
