"""Real Gemini calls. Opt in with ``pytest -m live`` and a ``GEMINI_API_KEY`` in the environment.

These spend tokens and need the network, so they are deselected by default (``-m "not live"``
in CI). They double as a fixture recorder: run with ``-s`` and each test prints its answer in the
``tests/fixtures/llm`` format.
"""

from __future__ import annotations

import json
import os

import pytest
from pydantic import BaseModel, Field

from app.core.llm import CallOptions, ListRecorder, LlmService, Message, TokenBudget
from app.core.llm.gemini import GeminiProvider

pytestmark = pytest.mark.live

API_KEY = os.environ.get("GEMINI_API_KEY", "")
MODELS = {
    "generate": os.environ.get("GEMINI_MODEL_GENERATE", "gemini-2.5-flash"),
    "validate": os.environ.get("GEMINI_MODEL_VALIDATE", "gemini-2.5-flash"),
    "critic": os.environ.get("GEMINI_MODEL_VALIDATE", "gemini-2.5-flash"),
    "embed": os.environ.get("GEMINI_MODEL_EMBED", "gemini-embedding-001"),
}


class Question(BaseModel):
    prompt: str
    answer: str
    marks: int = Field(ge=1, le=5)


class MiniWorksheet(BaseModel):
    title: str
    questions: list[Question] = Field(min_length=2, max_length=3)


@pytest.fixture
def service() -> LlmService:
    if not API_KEY:
        pytest.skip("GEMINI_API_KEY not set")
    provider = GeminiProvider(api_key=API_KEY, models=MODELS, thinking_budget=0)
    return LlmService(provider, recorder=ListRecorder())


def _print_fixture(kind: str, **fields: object) -> None:
    print("\n" + json.dumps({"kind": kind, **fields}, indent=2))  # noqa: T201 - recorder


async def test_live_generate_text(service: LlmService) -> None:
    result = await service.generate_text(
        [Message("user", "Reply with the single word: ready")],
        tool="live-test",
        budget=TokenBudget(max_input_tokens=1_000, max_output_tokens=50),
        options=CallOptions(temperature=0),
    )
    assert "ready" in result.text.lower()
    assert result.usage.input_tokens > 0
    _print_fixture("text", model=result.model, text=result.text, usage=result.usage.__dict__)


async def test_live_generate_structured(service: LlmService) -> None:
    result = await service.generate_structured(
        MiniWorksheet,
        [
            Message("system", "You write short UK KS2 maths worksheets."),
            Message("user", "Two or three questions on fractions of amounts, one mark each."),
        ],
        tool="live-test",
        options=CallOptions(temperature=0.2),
    )
    assert 2 <= len(result.value.questions) <= 3
    assert result.repairs == 0
    _print_fixture(
        "json",
        model=result.model,
        value=result.value.model_dump(),
        usage=result.usage.__dict__,
        latency_ms=result.latency_ms,
    )


async def test_live_embed(service: LlmService) -> None:
    result = await service.embed(["fractions of amounts", "photosynthesis"], tool="live-test")
    assert len(result.vectors) == 2
    assert len(result.vectors[0]) == 768


async def test_live_count_tokens(service: LlmService) -> None:
    count = await service.count_tokens(
        [Message("system", "Be brief."), Message("user", "How many tokens is this?")],
        purpose="generate",
    )
    assert count > 0
