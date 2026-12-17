"""LLM access for every tool (ADR-0006: Gemini behind a provider abstraction).

Tools depend on :class:`LlmService` through :func:`get_llm`; nothing outside this package imports
the Gemini SDK. :func:`build_llm_service` is called once in the application lifespan.
"""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from fastapi import Request

from app.core.llm.budget import DEFAULT_BUDGETS, TokenBudget, estimate_tokens
from app.core.llm.cost import (
    CallRecord,
    CallRecorder,
    DatabaseRecorder,
    ListRecorder,
    estimate_cost_usd,
    load_prices,
)
from app.core.llm.errors import (
    BudgetExceededError,
    LLMBlockedError,
    LLMError,
    LLMNotConfiguredError,
    LLMOutputInvalidError,
    LLMTimeoutError,
)
from app.core.llm.fake import FakeProvider
from app.core.llm.provider import Provider
from app.core.llm.service import LlmService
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

if TYPE_CHECKING:
    from app.core.metrics import Metrics
    from app.core.settings import Settings


def build_provider(settings: Settings) -> Provider | None:
    """The provider the settings ask for, or ``None`` when no model is configured."""
    resolved = settings.resolved_llm_provider
    if resolved == "fake":
        return FakeProvider()
    if resolved == "gemini":
        from app.core.llm.gemini import GeminiProvider

        assert settings.gemini_api_key is not None  # guaranteed by Settings validation
        return GeminiProvider(
            api_key=settings.gemini_api_key.get_secret_value(),
            models={
                "generate": settings.gemini_model_generate,
                "validate": settings.gemini_model_validate,
                "critic": settings.gemini_model_validate,
                "embed": settings.gemini_model_embed,
            },
            thinking_budget=settings.gemini_thinking_budget,
            timeout_seconds=settings.llm_timeout_seconds,
            max_retries=settings.llm_max_retries,
        )
    return None


def build_llm_service(
    settings: Settings, *, db: Any | None, metrics: Metrics | None
) -> LlmService | None:
    provider = build_provider(settings)
    if provider is None:
        return None
    recorder: CallRecorder = DatabaseRecorder(db) if db is not None else ListRecorder()
    return LlmService(
        provider,
        recorder=recorder,
        metrics=metrics,
        prices=load_prices(settings.llm_prices),
    )


def get_llm(request: Request) -> LlmService:
    """FastAPI dependency: the process-wide service, or 503 when no model is configured."""
    service: LlmService | None = getattr(request.app.state, "llm", None)
    if service is None:
        raise LLMNotConfiguredError(
            "No language model is configured (set GEMINI_API_KEY or LLM_PROVIDER)"
        )
    return service


__all__ = [
    "DEFAULT_BUDGETS",
    "BudgetExceededError",
    "CallOptions",
    "CallRecord",
    "CallRecorder",
    "DatabaseRecorder",
    "EmbedResult",
    "EmbedTask",
    "FakeProvider",
    "LLMBlockedError",
    "LLMError",
    "LLMNotConfiguredError",
    "LLMOutputInvalidError",
    "LLMTimeoutError",
    "ListRecorder",
    "LlmService",
    "Message",
    "Provider",
    "Purpose",
    "StructuredResult",
    "TextResult",
    "TokenBudget",
    "Usage",
    "build_llm_service",
    "build_provider",
    "estimate_cost_usd",
    "estimate_tokens",
    "get_llm",
    "load_prices",
]
