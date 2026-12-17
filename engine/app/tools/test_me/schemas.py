"""``test-me`` contract: a five-question rapid test drawn from a cached per-topic pool.

The engine returns questions **with** their answers; the server strips them before the browser
sees anything and keeps them for marking (docs/tools/test-me-in-5.md).
"""

from __future__ import annotations

from typing import Literal

from pydantic import Field, model_validator

from app.core.schemas.question import CamelModel, Question

Mode = Literal["topic", "weaknesses"]
Band = Literal["foundation", "mixed", "higher"]

POOL_TARGET = 25
"""The most a pool grows to; a session samples five of them."""

COLD_BATCH = 12
"""How many a cold topic generates up front — enough variety without a long first wait."""


class CurriculumRef(CamelModel):
    key_stage: str
    #: Blank when the caller does not know it — Revision Roulette hands a topic over without one,
    #: because a learner can spin without a year group. The mirror resolves it from the topic.
    year_group: str = ""
    subject_id: int
    unit_id: int | None = None
    #: `None` when the test covers a whole unit (#1109); `unit_id` then says which. One of the
    #: two must be present, which is checked below rather than deeper down where the message
    #: would be a lookup failure.
    topic_id: int | None = None
    skill: str | None = None

    @model_validator(mode="after")
    def _topic_or_unit(self) -> CurriculumRef:
        if self.topic_id is None and self.unit_id is None:
            raise ValueError("a test needs a topic or a unit")
        return self


class TestMeInput(CamelModel):
    """One test. In weakness mode the topics come from the signed user context instead."""

    curriculum: CurriculumRef | None = None
    mode: Mode = "topic"
    count: int = Field(default=5, ge=1, le=10)
    difficulty: Band = "mixed"
    # Questions the learner has just seen; sampling avoids them while the pool allows.
    exclude_question_ids: list[str] = Field(default_factory=list, max_length=200)


class TestMeQuestion(Question):
    """A pool question: the shared contract plus the one-line explanation the results page shows."""

    explanation: str = ""
    # The topic's name, so weakness mode can mix topics and still label each question.
    topic_name: str = ""


class QuestionSet(CamelModel):
    """What the generator must return: a batch of pool questions.

    Deliberately unbounded: an array length limit on a nested object makes Gemini refuse the
    schema ("too many states for serving"), so the batch size is asked for in the prompt and
    checked in code instead.
    """

    questions: list[TestMeQuestion]


class PoolInfo(CamelModel):
    """Where the questions came from — the acceptance criteria talk about warm vs cold pools."""

    topics: list[int]
    #: Which id space `topics` holds (#1109). A whole-unit test pools under the unit, so without
    #: this the field would quietly report a unit id as a topic id — the two are different
    #: tables, and a reader has no way to tell them apart from the number alone.
    scope: str = "topic"
    size: int
    generated: bool
    prompt_version: str


class TestMeSession(CamelModel):
    mode: Mode
    questions: list[TestMeQuestion]
    pool: PoolInfo


class MarkRequest(CamelModel):
    """A free-text answer the server could not mark deterministically."""

    question_id: str
    stem: str
    expected: str
    given: str
    key_stage: str = "KS3"
    topic: str = ""


class MarkResult(CamelModel):
    correct: bool
    explanation: str = ""
