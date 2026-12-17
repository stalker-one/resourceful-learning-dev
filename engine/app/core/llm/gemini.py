"""Gemini implementation of :class:`~app.core.llm.provider.Provider` (google-genai SDK, ADR-0006).

What this module owns and nothing else does:

* mapping a :data:`Purpose` to the configured model name;
* the request shape (system instruction, contents, JSON mode, thinking budget);
* safety settings for an audience that is mostly under 18;
* one timeout per call, and retries with exponential backoff on 429 / 5xx / network failures;
* translating SDK failures into the engine's error envelope.
"""

from __future__ import annotations

import asyncio
import logging
import random
import time
from collections.abc import AsyncIterator, Sequence
from typing import Any

import httpx
from google import genai
from google.genai import errors as genai_errors
from google.genai import types as gt
from pydantic import BaseModel

from app.core.db import EMBEDDING_DIM
from app.core.llm.errors import LLMBlockedError, LLMError, LLMTimeoutError
from app.core.llm.types import (
    CallOptions,
    EmbedResult,
    EmbedTask,
    Message,
    Purpose,
    TextResult,
    Usage,
)

log = logging.getLogger(__name__)

# Our learners are mostly under 18, so the model is told to hold back at the lowest probability
# for the categories that matter most for children. Dangerous content stays at "medium" because
# the curriculum legitimately covers acids, electricity, drugs (PSHE) and wars (history), and
# "low" refuses too much of that.
UNDER_18_SAFETY: tuple[gt.SafetySetting, ...] = (
    gt.SafetySetting(
        category=gt.HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
        threshold=gt.HarmBlockThreshold.BLOCK_LOW_AND_ABOVE,
    ),
    gt.SafetySetting(
        category=gt.HarmCategory.HARM_CATEGORY_HARASSMENT,
        threshold=gt.HarmBlockThreshold.BLOCK_LOW_AND_ABOVE,
    ),
    gt.SafetySetting(
        category=gt.HarmCategory.HARM_CATEGORY_HATE_SPEECH,
        threshold=gt.HarmBlockThreshold.BLOCK_LOW_AND_ABOVE,
    ),
    gt.SafetySetting(
        category=gt.HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
        threshold=gt.HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
    ),
)

# Finish reasons that mean "the answer was withheld", as opposed to a truncated or complete one.
_BLOCKED_FINISH = frozenset(
    {
        gt.FinishReason.SAFETY,
        gt.FinishReason.PROHIBITED_CONTENT,
        gt.FinishReason.BLOCKLIST,
        gt.FinishReason.SPII,
        gt.FinishReason.RECITATION,
    }
)

_RETRYABLE_STATUS = frozenset({408, 409, 429, 500, 502, 503, 504})
_EMBED_TASK_TYPES: dict[EmbedTask, str] = {
    "document": "RETRIEVAL_DOCUMENT",
    "query": "RETRIEVAL_QUERY",
}


