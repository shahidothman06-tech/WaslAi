from datetime import UTC, datetime, timedelta

from httpx import AsyncClient
from sqlalchemy import update

from app.core.config import get_settings
from app.db.session import get_sessionmaker
from app.models import Session
from app.services.email import ConsoleEmailSender
from tests.helpers import PASSWORD, last_token, register


async def test_register_signs_in_and_creates_personal_workspace(
    client: AsyncClient, outbox: ConsoleEmailSender
) -> None:
    res = await register(client, email="Sara@Example.SA", locale="ar")
    cookie = res.headers["set-cookie"]
    assert "wasl_session=" in cookie and "HttpOnly" in cookie and "SameSite=lax" in cookie

    body = res.json()
    assert body["user"]["email"] == "sara@example.sa"
    assert body["user"]["email_verified"] is False
    assert len(body["workspaces"]) == 1
    assert body["workspaces"][0]["role"] == "owner"
    assert body["workspaces"][0]["plan_id"] == "free"

    me = await client.get("/api/auth/me")
    assert me.status_code == 200
    assert me.json()["user"]["full_name"] == "Sara"

    # Verification email in the user's language, pointing at the web app.
    assert outbox.outbox[0].subject == "تأكيد بريدك الإلكتروني في وصل"
    assert "http://localhost:3000/ar/verify-email?token=" in outbox.outbox[0].text


async def test_password_hash_is_argon2(client: AsyncClient) -> None:
    from sqlalchemy import select

    from app.models import User

    await register(client)
    async with get_sessionmaker()() as db:
        user = await db.scalar(select(User))
        assert user is not None and user.password_hash is not None
        assert user.password_hash.startswith("$argon2id$")
        assert PASSWORD not in user.password_hash


async def test_duplicate_email_is_rejected_case_insensitively(client: AsyncClient) -> None:
    await register(client, email="dup@example.sa")
    res = await client.post(
        "/api/auth/register",
        json={"email": "DUP@example.sa", "password": PASSWORD, "full_name": "X"},
    )
    assert res.status_code == 409
    assert res.json()["error"]["code"] == "email_taken"


async def test_validation_errors(client: AsyncClient) -> None:
    res = await client.post(
        "/api/auth/register",
        json={"email": "not-an-email", "password": "short", "full_name": ""},
    )
    assert res.status_code == 422
    assert res.json()["error"]["code"] == "validation_error"
    fields = {d["loc"][-1] for d in res.json()["error"]["details"]}
    assert fields == {"email", "password", "full_name"}


async def test_login_logout_flow(client: AsyncClient, other_client: AsyncClient) -> None:
    await register(client, email="a@example.sa")

    bad = await other_client.post(
        "/api/auth/login", json={"email": "a@example.sa", "password": "wrong password"}
    )
    assert bad.status_code == 401
    assert bad.json()["error"]["code"] == "invalid_credentials"

    unknown = await other_client.post(
        "/api/auth/login", json={"email": "nobody@example.sa", "password": PASSWORD}
    )
    assert unknown.status_code == 401
    assert unknown.json()["error"]["code"] == "invalid_credentials"

    ok = await other_client.post(
        "/api/auth/login", json={"email": "A@example.sa", "password": PASSWORD}
    )
    assert ok.status_code == 200
    assert (await other_client.get("/api/auth/me")).status_code == 200

    assert (await other_client.post("/api/auth/logout")).status_code == 200
    assert (await other_client.get("/api/auth/me")).status_code == 401
    # The first browser's session is unaffected.
    assert (await client.get("/api/auth/me")).status_code == 200


async def test_logout_everywhere(client: AsyncClient, other_client: AsyncClient) -> None:
    await register(client, email="a@example.sa")
    await other_client.post("/api/auth/login", json={"email": "a@example.sa", "password": PASSWORD})
    assert (await client.post("/api/auth/logout-all")).status_code == 200
    assert (await other_client.get("/api/auth/me")).status_code == 401


async def test_me_requires_session(client: AsyncClient) -> None:
    res = await client.get("/api/auth/me")
    assert res.status_code == 401
    assert res.json()["error"]["code"] == "unauthorized"
    client.cookies.set("wasl_session", "forged-token-value")
    assert (await client.get("/api/auth/me")).status_code == 401


