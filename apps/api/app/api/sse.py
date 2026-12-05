"""Stream a model turn to the browser as Server-Sent Events: `delta`* then `done` or `error`."""

import json
import uuid
from collections.abc import AsyncIterator

from fastapi.responses import StreamingResponse

from app.core.logging import get_logger
from app.db.session import get_sessionmaker
from app.llm.base import ChatMessage, LLMError, TextDelta
from app.llm.registry import ModelInfo
from app.services import chat

log = get_logger(__name__)


def sse(event: str, data: object) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


def stream_turn(
    *,
    workspace_id: uuid.UUID,
    user_id: uuid.UUID,
    model: ModelInfo,
    messages: list[ChatMessage],
    system: str | None,
    agent_id: uuid.UUID | None = None,
    max_tokens: int = 1024,
) -> StreamingResponse:
    sessionmaker = get_sessionmaker()

    async def events() -> AsyncIterator[str]:
        try:
            async for event in chat.run_turn(
                sessionmaker,
                workspace_id=workspace_id,
                user_id=user_id,
                model=model,
                messages=messages,
                system=system,
                max_tokens=max_tokens,
                agent_id=agent_id,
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
