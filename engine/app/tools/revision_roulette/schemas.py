"""``revision-roulette`` contract: one spin returns one topic and one micro-task.

Selection is deterministic and happens in PostgreSQL and Python — the model is never on the hot
path. The only generated text is the "Did you know?" line, which is cached per topic
(docs/tools/revision-roulette.md).
"""

from __future__ import annotations

from typing import Literal

from pydantic import Field

from app.core.schemas.question import CamelModel

Minutes = Literal[5, 10, 20]

TaskKind = Literal[
    "5 questions",
    "explain a concept",
    "watch something",
    "solve a problem",
    "flashcards",
    "mystery challenge",
]

ActivityType = Literal["test-me", "worksheet", "skill-quest", "flashcards", "video"]


class SpinInput(CamelModel):
    """What the learner chose. Topics come from the subjects and their curriculum position."""

    subject_ids: list[int] = Field(min_length=1, max_length=12)
    # The segments the learner built their wheel from (#198). Empty means "anything from those
    # subjects"; otherwise the spin only draws from these units.
    unit_ids: list[int] = Field(default_factory=list, max_length=8)
    minutes: Minutes = 10
    key_stage: str = "KS3"
    year_group: str = ""
    # Topics from earlier spins in this sitting, so "spin again" moves on.
    exclude_topic_ids: list[int] = Field(default_factory=list, max_length=100)
    # What the learner has practised lately (the server reads this from the learning profile):
    # still possible, but they should not dominate the wheel.
    recent_topic_ids: list[int] = Field(default_factory=list, max_length=200)


class Activity(CamelModel):
    """Where the task is actually done — always a real page in the product."""

    type: ActivityType
    ref: str
    url: str


class Task(CamelModel):
    kind: TaskKind
    minutes: int
    activity: Activity
    blurb: str


class SpinResult(CamelModel):
    subject_id: int
    subject_name: str
    unit_id: int
    unit_name: str
    topic_id: int
    topic: str
    task: Task
    did_you_know: str
    #: Why this topic came up — shown under the challenge card.
    reason: str
