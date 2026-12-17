"""``run(tool, request, …)``: cache → context → generate → validate → repair (bounded) → result.

Every stage is timed into ``tool_latency_seconds{tool,stage}`` and announced through the event
sink so a job runner (#49) can stream progress. Blocking findings drive repair rounds; whatever
is still blocking after ``max_repairs`` rounds rejects the output with ``TOOL_OUTPUT_REJECTED``
and the findings, so a bad draft never reaches a learner.
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import logging
import time
from collections.abc import Awaitable, Callable, Sequence
from datetime import UTC, datetime
from typing import Any

from pydantic import BaseModel, ValidationError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.llm import LlmService, Usage
from app.core.metrics import Metrics
from app.core.models import GenerationCache
from app.core.pipeline.types import (
    ContextT,
    Finding,
    InputT,
    OutputT,
    PipelineEvent,
    PipelineResult,
    RunOptions,
    ToolDefinition,
    ToolOutputRejectedError,
    advisory,
    blocking,
)

log = logging.getLogger(__name__)

# Percentages the UI can trust to be monotonic across stages.
_PERCENT = {"context": 10, "draft": 45, "validate": 65, "repair": 80, "done": 100}


def cache_key(tool_key: str, prompt_version: str, model: str, request: BaseModel) -> str:
    """Stable hash of what determines the output: tool, prompt version, model, normalised input."""
    normalised = json.dumps(
        request.model_dump(mode="json", by_alias=False), sort_keys=True, separators=(",", ":")
    )
    return hashlib.sha256(
        f"{tool_key}\n{prompt_version}\n{model}\n{normalised}".encode()
    ).hexdigest()


#: How often a long step says it is still going. Short enough that the job runner's stall clock
#: never mistakes a slow model for a dead one; long enough not to spam the stream.
_TICK_SECONDS = 15.0


async def _while_working[T](
    awaitable: Awaitable[T],
    emit: Callable[..., Awaitable[None]],
    stage: str,
    percent: int,
    message: str,
) -> T:
    """Await a long step, saying so periodically.

    A model call is one `await` that can take minutes on a big sheet — more questions, more
    figures, a slower day at the provider. Without this the pipeline goes silent for the whole
    call, and silence is the one thing the job runner treats as failure (#250). A slow generation
    is not a failed generation, so it has to keep saying so.
    """
    task = asyncio.ensure_future(awaitable)
    waited = 0.0
    while True:
        done, _ = await asyncio.wait({task}, timeout=_TICK_SECONDS)
        if done:
            return task.result()
        waited += _TICK_SECONDS
        await emit(stage, percent, message, waitedSeconds=int(waited), stillWorking=True)


async def run(
    tool: ToolDefinition[InputT, OutputT, ContextT],
    request: InputT,
    *,
    session: AsyncSession,
    llm: LlmService,
    metrics: Metrics | None = None,
    options: RunOptions | None = None,
) -> PipelineResult[OutputT]:
    opts = options or RunOptions()
    timings: dict[str, int] = {}
    usage = Usage()
    model = llm.model_for("generate")
    key = cache_key(tool.key, tool.prompt_version, model, request)

    async def emit(stage: str, percent: int, message: str | None = None, **data: Any) -> None:
        if opts.on_event is not None:
            await opts.on_event(
                PipelineEvent(stage=stage, percent=percent, message=message, data=data)
            )

    def observe(stage: str, started: float) -> None:
        elapsed = time.perf_counter() - started
        timings[stage] = int(elapsed * 1000)
        if metrics is not None:
            metrics.tool_latency.labels(tool=tool.key, stage=stage).observe(elapsed)

    # --- cache ---------------------------------------------------------------------------
    if opts.use_cache:
        cached = await _cache_get(session, key, tool.output_model)
        if cached is not None:
            await emit("cached", 100, "Reused a previous validated result", cacheKey=key[:12])
            return PipelineResult(
                output=cached,
                findings=[],
                repairs=0,
                cached=True,
                usage=usage,
                timings_ms={"cache": 0},
                prompt_version=tool.prompt_version,
            )

    # --- context -------------------------------------------------------------------------
    await emit("context", 0, "Reading the curriculum")
    started = time.perf_counter()
    context = await tool.build_context(session, request)
    observe("context", started)
    await emit("context", _PERCENT["context"], "Curriculum context ready")

    # --- draft ---------------------------------------------------------------------------
    await emit("draft", _PERCENT["context"], "Generating a draft")
    started = time.perf_counter()
    result = await _while_working(
        tool.generate(llm, request, context),
        emit,
        "draft",
        _PERCENT["context"],
        "Still generating — a bigger sheet takes longer",
    )
    usage += result.usage
    draft = result.value
    observe("draft", started)
    await emit("draft", _PERCENT["draft"], "Draft generated", repairsSoFar=0)

    # --- validate / repair ---------------------------------------------------------------
    findings = await _validate(tool, draft, request, context, llm, "validate", observe)
    await emit("validate", _PERCENT["validate"], _summary(findings), **_counts(findings))

    repairs = 0
    while blocking(findings) and repairs < opts.max_repairs:
        repairs += 1
        stage = f"repair:{repairs}"
        await emit(stage, _PERCENT["repair"], f"Fixing {len(blocking(findings))} problem(s)")
        started = time.perf_counter()
        repaired = await _while_working(
            tool.repair(llm, draft, blocking(findings), request, context),
            emit,
            stage,
            _PERCENT["repair"],
            "Still fixing",
        )
        usage += repaired.usage
        draft = repaired.value
        observe(stage, started)
        findings = await _validate(
            tool, draft, request, context, llm, f"validate:{repairs}", observe
        )
        await emit(stage, _PERCENT["repair"], _summary(findings), **_counts(findings))

    still_blocking = blocking(findings)
    if still_blocking:
        # The findings themselves, not just how many. A rejection is the one outcome a teacher
        # cannot act on and cannot see into: the detail reaches the API response, but the log
        # recorded a bare count, so "it failed validation" on production could not be told from
        # "it failed validation" for an entirely different reason. Trimmed, because a validator
        # may quote a whole question back.
        log.warning(
            "tool output rejected",
            extra={
                "tool": tool.key,
                "repairs": repairs,
                "findings": len(still_blocking),
                "problems": [
                    {
                        "code": f.code,
                        "validator": f.validator,
                        "item": f.item_ref,
                        "message": (f.message or "")[:200],
                    }
                    for f in still_blocking[:10]
                ],
            },
        )
        raise ToolOutputRejectedError(
            "The generated content did not pass validation",
            details={
                "repairs": repairs,
                "findings": [f.model_dump() for f in still_blocking],
            },
        )

    if opts.use_cache:
        await _cache_set(session, key, tool.key, draft)
    await emit("done", _PERCENT["done"], "Ready", repairs=repairs)
    return PipelineResult(
        output=draft,
        findings=advisory(findings),
        repairs=repairs,
        cached=False,
        usage=usage,
        timings_ms=timings,
        prompt_version=tool.prompt_version,
    )


async def _validate(
    tool: ToolDefinition[InputT, OutputT, ContextT],
    draft: OutputT,
    request: InputT,
    context: ContextT,
    llm: LlmService,
    stage: str,
    observe: Any,
) -> list[Finding]:
    started = time.perf_counter()
    findings = list(await tool.validate(draft, request, context, llm))
    observe(stage, started)
    return findings


def _counts(findings: Sequence[Finding]) -> dict[str, int]:
    return {"blocking": len(blocking(findings)), "advisory": len(advisory(findings))}


def _summary(findings: Sequence[Finding]) -> str:
    b, a = len(blocking(findings)), len(advisory(findings))
    if not b and not a:
        return "Checks passed"
    return f"{b} blocking, {a} advisory finding(s)"


# --- generation cache (content hash → validated payload) ---------------------------------------


async def _cache_get(session: AsyncSession, key: str, model: type[OutputT]) -> OutputT | None:
    row = await session.get(GenerationCache, key)
    if row is None:
        return None
    try:
        value = model.model_validate(row.payload)
    except ValidationError:
        # The output model changed since this was stored; treat as a miss.
        await session.delete(row)
        return None
    row.hits += 1
    row.last_hit_at = datetime.now(UTC)
    return value


async def _cache_set(session: AsyncSession, key: str, tool_key: str, draft: BaseModel) -> None:
    payload = draft.model_dump(mode="json", by_alias=False)
    row = await session.get(GenerationCache, key)
    if row is None:
        session.add(GenerationCache(content_hash=key, tool=tool_key, payload=payload))
    else:
        row.payload = payload


__all__ = ["cache_key", "run"]
