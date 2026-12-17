"""Request and reply for ``POST /tools/learning-assistant/reply`` (#1254)."""

from __future__ import annotations

from typing import Literal

from pydantic import Field

from app.core.schemas.question import CamelModel

Category = Literal["all", "topics", "resources", "tools", "help"]
Kind = Literal["topic", "pack", "past-paper", "english", "tool", "help"]
#: How Riley talks: ``young`` for KS1/KS2 (ages 5-11), ``older`` for KS3/KS4 (ages 11-16).
Style = Literal["young", "older"]


class Turn(CamelModel):
    role: Literal["user", "assistant"]
    text: str = Field(max_length=600)


class Candidate(CamelModel):
    """Something that exists on Resourceful Learning, found by the server's search."""

    id: str = Field(min_length=1, max_length=80)
    kind: Kind
    title: str = Field(min_length=1, max_length=200)
    subtitle: str = Field(default="", max_length=200)
    subject: str = Field(default="", max_length=80)
    year_group: str = Field(default="", max_length=40)


class ReplyInput(CamelModel):
    message: str = Field(min_length=1, max_length=500)
    history: list[Turn] = Field(default_factory=list, max_length=8)
    category: Category = "all"
    #: The learner's own year ("Year 8"), when known: results may be in other years.
    year_group: str | None = Field(default=None, max_length=40)
    role: str | None = Field(default=None, max_length=40)
    #: The learner's age band, when known; a visitor or adult gets the clear, older voice.
    style: Style | None = None
    candidates: list[Candidate] = Field(default_factory=list, max_length=20)
    #: 2 when the server has already searched again with this tool's suggested terms.
    round: Literal[1, 2] = 1


class ModelReply(CamelModel):
    """What the model returns; the service checks it against the candidates."""

    reply: str = Field(min_length=1, max_length=1000)
    picks: list[str] = Field(default_factory=list, max_length=6)
    search_terms: list[str] = Field(default_factory=list, max_length=4)
    follow_up: str | None = Field(default=None, max_length=200)
    offer_request: bool = False
    suggestions: list[str] = Field(default_factory=list, max_length=6)
    steps: list[str] = Field(default_factory=list, max_length=5)
    tip: str | None = Field(default=None, max_length=300)
    show_menu: bool = False


class Reply(CamelModel):
    reply: str
    #: Candidate ids, best first; never anything the server did not send.
    picks: list[str]
    #: Words to search again with, when nothing sent fits (round 1 only).
    search_terms: list[str]
    follow_up: str | None
    offer_request: bool
    suggestions: list[str]
    #: "How to find the answer": steps for a homework question, never the answer itself.
    steps: list[str]
    #: Riley's Tip: one encouraging sentence, e.g. why a topic from another year helps.
    tip: str | None
    #: The question was open ("what should I do?"): show Riley's menu of things to do.
    show_menu: bool
