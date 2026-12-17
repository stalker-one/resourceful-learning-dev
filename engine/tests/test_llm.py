"""LLM layer: budgets, cost, the service's ledger + metrics, the structured guard, the fake."""

from __future__ import annotations

from decimal import Decimal

import pytest
from fastapi.testclient import TestClient
from pydantic import BaseModel, Field

from app.core.auth import UserContext
from app.core.context import set_user_context
from app.core.llm import (
    BudgetExceededError,
    CallOptions,
    FakeProvider,
    ListRecorder,
    LLMBlockedError,
    LLMError,
    LLMNotConfiguredError,
    LLMOutputInvalidError,
    LlmService,
    Message,
    TextResult,
    TokenBudget,
    Usage,
    build_provider,
    estimate_cost_usd,
    estimate_tokens,
    load_prices,
)
from app.core.llm.service import REPAIR_INSTRUCTION
from app.core.metrics import Metrics
from app.main import create_app
from tests.conftest import make_settings


class Question(BaseModel):
    prompt: str
    answer: str
    marks: int = Field(ge=1)


class Worksheet(BaseModel):
    title: str
    questions: list[Question] = Field(min_length=1)


PROMPT = [
    Message("system", "You write UK KS2 maths worksheets."),
    Message("user", "Three questions on fractions of amounts."),
]


def make_service(
    provider: FakeProvider | None = None, *, metrics: Metrics | None = None
) -> tuple[LlmService, FakeProvider, ListRecorder]:
    provider = provider or FakeProvider()
    recorder = ListRecorder()
    service = LlmService(provider, recorder=recorder, metrics=metrics, prices=load_prices(None))
    return service, provider, recorder


# --- budgets & cost -----------------------------------------------------------------------------


def test_estimate_tokens_is_roughly_four_chars_per_token() -> None:
    assert estimate_tokens("") == 0
    assert estimate_tokens("abcd") == 1
    assert estimate_tokens("a" * 400) == 100


def test_budget_check_raises_with_details() -> None:
    budget = TokenBudget(max_input_tokens=10, max_output_tokens=5)
    budget.check(10)
    with pytest.raises(BudgetExceededError) as info:
        budget.check(11)
    assert info.value.code == "LLM_BUDGET_EXCEEDED"
    assert info.value.details == {"prompt_tokens": 11, "max_input_tokens": 10}


async def test_budget_fit_keeps_whole_blocks_in_order() -> None:
    budget = TokenBudget(max_input_tokens=10, max_output_tokens=5)
    fixed = "a" * 8  # 2 tokens
    blocks = ["b" * 12, "c" * 12, "d" * 12, "e" * 4]  # 3, 3, 3, 1 tokens
    kept = await budget.fit(fixed, blocks)
    assert kept == ["b" * 12, "c" * 12]  # 2 + 3 + 3 = 8; the next 3 would overflow


async def test_budget_fit_refuses_when_fixed_text_alone_overflows() -> None:
    budget = TokenBudget(max_input_tokens=1, max_output_tokens=5)
    with pytest.raises(BudgetExceededError):
        await budget.fit("a" * 40, [])


def test_cost_uses_price_table_and_counts_thinking_as_output() -> None:
    prices = load_prices(None)
    usage = Usage(input_tokens=1_000_000, output_tokens=500_000, thinking_tokens=500_000)
    assert estimate_cost_usd("gemini-2.5-flash", usage, prices) == Decimal("2.800000")


def test_cost_is_zero_for_unknown_models() -> None:
    assert estimate_cost_usd("mystery-model", Usage(10, 10), load_prices(None)) == Decimal("0")


def test_price_overrides_extend_the_table() -> None:
    prices = load_prices('{"gemini-2.5-flash": {"input": 1, "output": 2}, "new": {"input": 3}}')
    assert prices["gemini-2.5-flash"] == {"input": 1.0, "output": 2.0}
    assert prices["new"] == {"input": 3.0, "output": 0.0}
    assert "gemini-2.5-pro" in prices


