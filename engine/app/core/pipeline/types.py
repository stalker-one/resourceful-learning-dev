"""Contracts of the generation pipeline (ADR-0006).

A tool plugs in a :class:`ToolDefinition`: the models it speaks, how it builds context from the
mirror, one structured generation, a validation pass that returns :class:`Finding`s, and a repair
step. The pipeline (``runner.py``) owns everything around it — cache, budgets, the bounded repair
loop, progress events, timing metrics and the final accept/reject decision.
"""

from __future__ import annotations

from collections.abc import Awaitable, Callable, Sequence
from dataclasses import dataclass, field
from typing import Any, Literal, Protocol, TypeVar

from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.auth import UserContext
from app.core.errors import EngineError
from app.core.llm import LlmService, StructuredResult, Usage

Severity = Literal["blocking", "advisory"]


class Finding(BaseModel):
    """One problem a validator found. ``blocking`` findings force a repair round (or rejection);
    ``advisory`` ones travel with the result so the UI can show them."""

    severity: Severity
    code: str
    message: str
    item_ref: str | None = None
    suggestion: str | None = None
    validator: str | None = None

    @property
    def is_blocking(self) -> bool:
        return self.severity == "blocking"


def blocking(findings: Sequence[Finding]) -> list[Finding]:
    return [f for f in findings if f.is_blocking]


def advisory(findings: Sequence[Finding]) -> list[Finding]:
    return [f for f in findings if not f.is_blocking]


class Item(BaseModel):
    """The shape shared validators understand. Tools map their own draft items into this."""

    ref: str
    stem: str
    answer: str | None = None
    options: list[str] | None = None
    correct_index: int | None = None
    difficulty: str | None = None
    marks: int | None = None
    kind: str | None = None
    extra: dict[str, Any] = Field(default_factory=dict)


class PipelineEvent(BaseModel):
    """Progress as emitted to SSE consumers (#49 relays them as ``progress`` events)."""

    stage: str  # context | draft | validate | repair:<n> | done | cached
    percent: int = Field(ge=0, le=100)
    message: str | None = None
    data: dict[str, Any] = Field(default_factory=dict)


EventSink = Callable[[PipelineEvent], Awaitable[None]]

InputT = TypeVar("InputT", bound=BaseModel)
OutputT = TypeVar("OutputT", bound=BaseModel)
ContextT = TypeVar("ContextT")


class ToolDefinition(Protocol[InputT, OutputT, ContextT]):
    """What a tool hands to :func:`app.core.pipeline.run`."""

    key: str
    version: str
    prompt_version: str
    input_model: type[InputT]
    output_model: type[OutputT]

    async def build_context(self, session: AsyncSession, request: InputT) -> ContextT: ...

    async def generate(
        self, llm: LlmService, request: InputT, context: ContextT
    ) -> StructuredResult[OutputT]: ...

    async def validate(
        self, draft: OutputT, request: InputT, context: ContextT, llm: LlmService | None
    ) -> list[Finding]: ...

    async def repair(
        self,
        llm: LlmService,
        draft: OutputT,
        findings: Sequence[Finding],
        request: InputT,
        context: ContextT,
    ) -> StructuredResult[OutputT]: ...


@dataclass(slots=True)
class PipelineResult[OutputT: BaseModel]:
    output: OutputT
    findings: list[Finding]  # advisory only; blocking ones were repaired or rejected
    repairs: int
    cached: bool
    usage: Usage
    timings_ms: dict[str, int] = field(default_factory=dict)
    prompt_version: str = ""

    def as_dict(self) -> dict[str, Any]:
        return {
            "output": self.output.model_dump(by_alias=True),
            "findings": [f.model_dump() for f in self.findings],
            "repairs": self.repairs,
            "cached": self.cached,
            "usage": {
                "inputTokens": self.usage.input_tokens,
                "outputTokens": self.usage.output_tokens + self.usage.thinking_tokens,
            },
            "timingsMs": self.timings_ms,
            "promptVersion": self.prompt_version,
        }


class ToolOutputRejectedError(EngineError):
    """The draft still had blocking findings after the last repair round."""

    status_code = 422
    code = "TOOL_OUTPUT_REJECTED"


@dataclass(frozen=True, slots=True)
class RunOptions:
    max_repairs: int = 2
    use_cache: bool = True
    user: UserContext | None = None
    on_event: EventSink | None = None


__all__ = [
    "EventSink",
    "Finding",
    "Item",
    "PipelineEvent",
    "PipelineResult",
    "RunOptions",
    "Severity",
    "ToolDefinition",
    "ToolOutputRejectedError",
    "advisory",
    "blocking",
]
