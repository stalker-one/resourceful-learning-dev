"""The provider contract every backend implements.

A provider is the raw model call: no cost ledger, no metrics, no repair loop — those live in
:class:`~app.core.llm.service.LlmService`, which wraps a provider. Keeping the protocol this small
is what makes the fake a drop-in for tests and a second vendor a one-module change (ADR-0006).
"""

from __future__ import annotations

from collections.abc import AsyncIterator, Sequence
from typing import Protocol, runtime_checkable

from pydantic import BaseModel

from app.core.llm.types import (
    CallOptions,
    EmbedResult,
    EmbedTask,
    Message,
    Purpose,
    TextResult,
)


@runtime_checkable
class Provider(Protocol):
    def model_for(self, purpose: Purpose) -> str:
        """The configured model name for a purpose (never chosen by tools)."""
        ...

    async def generate_text(
        self, messages: Sequence[Message], *, purpose: Purpose, options: CallOptions
    ) -> TextResult: ...

    async def generate_json(
        self,
        messages: Sequence[Message],
        *,
        purpose: Purpose,
        schema: type[BaseModel],
        options: CallOptions,
    ) -> TextResult:
        """One structured call: the model is constrained to ``schema``; raw JSON text comes back.

        Parsing and the fix-the-JSON retry are the service's job, so every provider is held to the
        same output guard.
        """
        ...

    def stream_text(
        self, messages: Sequence[Message], *, purpose: Purpose, options: CallOptions
    ) -> AsyncIterator[str | TextResult]:
        """Yields text chunks, then a final :class:`TextResult` with the usage."""
        ...

    async def embed(self, texts: Sequence[str], *, task: EmbedTask = "document") -> EmbedResult: ...

    async def count_tokens(self, messages: Sequence[Message], *, purpose: Purpose) -> int: ...