def test_price_override_must_be_an_object() -> None:
    with pytest.raises(ValueError, match="JSON object"):
        load_prices("[1, 2]")


# --- service: ledger and metrics -----------------------------------------------------------------


async def test_generate_text_records_a_ledger_row_and_metrics() -> None:
    metrics = Metrics()
    service, provider, recorder = make_service(metrics=metrics)
    provider.queue_text("Hello", usage=Usage(input_tokens=12, output_tokens=3))
    set_user_context(UserContext(user_id="u1", role="teacher", school_id="s1"))
    try:
        result = await service.generate_text(
            PROMPT, tool="worksheet-builder", options=CallOptions(tags={"topic": "t1"})
        )
    finally:
        set_user_context(None)

    assert result.text == "Hello"
    assert len(recorder.calls) == 1
    row = recorder.calls[0]
    assert row.tool == "worksheet-builder"
    assert row.purpose == "generate"
    assert row.model == "fake-generate"
    assert row.status == "ok"
    assert row.usage == Usage(12, 3)
    assert row.user_id == "u1"
    assert row.school_id == "s1"
    assert row.tags == {"topic": "t1"}
    assert row.cost_usd == Decimal("0")  # fake models are unpriced

    text = metrics.exposition().decode()
    assert 'llm_calls_total{model="fake-generate",status="ok",tool="worksheet-builder"} 1.0' in text
    assert 'llm_tokens_total{direction="input"} 12.0' in text
    assert 'llm_tokens_total{direction="output"} 3.0' in text
    assert 'llm_latency_seconds_count{model="fake-generate",tool="worksheet-builder"} 1.0' in text


async def test_failures_are_recorded_with_their_status_and_re_raised() -> None:
    service, provider, recorder = make_service()
    provider.queue_error(LLMBlockedError("blocked", details={"reason": "SAFETY"}))
    with pytest.raises(LLMBlockedError):
        await service.generate_text(PROMPT, tool="t")
    assert recorder.calls[0].status == "blocked"
    assert recorder.calls[0].error == "LLM_BLOCKED"

    provider.queue_fixture("blocked")
    with pytest.raises(LLMBlockedError) as info:
        await service.generate_text(PROMPT, tool="t")
    assert info.value.details == {"stage": "prompt", "reason": "SAFETY"}


async def test_prompt_over_budget_is_refused_before_any_call() -> None:
    service, provider, recorder = make_service()
    provider.queue_text("never used")
    huge = [Message("user", "x" * 4_000)]
    with pytest.raises(BudgetExceededError):
        await service.generate_text(
            huge, tool="t", budget=TokenBudget(max_input_tokens=100, max_output_tokens=10)
        )
    assert provider.calls == []
    assert recorder.calls == []


async def test_budget_caps_output_tokens_unless_the_tool_sets_them() -> None:
    service, provider, _ = make_service()
    provider.queue_text("a").queue_text("b")
    budget = TokenBudget(max_input_tokens=1_000, max_output_tokens=321)
    await service.generate_text(PROMPT, tool="t", budget=budget)
    await service.generate_text(
        PROMPT, tool="t", budget=budget, options=CallOptions(max_output_tokens=50)
    )
    assert provider.calls[0].options is not None
    assert provider.calls[0].options.max_output_tokens == 321
    assert provider.calls[1].options is not None
    assert provider.calls[1].options.max_output_tokens == 50


async def test_budget_cap_keeps_the_callers_other_options() -> None:
    # Filling in the output cap used to rebuild the options and drop these (#1208).
    service, provider, _ = make_service()
    provider.queue_text("a")
    budget = TokenBudget(max_input_tokens=1_000, max_output_tokens=321)
    await service.generate_text(
        PROMPT,
        tool="t",
        budget=budget,
        options=CallOptions(thinking_budget=0, json_reply=True, tags={"k": "v"}),
    )
    options = provider.calls[0].options
    assert options is not None
    assert options.max_output_tokens == 321
    assert options.thinking_budget == 0
    assert options.json_reply is True
    assert options.tags == {"k": "v"}


