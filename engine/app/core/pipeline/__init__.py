"""The generation pipeline every tool plugs into (ADR-0006): ``run`` and its contracts."""

from app.core.pipeline.runner import cache_key, run
from app.core.pipeline.types import (
    EventSink,
    Finding,
    Item,
    PipelineEvent,
    PipelineResult,
    RunOptions,
    Severity,
    ToolDefinition,
    ToolOutputRejectedError,
    advisory,
    blocking,
)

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
    "cache_key",
    "run",
]