async def test_expired_session_is_rejected(client: AsyncClient) -> None:
    await register(client)
    async with get_sessionmaker()() as db:
        await db.execute(
            update(Session).values(expires_at=datetime.now(UTC) - timedelta(seconds=1))
        )
        await db.commit()
    assert (await client.get("/api/auth/me")).status_code == 401


async def test_account_locks_after_repeated_failures(
    client: AsyncClient, other_client: AsyncClient
) -> None:
    await register(client, email="lock@example.sa")
    attempts = get_settings().max_failed_logins
    for _ in range(attempts):
        res = await other_client.post(
            "/api/auth/login", json={"email": "lock@example.sa", "password": "wrong password"}
        )
        assert res.status_code == 401
    locked = await other_client.post(
        "/api/auth/login", json={"email": "lock@example.sa", "password": PASSWORD}
    )
    assert locked.status_code == 423
    assert locked.json()["error"]["code"] == "account_locked"


async def test_email_verification(client: AsyncClient, outbox: ConsoleEmailSender) -> None:
    await register(client)
    token = last_token(outbox, "verify-email")
    assert (await client.post("/api/auth/verify-email", json={"token": token})).status_code == 200
    assert (await client.get("/api/auth/me")).json()["user"]["email_verified"] is True

    reused = await client.post("/api/auth/verify-email", json={"token": token})
    assert reused.status_code == 400
    assert reused.json()["error"]["code"] == "invalid_token"


async def test_resend_verification_invalidates_old_link(
    client: AsyncClient, outbox: ConsoleEmailSender
) -> None:
    await register(client)
    old = last_token(outbox, "verify-email")
    assert (await client.post("/api/auth/resend-verification")).status_code == 200
    new = last_token(outbox, "verify-email")
    assert new != old
    assert (await client.post("/api/auth/verify-email", json={"token": old})).status_code == 400
    assert (await client.post("/api/auth/verify-email", json={"token": new})).status_code == 200


async def test_password_reset(
    client: AsyncClient, other_client: AsyncClient, outbox: ConsoleEmailSender
) -> None:
    await register(client, email="reset@example.sa", locale="en")

    # Unknown emails get the same response and no email.
    sent_before = len(outbox.outbox)
    res = await other_client.post("/api/auth/forgot-password", json={"email": "no@example.sa"})
    assert res.status_code == 200
    assert len(outbox.outbox) == sent_before

    res = await other_client.post("/api/auth/forgot-password", json={"email": "reset@example.sa"})
    assert res.status_code == 200
    assert outbox.outbox[-1].subject == "Reset your Wasl AI password"
    token = last_token(outbox, "reset-password")

    new_password = "a brand new passphrase"
    res = await other_client.post(
        "/api/auth/reset-password", json={"token": token, "password": new_password}
    )
    assert res.status_code == 200

    # Existing sessions are revoked; old password no longer works; new one does.
    assert (await client.get("/api/auth/me")).status_code == 401
    old = await other_client.post(
        "/api/auth/login", json={"email": "reset@example.sa", "password": PASSWORD}
    )
    assert old.status_code == 401
    new = await other_client.post(
        "/api/auth/login", json={"email": "reset@example.sa", "password": new_password}
    )
    assert new.status_code == 200
    assert new.json()["user"]["email_verified"] is True

    again = await other_client.post(
        "/api/auth/reset-password", json={"token": token, "password": "yet another one"}
    )
    assert again.status_code == 400


async def test_cross_site_post_is_blocked(client: AsyncClient) -> None:
    res = await client.post(
        "/api/auth/login",
        json={"email": "a@example.sa", "password": PASSWORD},
        headers={"Origin": "https://evil.example"},
    )
    assert res.status_code == 403
    assert res.json()["error"]["code"] == "bad_origin"

    same_site = await client.post(
        "/api/auth/login",
        json={"email": "a@example.sa", "password": PASSWORD},
        headers={"Origin": "http://localhost:3000"},
    )
    assert same_site.status_code == 401  # reached the endpoint


async def test_auth_endpoints_are_rate_limited(client: AsyncClient) -> None:
    limit = get_settings().rate_limit_per_minute
    codes = []
    for _ in range(limit + 1):
        res = await client.post("/api/auth/forgot-password", json={"email": "someone@example.sa"})
        codes.append(res.status_code)
    assert codes[:limit] == [200] * limit
    assert codes[-1] == 429
