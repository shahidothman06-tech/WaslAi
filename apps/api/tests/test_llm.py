"""Model layer unit tests. No network: real SDK clients are replaced with small fakes."""

from collections.abc import AsyncIterator
from decimal import Decimal
from types import SimpleNamespace
from typing import Any

import anthropic
import httpx2
import openai
import pytest
from openai.types.chat import ChatCompletionChunk

from app.core.config import Settings
from app.llm import registry
from app.llm.anthropic_provider import AnthropicProvider
from app.llm.base import ChatEvent, ChatMessage, ChatRequest, ChatResult, LLMError, TextDelta, Usage
from app.llm.fake import FakeProvider
from app.llm.openai_provider import OpenAIProvider


async def collect(stream: AsyncIterator[ChatEvent]) -> tuple[str, ChatResult]:
    text, result = "", None
    async for event in stream:
        if isinstance(event, TextDelta):
            text += event.text
        else:
            result = event
    assert result is not None
    return text, result


def req(content: str, max_tokens: int = 2048) -> ChatRequest:
    return ChatRequest(
        model="m",
        messages=[ChatMessage("user", content)],
        system="Be brief.",
        max_tokens=max_tokens,
    )


# --- free test model -------------------------------------------------------------------------


async def test_fake_model_streams_english_reply() -> None:
    text, result = await collect(FakeProvider(delay_ms=0).stream(req("Hello there")))
    assert "free test model" in text
    assert '"Hello there"' in text
    assert result.text == text
    assert result.stop_reason == "end"
    assert result.usage.input_tokens > 0 and result.usage.output_tokens > 0


async def test_fake_model_answers_arabic_in_arabic() -> None:
    text, _ = await collect(FakeProvider(delay_ms=0).stream(req("مرحبا، كيف حالك؟")))
    assert "نموذج الاختبار المجاني" in text


async def test_fake_model_respects_max_tokens() -> None:
    text, result = await collect(FakeProvider(delay_ms=0).stream(req("Hello", max_tokens=10)))
    assert result.stop_reason == "max_tokens"
    assert len(text) <= 40


# --- prices and registry ---------------------------------------------------------------------


def test_cost_uses_per_million_prices() -> None:
    haiku = registry.BY_ID["anthropic:claude-haiku-5-5"]
    cost = haiku.cost(Usage(input_tokens=1_000_000, output_tokens=200_000, cached_tokens=500_000))
    # 1M * 0.10 + 0.2M * 0.50 + 0.5M * 0.01
    assert cost == Decimal("0.205000")
    assert registry.BY_ID["test:echo"].cost(Usage(10_000, 10_000, 0)) == 0


def test_only_test_model_without_keys() -> None:
    s = Settings(anthropic_api_key="", openai_api_key=" ")
    assert s.anthropic_api_key is None and s.openai_api_key is None
    assert [m.id for m in registry.available_models(s)] == ["test:echo"]
    assert registry.default_model_id(s) == "test:echo"


def test_keys_unlock_models_and_pick_cheapest_default() -> None:
    s = Settings(anthropic_api_key="sk-ant-x", openai_api_key="sk-x")
    ids = {m.id for m in registry.available_models(s)}
    assert {"anthropic:claude-sonnet-5-5", "openai:gpt-5.4-mini", "test:echo"} <= ids
    assert registry.default_model_id(s) == "anthropic:claude-haiku-5-5"
    s2 = Settings(anthropic_api_key="sk-ant-x", default_model="anthropic:claude-sonnet-5-5")
    assert registry.default_model_id(s2) == "anthropic:claude-sonnet-5-5"


def test_resolve_refuses_unavailable_models() -> None:
    s = Settings()
    with pytest.raises(LLMError) as exc:
        registry.resolve("anthropic:claude-opus-5-5", s)
    assert exc.value.code == "model_unavailable"
    with pytest.raises(LLMError):
        registry.resolve("nope:nothing", s)
    off = Settings(enable_test_model=False)
    with pytest.raises(LLMError) as exc:
        registry.default_model_id(off)
    assert exc.value.code == "no_models"


# --- Anthropic adapter -----------------------------------------------------------------------


class FakeAnthropicStream:
    def __init__(self, chunks: list[str], final: Any) -> None:
        self.chunks, self.final = chunks, final

    async def __aenter__(self) -> "FakeAnthropicStream":
        return self

    async def __aexit__(self, *_: object) -> None:
        return None

    @property
    async def text_stream(self) -> AsyncIterator[str]:  # type: ignore[misc]
        for c in self.chunks:
            yield c

    async def get_final_message(self) -> Any:
        return self.final


