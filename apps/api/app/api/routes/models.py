"""AI models: list what's available, try one in the playground, see this month's usage."""

import json
from collections.abc import AsyncIterator
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from app.api.deps import CurrentUser, require_role
from app.core.config import get_settings
from app.core.errors import AppError
from app.core.logging import get_logger
from app.core.rate_limit import rate_limiter
from app.db.session import DbSession, get_sessionmaker
from app.llm import registry
from app.llm.base import ChatMessage, LLMError, TextDelta
from app.models import Workspace, WorkspaceMember, WorkspaceRole
from app.services import chat

router = APIRouter(tags=["models"])
log = get_logger(__name__)

Membership = tuple[Workspace, WorkspaceMember]
MemberAccess = Annotated[Membership, Depends(require_role(WorkspaceRole.member))]
ViewerAccess = Annotated[Membership, Depends(require_role(WorkspaceRole.viewer))]

PLAYGROUND_RATE_PER_MINUTE = 20


class ModelOut(BaseModel):
    id: str
    label: str
    provider: str
    tier: str
    is_test: bool
    input_price: Decimal  # USD per million tokens
    output_price: Decimal


class ModelsOut(BaseModel):
    default: str | None
    models: list[ModelOut]


@router.get("/models", response_model=ModelsOut)
async def list_models(_: CurrentUser) -> ModelsOut:
    models = registry.available_models()
    try:
        default: str | None = registry.default_model_id()
    except LLMError:
        default = None
    return ModelsOut(
        default=default,
        models=[
            ModelOut(
                id=m.id,
                label=m.label,
                provider=m.provider,
                tier=m.tier,
                is_test=m.provider == "test",
                input_price=m.input_price,
                output_price=m.output_price,
            )
            for m in models
        ],
    )


class MessageIn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1)


class PlaygroundIn(BaseModel):
    model: str | None = None
    system: str | None = Field(default=None, max_length=4000)
    messages: list[MessageIn] = Field(min_length=1, max_length=20)


def sse(event: str, data: object) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


@router.post("/workspaces/{workspace_id}/playground")
async def playground(
    body: PlaygroundIn, access: MemberAccess, user: CurrentUser
) -> StreamingResponse:
    """Stream a model reply as Server-Sent Events: `delta`* then `done` (or `error`)."""
    workspace, _ = access
    settings = get_settings()
    rate_limiter.hit(f"llm:{user.id}", PLAYGROUND_RATE_PER_MINUTE)
    if body.messages[-1].role != "user":
        raise AppError("The last message must be from the user", code="invalid_messages")
    if sum(len(m.content) for m in body.messages) > settings.playground_max_chars:
        raise AppError("The conversation is too long", code="too_long")
    try:
        model = registry.resolve(body.model)
    except LLMError as exc:
        raise AppError(str(exc), code=exc.code) from exc

    messages = [ChatMessage(role=m.role, content=m.content) for m in body.messages]
    sessionmaker = get_sessionmaker()

    async def events() -> AsyncIterator[str]:
        try:
            async for event in chat.run_turn(
                sessionmaker,
                workspace_id=workspace.id,
                user_id=user.id,
                model=model,
                messages=messages,
                system=body.system,
                max_tokens=1024,
            ):
                if isinstance(event, TextDelta):
                    yield sse("delta", {"text": event.text})
                elif isinstance(event, chat.TurnDone):
                    u = event.result.usage
                    yield sse(
                        "done",
                        {
                            "model": event.model.id,
                            "stop_reason": event.result.stop_reason,
                            "input_tokens": u.input_tokens + u.cached_tokens,
                            "output_tokens": u.output_tokens,
                            "cost_usd": str(event.cost_usd),
                            "latency_ms": event.latency_ms,
                        },
                    )
        except LLMError as exc:
            log.warning("llm_error", code=exc.code, model=model.id)
            yield sse("error", {"code": exc.code, "message": str(exc), "retryable": exc.retryable})

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


class ModelUsageOut(BaseModel):
    model: str
    label: str
    calls: int
    input_tokens: int
    output_tokens: int
    cost_usd: Decimal


class UsageOut(BaseModel):
    total_cost_usd: Decimal
    total_calls: int
    by_model: list[ModelUsageOut]


@router.get("/workspaces/{workspace_id}/usage", response_model=UsageOut)
async def usage(access: ViewerAccess, db: DbSession) -> UsageOut:
    workspace, _ = access
    rows = await chat.month_usage(db, workspace.id)
    return UsageOut(
        total_cost_usd=sum((r.cost_usd for r in rows), Decimal(0)),
        total_calls=sum(r.calls for r in rows),
        by_model=[
            ModelUsageOut(
                model=r.model_id,
                label=r.label,
                calls=r.calls,
                input_tokens=r.input_tokens,
                output_tokens=r.output_tokens,
                cost_usd=r.cost_usd,
            )
            for r in rows
        ],
    )
