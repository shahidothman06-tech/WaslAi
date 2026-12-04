from typing import Literal

from fastapi import APIRouter, Response, status
from pydantic import BaseModel
from sqlalchemy import text

from app.core.logging import get_logger
from app.db.session import DbSession

router = APIRouter(tags=["health"])
log = get_logger(__name__)


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    database: Literal["ok", "error"]
    pgvector: bool


@router.get("/health", response_model=HealthResponse)
async def health(response: Response, db: DbSession) -> HealthResponse:
    """Liveness + database readiness. Returns 503 when the database is unreachable."""
    try:
        await db.execute(text("SELECT 1"))
        has_vector = (
            await db.execute(
                text("SELECT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'vector')")
            )
        ).scalar_one()
        return HealthResponse(status="ok", database="ok", pgvector=bool(has_vector))
    except Exception as exc:  # health must never raise
        log.warning("health_db_error", error_type=type(exc).__name__)
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE
        return HealthResponse(status="degraded", database="error", pgvector=False)
