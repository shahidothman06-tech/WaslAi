"""The catalogue of models Wasl can use, their prices, and which ones are available right now.

A model is available when its provider's API key is set in the server environment.
The free test model is available whenever `ENABLE_TEST_MODEL` is on (the default).
"""

from dataclasses import dataclass
from decimal import Decimal
from functools import lru_cache
from typing import Literal

from app.core.config import Settings, get_settings
from app.llm.anthropic_provider import AnthropicProvider
from app.llm.base import ChatProvider, LLMError, Usage
from app.llm.fake import FakeProvider
from app.llm.openai_provider import OpenAIProvider

Tier = Literal["test", "fast", "balanced", "advanced"]
MILLION = Decimal(1_000_000)


@dataclass(frozen=True)
class ModelInfo:
    id: str  # "<provider>:<model>", stored on agents and usage rows
    provider: str
    model: str
    label: str
    tier: Tier
    # US dollars per million tokens.
    input_price: Decimal
    output_price: Decimal
    cached_input_price: Decimal
    context_window: int

    def cost(self, usage: Usage) -> Decimal:
        total = (
            usage.input_tokens * self.input_price
            + usage.output_tokens * self.output_price
            + usage.cached_tokens * self.cached_input_price
        ) / MILLION
        return total.quantize(Decimal("0.000001"))


def _m(
    provider: str,
    model: str,
    label: str,
    tier: Tier,
    inp: str,
    out: str,
    cached: str,
    context: int,
) -> ModelInfo:
    return ModelInfo(
        id=f"{provider}:{model}",
        provider=provider,
        model=model,
        label=label,
        tier=tier,
        input_price=Decimal(inp),
        output_price=Decimal(out),
        cached_input_price=Decimal(cached),
        context_window=context,
    )


# Prices checked December 2026 (see docs/costs.md). Cached input is billed at about 10% of input.
MODELS: tuple[ModelInfo, ...] = (
    _m("test", "echo", "Wasl test model (free)", "test", "0", "0", "0", 100_000),
    _m(
        "anthropic", "claude-haiku-5-5", "Claude Haiku 5.5", "fast", "0.10", "0.50", "0.01", 200_000
    ),
    _m(
        "anthropic",
        "claude-sonnet-5-5",
        "Claude Sonnet 5.5",
        "balanced",
        "2",
        "10",
        "0.20",
        1_000_000,
    ),
    _m("anthropic", "claude-opus-5-5", "Claude Opus 5.5", "advanced", "4", "20", "0.40", 1_000_000),
    _m("openai", "gpt-5.4-nano", "GPT-5.4 nano", "fast", "0.20", "1.25", "0.02", 400_000),
    _m("openai", "gpt-5.4-mini", "GPT-5.4 mini", "balanced", "0.75", "4.50", "0.075", 400_000),
)
BY_ID = {m.id: m for m in MODELS}

# With no DEFAULT_MODEL set: the cheapest real model that has a key, else the test model.
DEFAULT_ORDER = (
    "anthropic:claude-haiku-5-5",
    "openai:gpt-5.4-nano",
    "test:echo",
)


def provider_enabled(provider: str, settings: Settings) -> bool:
    if provider == "test":
        return settings.enable_test_model
    if provider == "anthropic":
        return settings.anthropic_api_key is not None
    if provider == "openai":
        return settings.openai_api_key is not None
    return False


def available_models(settings: Settings | None = None) -> list[ModelInfo]:
    settings = settings or get_settings()
    return [m for m in MODELS if provider_enabled(m.provider, settings)]


def default_model_id(settings: Settings | None = None) -> str:
    settings = settings or get_settings()
    available = {m.id for m in available_models(settings)}
    if settings.default_model and settings.default_model in available:
        return settings.default_model
    for model_id in DEFAULT_ORDER:
        if model_id in available:
            return model_id
    raise LLMError("no_models", "No AI model is configured on the server.")


def resolve(model_id: str | None, settings: Settings | None = None) -> ModelInfo:
    """Return the model for `model_id` (or the default), refusing ones that are not available."""
    settings = settings or get_settings()
    info = BY_ID.get(model_id or default_model_id(settings))
    if not info or not provider_enabled(info.provider, settings):
        raise LLMError("model_unavailable", "This model is not available.")
    return info


@lru_cache
def get_provider(provider: str) -> ChatProvider:
    settings = get_settings()
    if provider == "test":
        return FakeProvider(delay_ms=settings.test_model_delay_ms)
    if provider == "anthropic" and settings.anthropic_api_key:
        return AnthropicProvider(
            settings.anthropic_api_key.get_secret_value(),
            timeout=settings.llm_timeout_seconds,
            max_retries=settings.llm_max_retries,
        )
    if provider == "openai" and settings.openai_api_key:
        return OpenAIProvider(
            settings.openai_api_key.get_secret_value(),
            timeout=settings.llm_timeout_seconds,
            max_retries=settings.llm_max_retries,
        )
    raise LLMError("model_unavailable", "This model is not available.")
