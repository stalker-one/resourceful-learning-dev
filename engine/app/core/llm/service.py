"""The service tools actually call: a provider plus budgets, the cost ledger, metrics and the
structured-output guard.

Every model call, successful or not, becomes one ``llm_calls`` row and one tick of
``llm_calls_total`` / ``llm_tokens_total`` / ``llm_latency_seconds``. Tools never touch the
provider directly, so nothing can slip past the ledger.
"""

from __future__ import annotations

import logging
import re
import time
from collections.abc import AsyncIterator, Sequence
from dataclasses import replace
from decimal import Decimal

from pydantic import BaseModel, ValidationError

from app.core.context import current_context
from app.core.llm.budget import DEFAULT_BUDGETS, TokenBudget, estimate_tokens
from app.core.llm.cost import CallRecord, CallRecorder, ListRecorder, estimate_cost_usd
from app.core.llm.errors import (
    LLMBlockedError,
    LLMError,
    LLMOutputInvalidError,
    LLMTimeoutError,
)
from app.core.llm.provider import Provider
from app.core.llm.types import (
    CallOptions,
    EmbedResult,
    EmbedTask,
    Message,
    Purpose,
    StructuredResult,
    TextResult,
    Usage,
)
from app.core.metrics import Metrics

log = logging.getLogger(__name__)

_FENCE = re.compile(r"^\s*```(?:json)?\s*(.*?)\s*```\s*$", re.DOTALL)

REPAIR_INSTRUCTION = (
    "Your previous answer was not valid for the required JSON schema. The validation errors were:\n"
    "{errors}\n\n"
    "Return the corrected JSON only — no prose, no code fences — and keep everything that was "
    "already correct."
)