async def test_stream_text_yields_chunks_then_the_result_and_records_once() -> None:
    service, provider, recorder = make_service()
    provider.queue_text("one two three")
    items = [item async for item in service.stream_text(PROMPT, tool="t")]
    assert items[:-1] == ["one ", "two ", "three"]
    assert isinstance(items[-1], TextResult)
    assert items[-1].text == "one two three"
    assert len(recorder.calls) == 1


async def test_embed_records_and_returns_one_vector_per_text() -> None:
    service, _, recorder = make_service()
    result = await service.embed(["fractions", "decimals"], tool="rag")
    assert len(result.vectors) == 2
    assert len(result.vectors[0]) == 768
    assert result.vectors[0] != result.vectors[1]
    assert recorder.calls[0].purpose == "embed"

    empty = await service.embed([], tool="rag")
    assert empty.vectors == []
    assert len(recorder.calls) == 1


# --- structured guard ----------------------------------------------------------------------------


async def test_structured_output_parses_fixture_into_the_schema() -> None:
    service, provider, recorder = make_service()
    provider.queue_fixture("worksheet_sample")
    result = await service.generate_structured(Worksheet, PROMPT, tool="worksheet-builder")
    assert result.value.title == "Fractions of amounts"
    assert [q.answer for q in result.value.questions] == ["18", "18", "40"]
    assert result.repairs == 0
    assert result.model == "gemini-2.5-flash"
    assert result.usage == Usage(412, 96, 40)
    assert provider.calls[0].schema is Worksheet
    # Priced from the fixture's real model name and usage.
    assert recorder.calls[0].cost_usd == Decimal("0.000464")


async def test_structured_output_strips_code_fences() -> None:
    service, provider, _ = make_service()
    body = '{"title": "T", "questions": [{"prompt": "p", "answer": "a", "marks": 1}]}'
    provider.queue_text(f"```json\n{body}\n```")
    result = await service.generate_structured(Worksheet, PROMPT, tool="t")
    assert result.value.questions[0].marks == 1
    assert result.raw_text.startswith("```json")


async def test_structured_output_repairs_once_with_the_validation_errors() -> None:
    service, provider, recorder = make_service()
    provider.queue_json({"title": "T", "questions": []})  # violates min_length
    provider.queue_json({"title": "T", "questions": [{"prompt": "p", "answer": "a", "marks": 2}]})

    result = await service.generate_structured(Worksheet, PROMPT, tool="t")

    assert result.repairs == 1
    assert result.value.questions[0].marks == 2
    assert [c.status for c in recorder.calls] == ["invalid_output", "ok"]
    assert "questions" in (recorder.calls[0].error or "")

    repair_call = provider.calls[1]
    assert repair_call.messages[-2].role == "assistant"
    assert repair_call.messages[-1].role == "user"
    assert repair_call.messages[-1].content.startswith(REPAIR_INSTRUCTION.split("{errors}")[0])
    assert "questions" in repair_call.messages[-1].content
    assert result.usage.total_tokens == sum(c.usage.total_tokens for c in recorder.calls)


async def test_structured_output_gives_up_after_one_repair() -> None:
    service, provider, recorder = make_service()
    provider.queue_text("not json at all").queue_text("{}")
    with pytest.raises(LLMOutputInvalidError) as info:
        await service.generate_structured(Worksheet, PROMPT, tool="t")
    assert info.value.code == "LLM_OUTPUT_INVALID"
    assert info.value.status_code == 502
    assert info.value.details["schema"] == "Worksheet"
    assert info.value.details["repairs"] == 1
    assert [c.status for c in recorder.calls] == ["invalid_output", "invalid_output"]
    assert provider.pending == 0


