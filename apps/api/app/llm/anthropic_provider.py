"""Claude models through the official `anthropic` SDK."""

from collections.abc import AsyncIterator
from typing import Any, cast

import anthropic
from anthropic.types import MessageParam

from app.llm.base import ChatEvent, ChatRequest, ChatResult, LLMError, TextDelta, Usage

STOP_REASONS = {"end_turn": "end", "stop_sequence": "end", "max_tokens": "max_tokens"}


def map_error(exc: anthropic.APIError) -> LLMError:
    if isinstance(exc, anthropic.RateLimitError):
        return LLMError(
            "rate_limited", "The model provider is busy. Try again shortly.", retryable=True
        )
    if isinstance(exc, anthropic.AuthenticationError | anthropic.PermissionDeniedError):
        return LLMError("provider_auth", "The model provider rejected the API key.")
    if isinstance(exc, anthropic.APIStatusError) and exc.status_code >= 500:
        return LLMError(
            "provider_unavailable", "The model provider is unavailable.", retryable=True
        )
    if isinstance(exc, anthropic.APIConnectionError):
        return LLMError(
            "provider_unavailable", "Could not reach the model provider.", retryable=True
        )
    return LLMError("provider_error", "The model provider returned an error.")


class AnthropicProvider:
    name = "anthropic"

    def __init__(
        self,
        api_key: str | None = None,
        *,
        timeout: float = 120.0,
        max_retries: int = 3,
        client: anthropic.AsyncAnthropic | None = None,
    ) -> None:
        # The key is read only on the server, from the environment. It never reaches the browser.
        self.client = client or anthropic.AsyncAnthropic(
            api_key=api_key, timeout=timeout, max_retries=max_retries
        )

    async def stream(self, request: ChatRequest) -> AsyncIterator[ChatEvent]:
        kwargs: dict[str, Any] = {}
        if request.system:
            kwargs["system"] = request.system
        try:
            async with self.client.messages.stream(
                model=request.model,
                max_tokens=request.max_tokens,
                messages=cast(
                    list[MessageParam],
                    [{"role": m.role, "content": m.content} for m in request.messages],
                ),
                **kwargs,
            ) as stream:
                async for text in stream.text_stream:
                    yield TextDelta(text)
                final = await stream.get_final_message()
        except anthropic.APIError as exc:
            raise map_error(exc) from exc

        u = final.usage
        usage = Usage(
            # Cache writes are billed close to normal input, so count them as input.
            input_tokens=u.input_tokens + (u.cache_creation_input_tokens or 0),
            output_tokens=u.output_tokens,
            cached_tokens=u.cache_read_input_tokens or 0,
        )
        text = "".join(b.text for b in final.content if b.type == "text")
        raw = final.stop_reason or "end_turn"
        yield ChatResult(text=text, usage=usage, stop_reason=STOP_REASONS.get(raw, raw))
