"""OpenAI models through the official `openai` SDK (Chat Completions, streamed)."""

from collections.abc import AsyncIterator
from typing import Any, cast

import openai
from openai.types.chat import ChatCompletionMessageParam

from app.llm.base import ChatEvent, ChatRequest, ChatResult, LLMError, TextDelta, Usage

STOP_REASONS = {"stop": "end", "length": "max_tokens", "content_filter": "refusal"}


def map_error(exc: openai.OpenAIError) -> LLMError:
    if isinstance(exc, openai.RateLimitError):
        return LLMError(
            "rate_limited", "The model provider is busy. Try again shortly.", retryable=True
        )
    if isinstance(exc, openai.AuthenticationError | openai.PermissionDeniedError):
        return LLMError("provider_auth", "The model provider rejected the API key.")
    if isinstance(exc, openai.APIStatusError) and exc.status_code >= 500:
        return LLMError(
            "provider_unavailable", "The model provider is unavailable.", retryable=True
        )
    if isinstance(exc, openai.APIConnectionError):
        return LLMError(
            "provider_unavailable", "Could not reach the model provider.", retryable=True
        )
    return LLMError("provider_error", "The model provider returned an error.")


class OpenAIProvider:
    name = "openai"

    def __init__(
        self,
        api_key: str | None = None,
        *,
        timeout: float = 120.0,
        max_retries: int = 3,
        client: openai.AsyncOpenAI | None = None,
    ) -> None:
        self.client = client or openai.AsyncOpenAI(
            api_key=api_key, timeout=timeout, max_retries=max_retries
        )

    async def stream(self, request: ChatRequest) -> AsyncIterator[ChatEvent]:
        messages: list[dict[str, Any]] = []
        if request.system:
            messages.append({"role": "developer", "content": request.system})
        messages += [{"role": m.role, "content": m.content} for m in request.messages]

        parts: list[str] = []
        usage = Usage()
        finish = "stop"
        try:
            stream = await self.client.chat.completions.create(
                model=request.model,
                messages=cast(list[ChatCompletionMessageParam], messages),
                max_completion_tokens=request.max_tokens,
                stream=True,
                stream_options={"include_usage": True},
            )
            async for chunk in stream:
                if chunk.usage:
                    cached = 0
                    details = chunk.usage.prompt_tokens_details
                    if details and details.cached_tokens:
                        cached = details.cached_tokens
                    usage = Usage(
                        input_tokens=chunk.usage.prompt_tokens - cached,
                        output_tokens=chunk.usage.completion_tokens,
                        cached_tokens=cached,
                    )
                for choice in chunk.choices:
                    if choice.delta.content:
                        parts.append(choice.delta.content)
                        yield TextDelta(choice.delta.content)
                    if choice.delta.refusal:
                        finish = "content_filter"
                    if choice.finish_reason:
                        finish = choice.finish_reason
        except openai.OpenAIError as exc:
            raise map_error(exc) from exc

        yield ChatResult(
            text="".join(parts), usage=usage, stop_reason=STOP_REASONS.get(finish, finish)
        )