async def test_structured_output_cut_off_at_the_limit_starts_again_from_the_prompt() -> None:
    # A model looping inside one string fills the output limit (#1208). Handing that back would
    # ask it to finish the loop, so the second try is the original prompt again.
    service, provider, recorder = make_service()
    looping = '{"title": "T", "questions": [{"prompt": "' + "the cat sat " * 200
    provider.queue_text(looping, finish_reason="MAX_TOKENS")
    provider.queue_json({"title": "T", "questions": [{"prompt": "p", "answer": "a", "marks": 1}]})

    result = await service.generate_structured(Worksheet, PROMPT, tool="t")

    assert result.repairs == 1
    assert [c.status for c in recorder.calls] == ["invalid_output", "ok"]
    assert provider.calls[1].messages == provider.calls[0].messages


async def test_structured_output_cut_off_twice_reports_why() -> None:
    service, provider, _ = make_service()
    provider.queue_text('{"title": "', finish_reason="MAX_TOKENS")
    provider.queue_text('{"title": "', finish_reason="MAX_TOKENS")
    with pytest.raises(LLMOutputInvalidError) as info:
        await service.generate_structured(Worksheet, PROMPT, tool="t")
    assert info.value.details["finish"] == "MAX_TOKENS"
    assert provider.pending == 0


async def test_provider_errors_inside_structured_calls_are_recorded_and_raised() -> None:
    service, provider, recorder = make_service()
    provider.queue_error(LLMError("down"))
    with pytest.raises(LLMError):
        await service.generate_structured(Worksheet, PROMPT, tool="t")
    assert recorder.calls[0].status == "error"


# --- fake provider ------------------------------------------------------------------------------


async def test_fake_refuses_to_answer_without_a_script() -> None:
    provider = FakeProvider()
    with pytest.raises(AssertionError, match="no scripted answer"):
        await provider.generate_text(PROMPT, purpose="generate", options=CallOptions())


async def test_fake_count_tokens_matches_the_estimate() -> None:
    provider = FakeProvider()
    assert await provider.count_tokens(PROMPT, purpose="generate") == sum(
        estimate_tokens(m.content) for m in PROMPT
    )


# --- settings & wiring ---------------------------------------------------------------------------


def test_provider_resolution_from_settings() -> None:
    assert make_settings().resolved_llm_provider == "none"
    assert make_settings(llm_provider="fake").resolved_llm_provider == "fake"
    assert make_settings(gemini_api_key="k" * 20).resolved_llm_provider == "gemini"
    assert make_settings(gemini_api_key="   ").resolved_llm_provider == "none"
    assert build_provider(make_settings()) is None
    assert isinstance(build_provider(make_settings(llm_provider="fake")), FakeProvider)


def test_gemini_provider_requires_a_key_and_fake_is_refused_in_production() -> None:
    with pytest.raises(ValueError, match="GEMINI_API_KEY is required"):
        make_settings(llm_provider="gemini")
    with pytest.raises(ValueError, match="LLM_PROVIDER=fake"):
        make_settings(
            engine_env="production",
            llm_provider="fake",
            engine_service_secret="a-long-enough-production-secret",
        )


def test_invalid_price_overrides_fail_at_boot() -> None:
    with pytest.raises(ValueError, match="LLM_PRICES"):
        make_settings(llm_prices="not json")
    assert make_settings(llm_prices="").llm_prices is None


def test_app_builds_the_service_and_health_reports_it() -> None:
    app = create_app(make_settings(llm_provider="fake"))
    with TestClient(app) as client:
        assert isinstance(app.state.llm, LlmService)
        assert isinstance(app.state.llm.provider, FakeProvider)
        body = client.get("/health").json()
        assert body["checks"]["llm"] == "ok"
        assert body["models"]["provider"] == "fake"


def test_get_llm_dependency_is_503_without_a_model() -> None:
    from fastapi import Depends

    from app.core.llm import get_llm

    app = create_app(make_settings())

    @app.get("/probe")
    async def probe(llm: LlmService = Depends(get_llm)) -> dict[str, str]:  # noqa: B008
        return {"model": llm.model_for("generate")}

    with TestClient(app) as client:
        res = client.get("/probe")
        assert res.status_code == 503
        assert res.json()["error"]["code"] == LLMNotConfiguredError.code
