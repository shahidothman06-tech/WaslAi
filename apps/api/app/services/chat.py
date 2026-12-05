"""Run a chat turn through the model layer and record what it cost."""

import time
import uuid
from collections.abc import AsyncIterator
from dataclasses import dataclass
from datetime import UTC, datetime
from decimal import Decimal
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.logging import get_logger
from app.llm.base import ChatEvent, ChatMessage, ChatRequest, ChatResult, LLMError, Usage
from app.llm.registry import BY_ID, ModelInfo, get_provider
from app.models import UsageEvent

log = get_logger(__name__)


@dataclass(frozen=True)
class TurnDone:
    """The last event of a turn: the model's result plus what it cost."""

    result: ChatResult
    model: ModelInfo
    cost_usd: Decimal
    latency_ms: int
    type: str = "turn_done"


async def record_usage(
    db: AsyncSession,
    *,
    workspace_id: uuid.UUID,
    user_id: uuid.UUID | None,
    model: ModelInfo,
    usage: Usage,
    latency_ms: int | None,
    kind: str = "chat",
    agent_id: uuid.UUID | None = None,
) -> Decimal:
    cost = model.cost(usage)
    db.add(
        UsageEvent(
            workspace_id=workspace_id,
            user_id=user_id,
            agent_id=agent_id,
            kind=kind,
            provider=model.provider,
            model=model.model,
            input_tokens=usage.input_tokens,
            output_tokens=usage.output_tokens,
            cached_tokens=usage.cached_tokens,
            cost_usd=cost,
            latency_ms=latency_ms,
        )
    )
    await db.commit()
    return cost


async def run_turn(
    sessionmaker: async_sessionmaker[AsyncSession],
    *,
    workspace_id: uuid.UUID,
    user_id: uuid.UUID | None,
    model: ModelInfo,
    messages: list[ChatMessage],
    system: str | None = None,
    max_tokens: int = 2048,
    agent_id: uuid.UUID | None = None,
    kind: str = "chat",
) -> AsyncIterator[ChatEvent | TurnDone]:
    """Stream one model reply. Usage is saved even if the reply was cut short by max_tokens.

    Takes a sessionmaker rather than a session: the stream outlives the request's own session.
    """
    provider = get_provider(model.provider)
    request = ChatRequest(
        model=model.model, messages=messages, system=system, max_tokens=max_tokens
    )
    started = time.monotonic()
    result: ChatResult | None = None
    async for event in provider.stream(request):
        if isinstance(event, ChatResult):
            result = event
        else:
            yield event
    if result is None:
        raise LLMError("provider_error", "The model ended without a result.")
    latency_ms = int((time.monotonic() - started) * 1000)
    async with sessionmaker() as db:
        cost = await record_usage(
            db,
            workspace_id=workspace_id,
            user_id=user_id,
            model=model,
            usage=result.usage,
            latency_ms=latency_ms,
            agent_id=agent_id,
            kind=kind,
        )
    log.info(
        "llm_turn",
        model=model.id,
        input_tokens=result.usage.input_tokens,
        output_tokens=result.usage.output_tokens,
        cost_usd=str(cost),
        latency_ms=latency_ms,
        stop_reason=result.stop_reason,
    )
    yield TurnDone(result=result, model=model, cost_usd=cost, latency_ms=latency_ms)


@dataclass(frozen=True)
class ModelUsage:
    model_id: str
    label: str
    calls: int
    input_tokens: int
    output_tokens: int
    cost_usd: Decimal


async def complete(sessionmaker: async_sessionmaker[AsyncSession], **kwargs: Any) -> TurnDone:
    """Run a turn without streaming and return the final result."""
    done: TurnDone | None = None
    async for event in run_turn(sessionmaker, **kwargs):
        if isinstance(event, TurnDone):
            done = event
    assert done is not None  # run_turn always ends with TurnDone or raises
    return done


async def month_usage(db: AsyncSession, workspace_id: uuid.UUID) -> list[ModelUsage]:
    now = datetime.now(UTC)
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    rows = await db.execute(
        select(
            UsageEvent.provider,
            UsageEvent.model,
            func.count(),
            func.coalesce(func.sum(UsageEvent.input_tokens + UsageEvent.cached_tokens), 0),
            func.coalesce(func.sum(UsageEvent.output_tokens), 0),
            func.coalesce(func.sum(UsageEvent.cost_usd), 0),
        )
        .where(UsageEvent.workspace_id == workspace_id, UsageEvent.created_at >= month_start)
        .group_by(UsageEvent.provider, UsageEvent.model)
        .order_by(func.sum(UsageEvent.cost_usd).desc())
    )
    out = []
    for provider, model, calls, inp, outp, cost in rows.all():
        model_id = f"{provider}:{model}"
        info = BY_ID.get(model_id)
        out.append(
            ModelUsage(
                model_id=model_id,
                label=info.label if info else model,
                calls=calls,
                input_tokens=int(inp),
                output_tokens=int(outp),
                cost_usd=Decimal(cost),
            )
        )
    return out
