from httpx import AsyncClient

from app.core.config import get_settings


async def test_health_ok_with_migrated_database(client: AsyncClient) -> None:
    res = await client.get("/api/health")
    assert res.status_code == 200
    assert res.json() == {"status": "ok", "database": "ok", "pgvector": True}
    assert res.headers["X-Request-ID"]


async def test_request_id_is_echoed(client: AsyncClient) -> None:
    res = await client.get("/api/health", headers={"X-Request-ID": "abc123"})
    assert res.headers["X-Request-ID"] == "abc123"


async def test_unknown_route_uses_error_envelope(client: AsyncClient) -> None:
    res = await client.get("/api/does-not-exist")
    assert res.status_code == 404
    assert res.json()["error"]["code"] == "not_found"


async def test_health_reports_degraded_when_db_unreachable(
    client: AsyncClient, monkeypatch: object
) -> None:
    from app.db import session as db_session

    await db_session.dispose_engine()
    settings = get_settings()
    original = settings.database_url
    settings.database_url = "postgresql+asyncpg://nobody:nothing@127.0.0.1:1/none"
    try:
        res = await client.get("/api/health")
        assert res.status_code == 503
        assert res.json()["database"] == "error"
    finally:
        await db_session.dispose_engine()
        settings.database_url = original
