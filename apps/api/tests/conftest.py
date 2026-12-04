import os
from collections.abc import AsyncIterator

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text

os.environ.setdefault("ENVIRONMENT", "test")
os.environ.setdefault("LOG_JSON", "false")
os.environ.setdefault("TEST_MODEL_DELAY_MS", "0")

from app.core.rate_limit import rate_limiter  # noqa: E402
from app.db.session import dispose_engine, get_sessionmaker  # noqa: E402
from app.main import create_app  # noqa: E402
from app.services.email import ConsoleEmailSender, set_email_sender  # noqa: E402

APP_TABLES = (
    "usage_events, activity_log, workspace_members, workspaces, auth_tokens, sessions, users"
)


@pytest.fixture
async def outbox() -> ConsoleEmailSender:
    sender = ConsoleEmailSender()
    set_email_sender(sender)
    return sender


@pytest.fixture(autouse=True)
async def clean_state(outbox: ConsoleEmailSender) -> AsyncIterator[None]:
    rate_limiter.reset()
    async with get_sessionmaker()() as db:
        await db.execute(text(f"TRUNCATE {APP_TABLES} RESTART IDENTITY CASCADE"))
        await db.commit()
    yield
    await dispose_engine()


@pytest.fixture
async def client() -> AsyncIterator[AsyncClient]:
    app = create_app()
    async with app.router.lifespan_context(app):
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://test") as c:
            yield c


@pytest.fixture
async def other_client() -> AsyncIterator[AsyncClient]:
    """A second browser, with its own cookie jar."""
    app = create_app()
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as c:
        yield c