class GeminiProvider:
    """One client, several purposes. Construct through :func:`app.core.llm.build_provider`."""

    def __init__(
        self,
        *,
        api_key: str,
        models: dict[Purpose, str],
        thinking_budget: int | None = None,
        timeout_seconds: float = 60.0,
        max_retries: int = 3,
        backoff_base_seconds: float = 1.0,
        backoff_max_seconds: float = 20.0,
        client: genai.Client | None = None,
    ) -> None:
        if not api_key and client is None:
            msg = "GeminiProvider needs an API key"
            raise ValueError(msg)
        self._models = dict(models)
        self._thinking_budget = thinking_budget
        self._timeout = timeout_seconds
        self._max_retries = max(0, max_retries)
        self._backoff_base = backoff_base_seconds
        self._backoff_max = backoff_max_seconds
        # The SDK's own retry is switched off: one retry policy (ours) is easier to reason about
        # and to test, and it lets us count every attempt in the ledger.
        http_options = gt.HttpOptions(
            # Structured output lives on v1beta. google-genai 3.x defaults a Gemini Developer
            # API client to v1, where the API answers every JSON-mode request with
            # `400 INVALID_ARGUMENT: JSON mode is not enabled for api version v1`. Plain text
            # calls still work, which is what made this so quiet: the engine looked healthy,
            # the model answered, and every tool that asks for structured output — worksheets,
            # Test Me, the Roulette, the Skill Quest quiz, flashcards — failed at the last step
            # with "the model rejected the request" (#919).
            api_version="v1beta",
            timeout=int(timeout_seconds * 1000),
            retry_options=gt.HttpRetryOptions(attempts=1),
        )
        self._client = client or genai.Client(api_key=api_key, http_options=http_options)

    # --- Provider protocol -------------------------------------------------------------------

    def model_for(self, purpose: Purpose) -> str:
        return self._models[purpose]

    async def generate_text(
        self, messages: Sequence[Message], *, purpose: Purpose, options: CallOptions
    ) -> TextResult:
        model = self.model_for(purpose)
        system, contents = _split_messages(messages)
        config = self._config(system, options, schema=None)
        started = time.perf_counter()
        response: gt.GenerateContentResponse = await self._with_retries(
            "generate_content",
            lambda: self._client.aio.models.generate_content(
                model=model, contents=contents, config=config
            ),
        )
        return _text_result(response, model, started)

    async def generate_json(
        self,
        messages: Sequence[Message],
        *,
        purpose: Purpose,
        schema: type[BaseModel],
        options: CallOptions,
    ) -> TextResult:
        model = self.model_for(purpose)
        system, contents = _split_messages(messages)
        config = self._config(system, options, schema=schema)
        started = time.perf_counter()
        response: gt.GenerateContentResponse = await self._with_retries(
            "generate_content",
            lambda: self._client.aio.models.generate_content(
                model=model, contents=contents, config=config
            ),
        )
        return _text_result(response, model, started)

    async def stream_text(
        self, messages: Sequence[Message], *, purpose: Purpose, options: CallOptions
    ) -> AsyncIterator[str | TextResult]:
        model = self.model_for(purpose)
        system, contents = _split_messages(messages)
        config = self._config(system, options, schema=None)
        started = time.perf_counter()
        # Retries only cover opening the stream; once text has been yielded there is no way to
        # replay it, so a mid-stream failure surfaces as an error to the caller.
        stream: AsyncIterator[gt.GenerateContentResponse] = await self._with_retries(
            "generate_content_stream",
            lambda: self._client.aio.models.generate_content_stream(
                model=model, contents=contents, config=config
            ),
        )
        chunks: list[str] = []
        usage = Usage()
        finish_reason: str | None = None
        try:
            async for chunk in stream:
                _raise_if_blocked(chunk)
                text = chunk.text
                if text:
                    chunks.append(text)
                    yield text
                if chunk.usage_metadata is not None:
                    usage = _usage_from(chunk.usage_metadata)
                finish_reason = _finish_reason(chunk) or finish_reason
        except (genai_errors.APIError, httpx.HTTPError) as exc:
            raise _translate(exc) from exc
        yield TextResult(
            text="".join(chunks),
            model=model,
            usage=usage,
            latency_ms=_elapsed_ms(started),
            finish_reason=finish_reason,
        )

    async def embed(self, texts: Sequence[str], *, task: EmbedTask = "document") -> EmbedResult:
        model = self.model_for("embed")
        config = gt.EmbedContentConfig(
            task_type=_EMBED_TASK_TYPES[task], output_dimensionality=EMBEDDING_DIM
        )
        started = time.perf_counter()
        embed_contents: list[gt.ContentUnion] = list(texts)
        response: gt.EmbedContentResponse = await self._with_retries(
            "embed_content",
            lambda: self._client.aio.models.embed_content(
                model=model, contents=embed_contents, config=config
            ),
        )
        vectors = [list(item.values or []) for item in (response.embeddings or [])]
        if len(vectors) != len(texts):
            msg = f"embedding returned {len(vectors)} vectors for {len(texts)} inputs"
            raise LLMError(msg)
        # The embedding endpoint reports characters, not tokens; keep the estimate honest.
        input_tokens = sum(max(1, (len(t) + 3) // 4) for t in texts)
        return EmbedResult(
            vectors=vectors,
            model=model,
            usage=Usage(input_tokens=input_tokens),
            latency_ms=_elapsed_ms(started),
        )

    async def count_tokens(self, messages: Sequence[Message], *, purpose: Purpose) -> int:
        model = self.model_for(purpose)
        system, contents = _split_messages(messages)
        config = gt.CountTokensConfig(system_instruction=system) if system else None
        response: gt.CountTokensResponse = await self._with_retries(
            "count_tokens",
            lambda: self._client.aio.models.count_tokens(
                model=model, contents=contents, config=config
            ),
        )
        return int(response.total_tokens or 0)

    # --- Internals ---------------------------------------------------------------------------

    def _config(
        self, system: str | None, options: CallOptions, *, schema: type[BaseModel] | None
    ) -> gt.GenerateContentConfig:
        config = gt.GenerateContentConfig(
            system_instruction=system,
            temperature=options.temperature,
            max_output_tokens=options.max_output_tokens,
            safety_settings=list(UNDER_18_SAFETY),
            candidate_count=1,
        )
        if schema is not None:
            config.response_mime_type = "application/json"
            config.response_json_schema = schema.model_json_schema()
        elif options.json_reply:
            config.response_mime_type = "application/json"
        thinking = (
            options.thinking_budget
            if options.thinking_budget is not None
            else self._thinking_budget
        )
        if thinking is not None:
            config.thinking_config = gt.ThinkingConfig(thinking_budget=thinking)
        return config

    async def _with_retries[T](self, operation: str, call: Any) -> T:
        """Runs ``call`` under the per-call timeout, retrying transient failures with backoff."""
        attempt = 0
        while True:
            try:
                async with asyncio.timeout(self._timeout):
                    result: T = await call()
                return result
            except (genai_errors.APIError, httpx.HTTPError, TimeoutError) as exc:
                error = _translate(exc)
                retryable = _is_retryable(exc)
                if not retryable or attempt >= self._max_retries:
                    log.warning(
                        "gemini call failed",
                        extra={
                            "operation": operation,
                            "attempt": attempt + 1,
                            "code": error.code,
                            "retryable": retryable,
                        },
                    )
                    raise error from exc
                delay = self._backoff(attempt)
                log.info(
                    "gemini call retrying",
                    extra={"operation": operation, "attempt": attempt + 1, "delay_s": delay},
                )
                await asyncio.sleep(delay)
                attempt += 1

    def _backoff(self, attempt: int) -> float:
        # Full jitter: somewhere between 0 and the capped exponential delay.
        ceiling = min(self._backoff_max, self._backoff_base * (2**attempt))
        return random.uniform(0, ceiling)  # noqa: S311 - jitter, not cryptography


# --- Message / response helpers ------------------------------------------------------------------


def _split_messages(messages: Sequence[Message]) -> tuple[str | None, list[gt.ContentUnion]]:
    """System messages become the system instruction; the rest become alternating contents."""
    system_parts = [m.content for m in messages if m.role == "system"]
    # google-genai >= 2.24 types ``contents`` as a union list; the alias keeps mypy exact.
    contents: list[gt.ContentUnion] = [
        gt.Content(
            role="model" if m.role == "assistant" else "user",
            parts=[gt.Part.from_text(text=m.content)],
        )
        for m in messages
        if m.role != "system"
    ]
    if not contents:
        msg = "at least one user message is required"
        raise ValueError(msg)
    return ("\n\n".join(system_parts) or None), contents


def _usage_from(meta: gt.GenerateContentResponseUsageMetadata | None) -> Usage:
    if meta is None:
        return Usage()
    return Usage(
        input_tokens=meta.prompt_token_count or 0,
        output_tokens=meta.candidates_token_count or 0,
        thinking_tokens=meta.thoughts_token_count or 0,
    )


def _finish_reason(response: gt.GenerateContentResponse) -> str | None:
    candidate = response.candidates[0] if response.candidates else None
    if candidate is None or candidate.finish_reason is None:
        return None
    return str(candidate.finish_reason.value)


def _raise_if_blocked(response: gt.GenerateContentResponse) -> None:
    feedback = response.prompt_feedback
    if feedback is not None and feedback.block_reason:
        raise LLMBlockedError(
            "The request was blocked by the model's safety settings",
            details={
                "stage": "prompt",
                "reason": str(feedback.block_reason.value),
                "message": feedback.block_reason_message,
            },
        )
    candidate = response.candidates[0] if response.candidates else None
    if candidate is not None and candidate.finish_reason in _BLOCKED_FINISH:
        raise LLMBlockedError(
            "The model's answer was withheld by its safety settings",
            details={"stage": "response", "reason": str(candidate.finish_reason.value)},
        )


def _text_result(response: gt.GenerateContentResponse, model: str, started: float) -> TextResult:
    _raise_if_blocked(response)
    text = response.text or ""
    if not text and not response.candidates:
        raise LLMError("The model returned no candidates", details={"model": model})
    return TextResult(
        text=text,
        model=model,
        usage=_usage_from(response.usage_metadata),
        latency_ms=_elapsed_ms(started),
        finish_reason=_finish_reason(response),
    )


def _elapsed_ms(started: float) -> int:
    return int((time.perf_counter() - started) * 1000)


def _is_retryable(exc: BaseException) -> bool:
    if isinstance(exc, TimeoutError | httpx.TimeoutException | httpx.TransportError):
        return True
    if isinstance(exc, genai_errors.APIError):
        return exc.code in _RETRYABLE_STATUS
    return False


def _translate(exc: BaseException) -> LLMError:
    """SDK / transport exception → engine error, without leaking request payloads."""
    if isinstance(exc, TimeoutError | httpx.TimeoutException):
        return LLMTimeoutError("The model did not answer in time")
    if isinstance(exc, genai_errors.APIError):
        details: dict[str, Any] = {"status": exc.code, "reason": exc.status}
        if exc.code == 429:
            return LLMError("The model is rate-limited; try again shortly", details=details)
        if exc.code in (401, 403):
            return LLMError("The engine's model credentials were rejected", details=details)
        if exc.code == 400:
            return LLMError("The model rejected the request", details=details)
        return LLMError("The model returned an error", details=details)
    if isinstance(exc, httpx.HTTPError):
        return LLMError("Could not reach the model", details={"reason": type(exc).__name__})
    return LLMError("The model call failed", details={"reason": type(exc).__name__})


__all__ = ["UNDER_18_SAFETY", "GeminiProvider"]