class LlmService:
    def __init__(
        self,
        provider: Provider,
        *,
        recorder: CallRecorder | None = None,
        metrics: Metrics | None = None,
        prices: dict[str, dict[str, float]] | None = None,
        budgets: dict[str, TokenBudget] | None = None,
    ) -> None:
        self.provider = provider
        self.recorder: CallRecorder = recorder or ListRecorder()
        self.metrics = metrics
        self.prices = prices or {}
        self.budgets = dict(budgets or DEFAULT_BUDGETS)

    def model_for(self, purpose: Purpose) -> str:
        return self.provider.model_for(purpose)

    # --- Text ----------------------------------------------------------------------------------

    async def generate_text(
        self,
        messages: Sequence[Message],
        *,
        tool: str,
        purpose: Purpose = "generate",
        budget: TokenBudget | None = None,
        options: CallOptions | None = None,
    ) -> TextResult:
        _, options = self._prepare(messages, purpose, budget, options)
        started = time.perf_counter()
        try:
            result = await self.provider.generate_text(messages, purpose=purpose, options=options)
        except Exception as exc:
            await self._record_failure(tool, purpose, started, exc, options)
            raise
        await self._record(
            tool, purpose, result.model, "ok", result.usage, result.latency_ms, options
        )
        return result

    async def stream_text(
        self,
        messages: Sequence[Message],
        *,
        tool: str,
        purpose: Purpose = "generate",
        budget: TokenBudget | None = None,
        options: CallOptions | None = None,
    ) -> AsyncIterator[str | TextResult]:
        _, options = self._prepare(messages, purpose, budget, options)
        started = time.perf_counter()
        try:
            async for item in self.provider.stream_text(messages, purpose=purpose, options=options):
                if isinstance(item, TextResult):
                    await self._record(
                        tool, purpose, item.model, "ok", item.usage, item.latency_ms, options
                    )
                yield item
        except Exception as exc:
            await self._record_failure(tool, purpose, started, exc, options)
            raise

    # --- Structured ----------------------------------------------------------------------------

    async def generate_structured[T: BaseModel](
        self,
        schema: type[T],
        messages: Sequence[Message],
        *,
        tool: str,
        purpose: Purpose = "generate",
        budget: TokenBudget | None = None,
        options: CallOptions | None = None,
    ) -> StructuredResult[T]:
        """parse → validate → one "fix the JSON" retry with the errors → LLMOutputInvalidError.

        An answer cut off at the output limit is retried from the original prompt instead.
        """
        _, options = self._prepare(messages, purpose, budget, options)
        total = Usage()
        latency = 0
        conversation = list(messages)

        for attempt in range(2):
            started = time.perf_counter()
            try:
                result = await self.provider.generate_json(
                    conversation, purpose=purpose, schema=schema, options=options
                )
            except Exception as exc:
                await self._record_failure(tool, purpose, started, exc, options)
                raise
            total += result.usage
            latency += result.latency_ms

            value, errors = _parse(schema, result.text)
            if value is not None:
                await self._record(
                    tool, purpose, result.model, "ok", result.usage, result.latency_ms, options
                )
                return StructuredResult(
                    value=value,
                    raw_text=result.text,
                    model=result.model,
                    usage=total,
                    latency_ms=latency,
                    repairs=attempt,
                )

            await self._record(
                tool,
                purpose,
                result.model,
                "invalid_output",
                result.usage,
                result.latency_ms,
                options,
                error=_short(errors),
            )
            log.warning(
                "structured output failed validation",
                extra={"tool": tool, "attempt": attempt + 1, "finish": result.finish_reason},
            )
            # Cut off at the output limit is not a JSON mistake to correct: it is almost always the
            # model looping inside one string (a worksheet on dev wrote 64k characters of one field,
            # #1208). Handing that back asks it to finish the loop and overruns the input budget,
            # so the second try starts again from the original prompt instead.
            if attempt == 0 and result.finish_reason != "MAX_TOKENS":
                conversation = [
                    *conversation,
                    Message("assistant", result.text or "(empty)"),
                    Message("user", REPAIR_INSTRUCTION.format(errors=errors)),
                ]

        raise LLMOutputInvalidError(
            "The model could not produce output matching the schema",
            details={
                "schema": schema.__name__,
                "errors": errors,
                "repairs": 1,
                "finish": result.finish_reason,
            },
        )

    # --- Embeddings / counting ------------------------------------------------------------------

    async def embed(
        self, texts: Sequence[str], *, tool: str, task: EmbedTask = "document"
    ) -> EmbedResult:
        if not texts:
            return EmbedResult(
                vectors=[], model=self.model_for("embed"), usage=Usage(), latency_ms=0
            )
        started = time.perf_counter()
        try:
            result = await self.provider.embed(texts, task=task)
        except Exception as exc:
            await self._record_failure(tool, "embed", started, exc, None)
            raise
        await self._record(tool, "embed", result.model, "ok", result.usage, result.latency_ms, None)
        return result

    async def count_tokens(self, messages: Sequence[Message], *, purpose: Purpose) -> int:
        return await self.provider.count_tokens(messages, purpose=purpose)

    # --- Internals ------------------------------------------------------------------------------

    def _prepare(
        self,
        messages: Sequence[Message],
        purpose: Purpose,
        budget: TokenBudget | None,
        options: CallOptions | None,
    ) -> tuple[TokenBudget, CallOptions]:
        """Pre-flight: the prompt must fit the budget, and the budget caps the output."""
        budget = budget or self.budgets.get(purpose) or DEFAULT_BUDGETS["generate"]
        budget.check(sum(estimate_tokens(m.content) for m in messages))
        options = options or CallOptions()
        if options.max_output_tokens is None:
            # `replace`, not a new CallOptions: rebuilding it field by field silently dropped the
            # caller's `thinking_budget` and `json_reply` (#1208).
            options = replace(options, max_output_tokens=budget.max_output_tokens)
        return budget, options

    async def _record(
        self,
        tool: str,
        purpose: Purpose,
        model: str,
        status: str,
        usage: Usage,
        latency_ms: int,
        options: CallOptions | None,
        *,
        error: str | None = None,
    ) -> None:
        context = current_context()
        cost = estimate_cost_usd(model, usage, self.prices) if self.prices else Decimal("0")
        record = CallRecord(
            tool=tool,
            purpose=purpose,
            model=model,
            status=status,
            usage=usage,
            latency_ms=latency_ms,
            cost_usd=cost,
            request_id=context.request_id,
            user_id=context.user_id,
            school_id=context.school_id,
            error=error,
            tags=dict(options.tags) if options else {},
        )
        await self.recorder.record(record)
        if self.metrics is not None:
            self.metrics.record_llm_call(
                tool=tool,
                model=model,
                status=status,
                input_tokens=usage.input_tokens,
                output_tokens=usage.output_tokens + usage.thinking_tokens,
                latency_seconds=latency_ms / 1000,
            )

    async def _record_failure(
        self,
        tool: str,
        purpose: Purpose,
        started: float,
        exc: BaseException,
        options: CallOptions | None,
    ) -> None:
        if isinstance(exc, LLMTimeoutError):
            status = "timeout"
        elif isinstance(exc, LLMBlockedError):
            status = "blocked"
        else:
            status = "error"
        code = exc.code if isinstance(exc, LLMError) else type(exc).__name__
        await self._record(
            tool,
            purpose,
            self.model_for(purpose),
            status,
            Usage(),
            int((time.perf_counter() - started) * 1000),
            options,
            error=_short(code),
        )


def _parse[T: BaseModel](schema: type[T], text: str) -> tuple[T | None, str]:
    """Validates the model's text against ``schema``: ``(value, "")`` or ``(None, errors)``."""
    cleaned = text.strip()
    fenced = _FENCE.match(cleaned)
    if fenced:
        cleaned = fenced.group(1)
    if not cleaned:
        return None, "the answer was empty"
    try:
        return schema.model_validate_json(cleaned), ""
    except ValidationError as exc:
        return None, _format_validation_errors(exc)
    except ValueError as exc:  # pragma: no cover - model_validate_json raises ValidationError
        return None, str(exc)


def _format_validation_errors(exc: ValidationError) -> str:
    lines = []
    for err in exc.errors(include_url=False, include_context=False, include_input=False):
        location = ".".join(str(p) for p in err.get("loc", ())) or "<root>"
        lines.append(f"- {location}: {err.get('msg', 'invalid')}")
    return "\n".join(lines[:20]) if lines else "invalid JSON"


def _short(text: str, limit: int = 500) -> str:
    return text if len(text) <= limit else text[: limit - 1] + "…"


__all__ = ["REPAIR_INSTRUCTION", "LlmService"]
