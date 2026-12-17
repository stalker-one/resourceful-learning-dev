"""GeminiProvider against a stubbed google-genai client: request shape, retries, timeouts, safety.

Nothing here touches the network; ``tests/test_llm_live.py`` does, behind the ``live`` marker.
"""

from __future__ import annotations

import asyncio
import inspect
from collections.abc import AsyncIterator
from typing import Any

import httpx
import pytest
from google.genai import errors as genai_errors
from google.genai import types as gt
from pydantic import BaseModel

from app.core.llm import CallOptions, LLMBlockedError, LLMError, LLMTimeoutError, Message
from app.core.llm.gemini import UNDER_18_SAFETY, GeminiProvider

MODELS = {
    "generate": "gemini-2.5-flash",
    "validate": "gemini-2.5-flash-lite",
    "critic": "gemini-2.5-flash-lite",
    "embed": "gemini-embedding-001",
}
PROMPT = [Message("system", "Be brief."), Message("user", "Say hi.")]


class Answer(BaseModel):
    text: str


def api_error(code: int, status: str = "ERROR") -> genai_errors.APIError:
    return genai_errors.APIError(code, {"error": {"code": code, "message": "x", "status": status}})


def response(
    text: str | None = "hi",
    *,
    finish: gt.FinishReason | None = gt.FinishReason.STOP,
    block_reason: gt.BlockedReason | None = None,
    usage: tuple[int, int, int] = (10, 5, 0),
) -> gt.GenerateContentResponse:
    candidates = []
    if text is not None:
        candidates.append(
            gt.Candidate(
                content=gt.Content(role="model", parts=[gt.Part.from_text(text=text)]),
                finish_reason=finish,
            )
        )
    feedback = (
        gt.GenerateContentResponsePromptFeedback(block_reason=block_reason)
        if block_reason is not None
        else None
    )
    return gt.GenerateContentResponse(
        candidates=candidates,
        prompt_feedback=feedback,
        usage_metadata=gt.GenerateContentResponseUsageMetadata(
            prompt_token_count=usage[0],
            candidates_token_count=usage[1],
            thoughts_token_count=usage[2],
        ),
    )


class StubModels:
    """Records every call and answers from a script of responses / exceptions."""

    def __init__(self, script: list[Any]) -> None:
        self.script = list(script)
        self.calls: list[dict[str, Any]] = []

    def _next(self, **kwargs: Any) -> Any:
        self.calls.append(kwargs)
        item = self.script.pop(0)
        if isinstance(item, BaseException):
            raise item
        return item

    async def generate_content(self, **kwargs: Any) -> gt.GenerateContentResponse:
        result = self._next(**kwargs)
        if inspect.iscoroutinefunction(result):
            return await result()
        return result  # type: ignore[no-any-return]

    async def generate_content_stream(
        self, **kwargs: Any
    ) -> AsyncIterator[gt.GenerateContentResponse]:
        chunks = self._next(**kwargs)

        async def gen() -> AsyncIterator[gt.GenerateContentResponse]:
            for chunk in chunks:
                if isinstance(chunk, BaseException):
                    raise chunk
                yield chunk

        return gen()

    async def embed_content(self, **kwargs: Any) -> gt.EmbedContentResponse:
        return self._next(**kwargs)  # type: ignore[no-any-return]

    async def count_tokens(self, **kwargs: Any) -> gt.CountTokensResponse:
        return self._next(**kwargs)  # type: ignore[no-any-return]


class StubClient:
    def __init__(self, script: list[Any]) -> None:
        self.models = StubModels(script)

    @property
    def aio(self) -> StubClient:
        return self


def make_provider(script: list[Any], **overrides: Any) -> tuple[GeminiProvider, StubModels]:
    client = StubClient(script)
    kwargs: dict[str, Any] = {
        "api_key": "",
        "models": MODELS,
        "timeout_seconds": 0.2,
        "max_retries": 2,
        "backoff_base_seconds": 0.0,
        "backoff_max_seconds": 0.0,
        "client": client,
    }
    kwargs.update(overrides)
    return GeminiProvider(**kwargs), client.models


# --- request shape -------------------------------------------------------------------------------


