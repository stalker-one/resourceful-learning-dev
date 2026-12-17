"""Cost estimation and the ``llm_calls`` ledger.

Prices are USD per one million tokens. The table below is the default; ``LLM_PRICES`` (a JSON
object ``{"model": {"input": x, "output": y}}``) overrides or extends it so a price change is a
config change, not a deploy. Unknown models are costed at zero and logged once, never guessed.
"""

from __future__ import annotations

import json
import logging
import uuid
from dataclasses import dataclass, field
from datetime import UTC, datetime
from decimal import ROUND_HALF_UP, Decimal
from typing import Any, Protocol

from app.core.llm.types import Purpose, Usage

log = logging.getLogger(__name__)

# Published list prices at the time of writing (USD per 1M tokens); override via LLM_PRICES.
DEFAULT_PRICES: dict[str, dict[str, float]] = {
    "gemini-2.5-flash": {"input": 0.30, "output": 2.50},
    "gemini-2.5-flash-lite": {"input": 0.10, "output": 0.40},
    "gemini-2.5-pro": {"input": 1.25, "output": 10.00},
    "gemini-3.5-flash": {"input": 0.30, "output": 2.50},
    "gemini-embedding-001": {"input": 0.15, "output": 0.0},
}

_unknown_models_reported: set[str] = set()


def load_prices(override_json: str | None) -> dict[str, dict[str, float]]:
    prices = {model: dict(price) for model, price in DEFAULT_PRICES.items()}
    if override_json and override_json.strip():
        loaded = json.loads(override_json)
        if not isinstance(loaded, dict):
            msg = "LLM_PRICES must be a JSON object of model -> {input, output}"
            raise ValueError(msg)
        for model, price in loaded.items():
            prices[str(model)] = {
                "input": float(price.get("input", 0.0)),
                "output": float(price.get("output", 0.0)),
            }
    return prices


def estimate_cost_usd(model: str, usage: Usage, prices: dict[str, dict[str, float]]) -> Decimal:
    price = prices.get(model)
    if price is None:
        if model not in _unknown_models_reported:
            _unknown_models_reported.add(model)
            log.warning("no price configured for model; costing at zero", extra={"model": model})
        return Decimal("0")
    per_million = Decimal(1_000_000)
    cost = (
        Decimal(usage.input_tokens) * Decimal(str(price["input"]))
        + Decimal(usage.output_tokens + usage.thinking_tokens) * Decimal(str(price["output"]))
    ) / per_million
    return cost.quantize(Decimal("0.000001"), rounding=ROUND_HALF_UP)


@dataclass(frozen=True, slots=True)
class CallRecord:
    """One row of the ledger, in provider-neutral terms."""

    tool: str
    purpose: Purpose
    model: str
    status: str
    usage: Usage
    latency_ms: int
    cost_usd: Decimal
    request_id: str | None = None
    user_id: str | None = None
    school_id: str | None = None
    job_id: uuid.UUID | None = None
    prompt_version_id: uuid.UUID | None = None
    cache_hit: bool = False
    error: str | None = None
    tags: dict[str, str] = field(default_factory=dict)
    created_at: datetime = field(default_factory=lambda: datetime.now(UTC))


class CallRecorder(Protocol):
    async def record(self, call: CallRecord) -> None: ...


class ListRecorder:
    """In-memory recorder for tests and for processes without a database."""

    def __init__(self) -> None:
        self.calls: list[CallRecord] = []

    async def record(self, call: CallRecord) -> None:
        self.calls.append(call)


class DatabaseRecorder:
    """Writes each call to ``llm_calls``. A failure to record is logged, never raised."""

    def __init__(self, db: Any) -> None:
        self._db = db

    async def record(self, call: CallRecord) -> None:
        from app.core.models import LlmCall

        try:
            async with self._db.session() as session:
                session.add(
                    LlmCall(
                        request_id=call.request_id,
                        job_id=call.job_id,
                        tool=call.tool,
                        purpose=call.purpose,
                        model=call.model,
                        prompt_version_id=call.prompt_version_id,
                        user_id=call.user_id,
                        school_id=call.school_id,
                        status=call.status,
                        input_tokens=call.usage.input_tokens,
                        output_tokens=call.usage.output_tokens + call.usage.thinking_tokens,
                        cost_usd=call.cost_usd,
                        latency_ms=call.latency_ms,
                        error=call.error,
                    )
                )
        except Exception:
            log.exception(
                "could not record llm call", extra={"tool": call.tool, "model": call.model}
            )
