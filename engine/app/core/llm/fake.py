"""A scripted :class:`~app.core.llm.provider.Provider` for tests and offline development.

Answers come from a queue: tests push what the "model" should say (text, JSON, an error, vectors)
and every call pops the next one, in order. Recorded fixtures under ``tests/fixtures/llm/`` are
the same thing on disk, so a tool's tests can replay a real answer without an API key.

Fixture shape (one JSON object)::

    {"kind": "json", "model": "gemini-2.5-flash", "value": {...}, "usage": {"input_tokens": 1}}
    {"kind": "text", "text": "..."}
    {"kind": "embed", "vectors": [[...], ...]}
    {"kind": "error", "code": "LLM_BLOCKED", "message": "..."}
"""

from __future__ import annotations

import json
import uuid
from collections import deque
from collections.abc import AsyncIterator, Sequence
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from pydantic import BaseModel

from app.core.db import EMBEDDING_DIM
from app.core.llm.budget import estimate_tokens
from app.core.llm.errors import (
    LLMBlockedError,
    LLMError,
    LLMOutputInvalidError,
    LLMTimeoutError,
)
from app.core.llm.types import (
    CallOptions,
    EmbedResult,
    EmbedTask,
    Message,
    Purpose,
    TextResult,
    Usage,
)

FIXTURES_DIR = Path(__file__).resolve().parents[3] / "tests" / "fixtures" / "llm"

_ERROR_CLASSES: dict[str, type[LLMError | LLMOutputInvalidError]] = {
    "LLM_UNAVAILABLE": LLMError,
    "LLM_TIMEOUT": LLMTimeoutError,
    "LLM_BLOCKED": LLMBlockedError,
}

DEFAULT_MODELS: dict[Purpose, str] = {
    "generate": "fake-generate",
    "validate": "fake-validate",
    "critic": "fake-validate",
    "embed": "fake-embed",
}


@dataclass(slots=True)
class Scripted:
    """One queued answer."""

    kind: str
    text: str = ""
    vectors: list[list[float]] | None = None
    error: Exception | None = None
    usage: Usage | None = None
    model: str | None = None
    finish_reason: str | None = None
    latency_ms: int = 1


@dataclass(frozen=True, slots=True)
class RecordedCall:
    """What the provider was asked; tests assert on these."""

    method: str
    purpose: Purpose
    messages: tuple[Message, ...]
    options: CallOptions | None = None
    schema: type[BaseModel] | None = None
    texts: tuple[str, ...] = ()
    tags: dict[str, str] = field(default_factory=dict)