async def test_generate_text_maps_messages_and_applies_safety_and_options() -> None:
    provider, stub = make_provider([response("hello")])
    result = await provider.generate_text(
        [*PROMPT, Message("assistant", "Hi."), Message("user", "Again.")],
        purpose="generate",
        options=CallOptions(temperature=0.2, max_output_tokens=99),
    )

    assert result.text == "hello"
    assert result.model == "gemini-2.5-flash"
    assert result.usage.input_tokens == 10
    assert result.usage.output_tokens == 5
    assert result.finish_reason == "STOP"

    call = stub.calls[0]
    assert call["model"] == "gemini-2.5-flash"
    config: gt.GenerateContentConfig = call["config"]
    assert config.system_instruction == "Be brief."
    assert config.temperature == 0.2
    assert config.max_output_tokens == 99
    assert config.safety_settings == list(UNDER_18_SAFETY)
    assert config.response_mime_type is None
    assert config.thinking_config is None
    roles = [c.role for c in call["contents"]]
    assert roles == ["user", "model", "user"]


async def test_generate_json_constrains_the_response_to_the_schema() -> None:
    provider, stub = make_provider([response('{"text": "x"}')])
    await provider.generate_json(PROMPT, purpose="validate", schema=Answer, options=CallOptions())
    config: gt.GenerateContentConfig = stub.calls[0]["config"]
    assert stub.calls[0]["model"] == "gemini-2.5-flash-lite"
    assert config.response_mime_type == "application/json"
    assert config.response_json_schema == Answer.model_json_schema()


async def test_thinking_budget_is_passed_when_configured() -> None:
    provider, stub = make_provider([response()], thinking_budget=0)
    await provider.generate_text(PROMPT, purpose="generate", options=CallOptions())
    config: gt.GenerateContentConfig = stub.calls[0]["config"]
    assert config.thinking_config is not None
    assert config.thinking_config.thinking_budget == 0


async def test_a_call_can_turn_thinking_off_and_ask_for_json() -> None:
    """#989: copying work turns thinking off for itself, whatever the provider's default."""
    provider, stub = make_provider([response()], thinking_budget=2048)
    await provider.generate_text(
        PROMPT, purpose="generate", options=CallOptions(thinking_budget=0, json_reply=True)
    )
    config: gt.GenerateContentConfig = stub.calls[0]["config"]
    assert config.thinking_config is not None
    assert config.thinking_config.thinking_budget == 0
    assert config.response_mime_type == "application/json"


async def test_thinking_tokens_are_reported_separately() -> None:
    provider, _ = make_provider([response(usage=(10, 5, 7))])
    result = await provider.generate_text(PROMPT, purpose="generate", options=CallOptions())
    assert result.usage.thinking_tokens == 7
    assert result.usage.total_tokens == 22


async def test_a_user_message_is_required() -> None:
    provider, _ = make_provider([])
    with pytest.raises(ValueError, match="user message"):
        await provider.generate_text(
            [Message("system", "only")], purpose="generate", options=CallOptions()
        )


# --- blocking ------------------------------------------------------------------------------------


async def test_blocked_prompt_raises_llm_blocked() -> None:
    provider, _ = make_provider([response(None, block_reason=gt.BlockedReason.SAFETY)])
    with pytest.raises(LLMBlockedError) as info:
        await provider.generate_text(PROMPT, purpose="generate", options=CallOptions())
    assert info.value.status_code == 422
    assert info.value.details["stage"] == "prompt"
    assert info.value.details["reason"] == "SAFETY"


async def test_withheld_answer_raises_llm_blocked() -> None:
    provider, _ = make_provider([response("", finish=gt.FinishReason.PROHIBITED_CONTENT)])
    with pytest.raises(LLMBlockedError) as info:
        await provider.generate_text(PROMPT, purpose="generate", options=CallOptions())
    assert info.value.details == {"stage": "response", "reason": "PROHIBITED_CONTENT"}


async def test_truncated_answer_is_returned_with_its_finish_reason() -> None:
    provider, _ = make_provider([response("partial", finish=gt.FinishReason.MAX_TOKENS)])
    result = await provider.generate_text(PROMPT, purpose="generate", options=CallOptions())
    assert result.text == "partial"
    assert result.finish_reason == "MAX_TOKENS"


# --- retries / timeouts ---------------------------------------------------------------------------


async def test_retries_rate_limits_and_server_errors_then_succeeds() -> None:
    provider, stub = make_provider([api_error(429), api_error(503), response("ok")])
    result = await provider.generate_text(PROMPT, purpose="generate", options=CallOptions())
    assert result.text == "ok"
    assert len(stub.calls) == 3


async def test_gives_up_after_max_retries() -> None:
    provider, stub = make_provider([api_error(500), api_error(500), api_error(500)])
    with pytest.raises(LLMError) as info:
        await provider.generate_text(PROMPT, purpose="generate", options=CallOptions())
    assert info.value.code == "LLM_UNAVAILABLE"
    assert info.value.details["status"] == 500
    assert len(stub.calls) == 3  # 1 + max_retries