class FakeAnthropicClient:
    def __init__(self, stream: FakeAnthropicStream | Exception) -> None:
        self.calls: list[dict[str, Any]] = []

        def make_stream(**kwargs: Any) -> FakeAnthropicStream:
            self.calls.append(kwargs)
            if isinstance(stream, Exception):
                raise stream
            return stream

        self.messages = SimpleNamespace(stream=make_stream)


async def test_anthropic_adapter_streams_and_reports_usage() -> None:
    final = SimpleNamespace(
        content=[SimpleNamespace(type="text", text="Hi there")],
        stop_reason="end_turn",
        usage=SimpleNamespace(
            input_tokens=12,
            output_tokens=3,
            cache_creation_input_tokens=4,
            cache_read_input_tokens=100,
        ),
    )
    client = FakeAnthropicClient(FakeAnthropicStream(["Hi ", "there"], final))
    provider = AnthropicProvider(client=client)  # type: ignore[arg-type]
    text, result = await collect(provider.stream(req("Hello")))
    assert text == "Hi there"
    assert result.stop_reason == "end"
    assert result.usage == Usage(input_tokens=16, output_tokens=3, cached_tokens=100)
    call = client.calls[0]
    assert call["system"] == "Be brief."
    assert call["messages"] == [{"role": "user", "content": "Hello"}]


async def test_anthropic_adapter_maps_refusal_and_errors() -> None:
    final = SimpleNamespace(
        content=[],
        stop_reason="refusal",
        usage=SimpleNamespace(
            input_tokens=5,
            output_tokens=0,
            cache_creation_input_tokens=None,
            cache_read_input_tokens=None,
        ),
    )
    provider = AnthropicProvider(client=FakeAnthropicClient(FakeAnthropicStream([], final)))  # type: ignore[arg-type]
    _, result = await collect(provider.stream(req("x")))
    assert result.stop_reason == "refusal"

    request = httpx2.Request("POST", "https://api.anthropic.com/v1/messages")
    err = anthropic.RateLimitError(
        "slow down", response=httpx2.Response(429, request=request), body=None
    )
    provider = AnthropicProvider(client=FakeAnthropicClient(err))  # type: ignore[arg-type]
    with pytest.raises(LLMError) as exc:
        await collect(provider.stream(req("x")))
    assert exc.value.code == "rate_limited" and exc.value.retryable


# --- OpenAI adapter --------------------------------------------------------------------------


def chunk(data: dict[str, Any]) -> ChatCompletionChunk:
    base = {"id": "c1", "object": "chat.completion.chunk", "created": 0, "model": "gpt-5.4-mini"}
    return ChatCompletionChunk.model_validate({**base, **data})


class FakeOpenAIClient:
    def __init__(self, chunks: list[ChatCompletionChunk] | Exception) -> None:
        self.calls: list[dict[str, Any]] = []

        async def create(**kwargs: Any) -> AsyncIterator[ChatCompletionChunk]:
            self.calls.append(kwargs)
            if isinstance(chunks, Exception):
                raise chunks

            async def gen() -> AsyncIterator[ChatCompletionChunk]:
                for c in chunks:
                    yield c

            return gen()

        self.chat = SimpleNamespace(completions=SimpleNamespace(create=create))


async def test_openai_adapter_streams_and_reports_usage() -> None:
    chunks = [
        chunk({"choices": [{"index": 0, "delta": {"content": "Hel"}}]}),
        chunk({"choices": [{"index": 0, "delta": {"content": "lo"}, "finish_reason": "length"}]}),
        chunk(
            {
                "choices": [],
                "usage": {
                    "prompt_tokens": 50,
                    "completion_tokens": 2,
                    "total_tokens": 52,
                    "prompt_tokens_details": {"cached_tokens": 20},
                },
            }
        ),
    ]
    client = FakeOpenAIClient(chunks)
    provider = OpenAIProvider(client=client)  # type: ignore[arg-type]
    text, result = await collect(provider.stream(req("Hi")))
    assert text == "Hello"
    assert result.stop_reason == "max_tokens"
    assert result.usage == Usage(input_tokens=30, output_tokens=2, cached_tokens=20)
    call = client.calls[0]
    assert call["messages"][0] == {"role": "developer", "content": "Be brief."}
    assert call["stream_options"] == {"include_usage": True}


async def test_openai_adapter_maps_auth_error() -> None:
    request = httpx2.Request("POST", "https://api.openai.com/v1/chat/completions")
    err = openai.AuthenticationError(
        "bad key", response=httpx2.Response(401, request=request), body=None
    )
    provider = OpenAIProvider(client=FakeOpenAIClient(err))  # type: ignore[arg-type]
    with pytest.raises(LLMError) as exc:
        await collect(provider.stream(req("x")))
    assert exc.value.code == "provider_auth" and not exc.value.retryable
