"""Provider-neutral types shared by every model adapter."""

from collections.abc import AsyncIterator
from dataclasses import dataclass, field
from typing import Literal, Protocol

Role = Literal["user", "assistant"]


@dataclass(frozen=True)
class ChatMessage:
    role: Role
    content: str


@dataclass(frozen=True)
class ChatRequest:
    model: str  # the provider's own model id, e.g. "claude-haiku-5-5"
    messages: list[ChatMessage]
    system: str | None = None
    max_tokens: int = 2048


@dataclass
class Usage:
    input_tokens: int = 0  # uncached input
    output_tokens: int = 0
    cached_tokens: int = 0  # input read from the provider's prompt cache


@dataclass(frozen=True)
class TextDelta:
    text: str
    type: Literal["text"] = "text"


@dataclass(frozen=True)
class ChatResult:
    text: str
    usage: Usage
    stop_reason: str  # "end", "max_tokens", "refusal", or the provider's raw value
    type: Literal["done"] = "done"
    extra: dict[str, str] = field(default_factory=dict)


ChatEvent = TextDelta | ChatResult


class ChatProvider(Protocol):
    name: str

    def stream(self, request: ChatRequest) -> AsyncIterator[ChatEvent]:
        """Yield text deltas, then exactly one ChatResult as the last event."""
        ...


class LLMError(Exception):
    """A provider call failed. `code` is safe to show to users; `retryable` hints the UI."""

    def __init__(self, code: str, message: str, *, retryable: bool = False) -> None:
        super().__init__(message)
        self.code = code
        self.retryable = retryable
