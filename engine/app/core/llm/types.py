"""Provider-neutral types for LLM calls.

Tools speak in these; only ``gemini.py`` knows the SDK. ``Purpose`` picks the model (each purpose
maps to a configured model name), so a tool never names a model.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Literal

from pydantic import BaseModel

Purpose = Literal["generate", "validate", "critic", "embed"]
Role = Literal["system", "user", "assistant"]
# Embeddings are asymmetric: index chunks as documents, embed what the learner asks as a query.
EmbedTask = Literal["document", "query"]


@dataclass(frozen=True, slots=True)
class Message:
    role: Role
    content: str


@dataclass(frozen=True, slots=True)
class Usage:
    input_tokens: int = 0
    output_tokens: int = 0
    # Reasoning tokens some models bill separately; counted as output for cost.
    thinking_tokens: int = 0

    @property
    def total_tokens(self) -> int:
        return self.input_tokens + self.output_tokens + self.thinking_tokens

    def __add__(self, other: Usage) -> Usage:
        return Usage(
            self.input_tokens + other.input_tokens,
            self.output_tokens + other.output_tokens,
            self.thinking_tokens + other.thinking_tokens,
        )


@dataclass(frozen=True, slots=True)
class TextResult:
    text: str
    model: str
    usage: Usage
    latency_ms: int
    # Provider's own reason for stopping (e.g. ``STOP``, ``MAX_TOKENS``); ``None`` when unknown.
    finish_reason: str | None = None


@dataclass(frozen=True, slots=True)
class StructuredResult[T: BaseModel]:
    value: T
    raw_text: str
    model: str
    usage: Usage
    latency_ms: int
    # Number of extra "fix the JSON" round trips it took (0 when the first answer validated).
    repairs: int = 0


@dataclass(frozen=True, slots=True)
class EmbedResult:
    vectors: list[list[float]]
    model: str
    usage: Usage
    latency_ms: int


@dataclass(frozen=True, slots=True)
class CallOptions:
    """Per-call knobs a tool may set; anything unset falls back to the provider's defaults."""

    temperature: float | None = None
    max_output_tokens: int | None = None
    #: Overrides the provider's thinking budget for this call; ``0`` turns thinking off, which
    #: suits copying work (turning a document into JSON) where it only adds time.
    thinking_budget: int | None = None
    #: Ask for a JSON reply from a free-text call (no fixed schema); the caller still parses it.
    json_reply: bool = False
    # Extra JSON fields tools attach to the ``llm_calls`` row (e.g. topic id); never prompt text.
    tags: dict[str, str] = field(default_factory=dict)