async def test_client_errors_are_not_retried() -> None:
    provider, stub = make_provider([api_error(400, "INVALID_ARGUMENT"), response()])
    with pytest.raises(LLMError) as info:
        await provider.generate_text(PROMPT, purpose="generate", options=CallOptions())
    assert info.value.details == {"status": 400, "reason": "INVALID_ARGUMENT"}
    assert len(stub.calls) == 1


async def test_bad_credentials_have_a_clear_message() -> None:
    provider, _ = make_provider([api_error(403, "PERMISSION_DENIED")])
    with pytest.raises(LLMError, match="credentials"):
        await provider.generate_text(PROMPT, purpose="generate", options=CallOptions())


async def test_transport_failures_are_retried_then_reported() -> None:
    provider, stub = make_provider(
        [httpx.ConnectError("refused"), httpx.ReadError("reset"), response("ok")]
    )
    result = await provider.generate_text(PROMPT, purpose="generate", options=CallOptions())
    assert result.text == "ok"
    assert len(stub.calls) == 3

    provider, _ = make_provider([httpx.ConnectError("refused")], max_retries=0)
    with pytest.raises(LLMError, match="Could not reach"):
        await provider.generate_text(PROMPT, purpose="generate", options=CallOptions())


async def test_slow_calls_time_out_and_are_retried() -> None:
    async def hang() -> gt.GenerateContentResponse:
        await asyncio.sleep(5)
        return response()

    provider, stub = make_provider([hang, hang], max_retries=1, timeout_seconds=0.05)
    with pytest.raises(LLMTimeoutError) as info:
        await provider.generate_text(PROMPT, purpose="generate", options=CallOptions())
    assert info.value.code == "LLM_TIMEOUT"
    assert len(stub.calls) == 2


async def test_sdk_timeouts_map_to_llm_timeout() -> None:
    provider, _ = make_provider([httpx.ReadTimeout("slow")], max_retries=0)
    with pytest.raises(LLMTimeoutError):
        await provider.generate_text(PROMPT, purpose="generate", options=CallOptions())


# --- streaming / embed / count ------------------------------------------------------------------


async def test_stream_yields_text_then_a_result_with_usage() -> None:
    chunks = [
        response("Hel", finish=None, usage=(0, 0, 0)),
        response("lo", finish=gt.FinishReason.STOP, usage=(10, 2, 0)),
    ]
    provider, _ = make_provider([chunks])
    items = [
        item
        async for item in provider.stream_text(PROMPT, purpose="generate", options=CallOptions())
    ]
    assert items[:-1] == ["Hel", "lo"]
    final = items[-1]
    assert not isinstance(final, str)
    assert final.text == "Hello"
    assert final.usage.input_tokens == 10
    assert final.finish_reason == "STOP"


async def test_stream_open_is_retried_but_mid_stream_failures_are_not() -> None:
    provider, stub = make_provider([api_error(503), [response("a"), api_error(500)]])
    with pytest.raises(LLMError):
        async for _ in provider.stream_text(PROMPT, purpose="generate", options=CallOptions()):
            pass
    assert len(stub.calls) == 2


async def test_embed_uses_the_embedding_model_with_fixed_dimensions() -> None:
    provider, stub = make_provider(
        [
            gt.EmbedContentResponse(
                embeddings=[
                    gt.ContentEmbedding(values=[0.1, 0.2]),
                    gt.ContentEmbedding(values=[0.3]),
                ]
            )
        ]
    )
    result = await provider.embed(["a", "b"], task="query")
    assert result.vectors == [[0.1, 0.2], [0.3]]
    assert result.model == "gemini-embedding-001"
    call = stub.calls[0]
    assert call["model"] == "gemini-embedding-001"
    assert call["config"].output_dimensionality == 768
    assert call["config"].task_type == "RETRIEVAL_QUERY"


async def test_embed_count_mismatch_is_an_error() -> None:
    provider, _ = make_provider(
        [gt.EmbedContentResponse(embeddings=[gt.ContentEmbedding(values=[0.1])])]
    )
    with pytest.raises(LLMError, match="1 vectors for 2"):
        await provider.embed(["a", "b"])


async def test_count_tokens_includes_the_system_instruction() -> None:
    provider, stub = make_provider([gt.CountTokensResponse(total_tokens=42)])
    assert await provider.count_tokens(PROMPT, purpose="generate") == 42
    assert stub.calls[0]["config"].system_instruction == "Be brief."


def test_provider_needs_a_key_without_an_injected_client() -> None:
    with pytest.raises(ValueError, match="API key"):
        GeminiProvider(api_key="", models=MODELS)