class FakeProvider:
    def __init__(self, models: dict[Purpose, str] | None = None) -> None:
        self._models = dict(models or DEFAULT_MODELS)
        self._queue: deque[Scripted] = deque()
        self.calls: list[RecordedCall] = []

    # --- Scripting ---------------------------------------------------------------------------

    def queue_text(self, text: str, *, usage: Usage | None = None, **extra: Any) -> FakeProvider:
        self._queue.append(Scripted(kind="text", text=text, usage=usage, **extra))
        return self

    def queue_json(self, value: Any, *, usage: Usage | None = None, **extra: Any) -> FakeProvider:
        text = value if isinstance(value, str) else json.dumps(value)
        self._queue.append(Scripted(kind="text", text=text, usage=usage, **extra))
        return self

    def queue_error(self, error: Exception) -> FakeProvider:
        self._queue.append(Scripted(kind="error", error=error))
        return self

    def queue_embedding(self, vectors: Sequence[Sequence[float]]) -> FakeProvider:
        self._queue.append(Scripted(kind="embed", vectors=[list(v) for v in vectors]))
        return self

    def queue_fixture(self, name: str, *, directory: Path | None = None) -> FakeProvider:
        """Queues a recorded answer from ``tests/fixtures/llm/<name>.json``."""
        path = (directory or FIXTURES_DIR) / f"{name}.json"
        self._queue.append(scripted_from_fixture(json.loads(path.read_text(encoding="utf-8"))))
        return self

    @property
    def pending(self) -> int:
        return len(self._queue)

    # --- Provider protocol -------------------------------------------------------------------

    def model_for(self, purpose: Purpose) -> str:
        return self._models[purpose]

    async def generate_text(
        self, messages: Sequence[Message], *, purpose: Purpose, options: CallOptions
    ) -> TextResult:
        self.calls.append(RecordedCall("generate_text", purpose, tuple(messages), options))
        return self._text_result(self._next("text"), messages, purpose)

    async def generate_json(
        self,
        messages: Sequence[Message],
        *,
        purpose: Purpose,
        schema: type[BaseModel],
        options: CallOptions,
    ) -> TextResult:
        self.calls.append(RecordedCall("generate_json", purpose, tuple(messages), options, schema))
        return self._text_result(self._next("text"), messages, purpose)

    async def stream_text(
        self, messages: Sequence[Message], *, purpose: Purpose, options: CallOptions
    ) -> AsyncIterator[str | TextResult]:
        self.calls.append(RecordedCall("stream_text", purpose, tuple(messages), options))
        result = self._text_result(self._next("text"), messages, purpose)
        # Word-sized chunks, so consumers see more than one event.
        words = result.text.split(" ")
        for index, word in enumerate(words):
            yield word if index == len(words) - 1 else f"{word} "
        yield result

    async def embed(self, texts: Sequence[str], *, task: EmbedTask = "document") -> EmbedResult:
        self.calls.append(RecordedCall("embed", "embed", (), texts=tuple(texts)))
        scripted = self._next("embed") if self._queue else None
        vectors = (
            scripted.vectors
            if scripted is not None and scripted.vectors is not None
            else [_deterministic_vector(text) for text in texts]
        )
        return EmbedResult(
            vectors=vectors,
            model=self.model_for("embed"),
            usage=Usage(input_tokens=sum(estimate_tokens(t) for t in texts)),
            latency_ms=1,
        )

    async def count_tokens(self, messages: Sequence[Message], *, purpose: Purpose) -> int:
        return sum(estimate_tokens(m.content) for m in messages)

    # --- Internals ---------------------------------------------------------------------------

    def _next(self, kind: str) -> Scripted:
        if not self._queue:
            msg = f"FakeProvider has no scripted answer left (wanted {kind!r})"
            raise AssertionError(msg)
        scripted = self._queue.popleft()
        if scripted.kind == "error" and scripted.error is not None:
            raise scripted.error
        if scripted.kind != kind:
            msg = f"FakeProvider expected a {kind!r} answer next, got {scripted.kind!r}"
            raise AssertionError(msg)
        return scripted

    def _text_result(
        self, scripted: Scripted, messages: Sequence[Message], purpose: Purpose
    ) -> TextResult:
        usage = scripted.usage or Usage(
            input_tokens=sum(estimate_tokens(m.content) for m in messages),
            output_tokens=estimate_tokens(scripted.text),
        )
        return TextResult(
            text=scripted.text,
            model=scripted.model or self.model_for(purpose),
            usage=usage,
            latency_ms=scripted.latency_ms,
            finish_reason=scripted.finish_reason or "STOP",
        )


def scripted_from_fixture(data: dict[str, Any]) -> Scripted:
    kind = data.get("kind", "text")
    usage_data = data.get("usage")
    usage = Usage(**usage_data) if isinstance(usage_data, dict) else None
    common: dict[str, Any] = {
        "usage": usage,
        "model": data.get("model"),
        "finish_reason": data.get("finish_reason"),
        "latency_ms": int(data.get("latency_ms", 1)),
    }
    if kind == "text":
        return Scripted(kind="text", text=str(data["text"]), **common)
    if kind == "json":
        value = data["value"]
        text = value if isinstance(value, str) else json.dumps(value)
        return Scripted(kind="text", text=text, **common)
    if kind == "embed":
        return Scripted(kind="embed", vectors=[list(v) for v in data["vectors"]], **common)
    if kind == "error":
        error_cls = _ERROR_CLASSES.get(str(data.get("code", "LLM_UNAVAILABLE")), LLMError)
        message = str(data.get("message", "scripted failure"))
        return Scripted(kind="error", error=error_cls(message, details=data.get("details")))
    msg = f"unknown fixture kind {kind!r}"
    raise ValueError(msg)


def _deterministic_vector(text: str) -> list[float]:
    """A stable unit-ish vector derived from the text, so similarity tests are repeatable."""
    seed = uuid.uuid5(uuid.NAMESPACE_URL, text).int
    values = [((seed >> (i % 120)) & 0xFF) / 255.0 - 0.5 for i in range(EMBEDDING_DIM)]
    norm = sum(v * v for v in values) ** 0.5 or 1.0
    return [v / norm for v in values]


__all__ = ["DEFAULT_MODELS", "FIXTURES_DIR", "FakeProvider", "RecordedCall", "Scripted"]
