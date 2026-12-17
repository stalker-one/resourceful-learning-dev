"""Errors the LLM layer raises. All derive from :class:`EngineError` (standard error body)."""

from __future__ import annotations

from typing import Any

from app.core.errors import EngineError


class LLMError(EngineError):
    """The model could not be reached or answered with an error after retries."""

    status_code = 502
    code = "LLM_UNAVAILABLE"


class LLMTimeoutError(LLMError):
    code = "LLM_TIMEOUT"


class LLMBlockedError(LLMError):
    """The model refused the request or its answer was blocked by safety settings."""

    status_code = 422
    code = "LLM_BLOCKED"


class LLMOutputInvalidError(EngineError):
    """Structured output still failed schema validation after the repair round trip."""

    status_code = 502
    code = "LLM_OUTPUT_INVALID"

    def __init__(self, message: str, *, details: Any | None = None) -> None:
        super().__init__(message, details=details)


class BudgetExceededError(EngineError):
    """The prompt (or the requested output) does not fit the token budget for this call."""

    status_code = 400
    code = "LLM_BUDGET_EXCEEDED"


class LLMNotConfiguredError(EngineError):
    status_code = 503
    code = "LLM_NOT_CONFIGURED"
