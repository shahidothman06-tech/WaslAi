"""Authentication: sign-up, login, sessions, email verification and password reset."""

import re
import secrets
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.errors import AppError, ConflictError, UnauthorizedError
from app.core.logging import get_logger
from app.core.security import (
    hash_password,
    hash_token,
    new_token,
    password_needs_rehash,
    verify_password,
)
from app.models import ActivityLog, AuthToken, Session, User, Workspace, WorkspaceMember
from app.models.workspace import WorkspaceRole
from app.services import activity
from app.services.email import get_email_sender, render

log = get_logger(__name__)


class InvalidCredentialsError(UnauthorizedError):
    code = "invalid_credentials"


class AccountLockedError(AppError):
    status_code = 423
    code = "account_locked"


class InvalidTokenError(AppError):
    status_code = 400
    code = "invalid_token"


def _now() -> datetime:
    return datetime.now(UTC)


def _slugify(text: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:40] or "workspace"
    return f"{base}-{secrets.token_hex(3)}"


@dataclass
class ClientInfo:
    ip: str | None
    user_agent: str | None


async def register(
    db: AsyncSession, *, email: str, password: str, full_name: str, locale: str
) -> User:
    """Create a user with a personal workspace (as owner) and send a verification email."""
    email = email.strip().lower()
    exists = await db.scalar(select(User.id).where(User.email == email))
    if exists:
        raise ConflictError("An account with this email already exists", code="email_taken")

    user = User(
        email=email,
        password_hash=hash_password(password),
        full_name=full_name.strip(),
        locale=locale,
    )
    db.add(user)
    await db.flush()

    personal_name = f"مساحة {user.full_name}" if locale == "ar" else f"{user.full_name}'s workspace"
    workspace = Workspace(
        name=personal_name, slug=_slugify(email.split("@")[0]), created_by=user.id
    )
    db.add(workspace)
    await db.flush()
    db.add(WorkspaceMember(workspace_id=workspace.id, user_id=user.id, role=WorkspaceRole.owner))
    db.add(
        ActivityLog(
            workspace_id=workspace.id,
            actor_user_id=user.id,
            action="workspace.created",
            entity_type="workspace",
            entity_id=workspace.id,
        )
    )
    await _send_token_email(db, user, "verify_email")
    await db.commit()
    log.info("user_registered", user_id=str(user.id))
    return user


async def login(
    db: AsyncSession, *, email: str, password: str, client: ClientInfo
) -> tuple[User, str]:
    """Verify credentials and create a session. Returns (user, raw session token)."""
    settings = get_settings()
    user = await db.scalar(select(User).where(User.email == email.strip().lower()))

    if user and user.locked_until and user.locked_until > _now():
        verify_password(None, password)  # keep timing similar
        raise AccountLockedError("Too many failed attempts. Try again later.")

    if not user or not verify_password(user.password_hash, password):
        if user:
            user.failed_logins += 1
            if user.failed_logins >= settings.max_failed_logins:
                user.locked_until = _now() + timedelta(minutes=settings.lockout_minutes)
                user.failed_logins = 0
                log.warning("account_locked", user_id=str(user.id))
            await db.commit()
        raise InvalidCredentialsError("Incorrect email or password")

    user.failed_logins = 0
    user.locked_until = None
    if user.password_hash and password_needs_rehash(user.password_hash):
        user.password_hash = hash_password(password)

    raw, digest = new_token()
    db.add(
        Session(
            user_id=user.id,
            token_hash=digest,
            expires_at=_now() + timedelta(days=settings.session_ttl_days),
            ip=client.ip,
            user_agent=(client.user_agent or "")[:512] or None,
        )
    )
    await activity.record(db, actor_user_id=user.id, action="user.logged_in")
    await db.commit()
    log.info("user_logged_in", user_id=str(user.id))
    return user, raw


async def user_for_session(db: AsyncSession, raw_token: str) -> User | None:
    session = await db.scalar(select(Session).where(Session.token_hash == hash_token(raw_token)))
    if not session:
        return None
    now = _now()
    if session.expires_at <= now:
        await db.delete(session)
        await db.commit()
        return None
    # Touch at most every 10 minutes to avoid a write per request.
    if now - session.last_seen_at > timedelta(minutes=10):
        session.last_seen_at = now
        await db.commit()
    return await db.get(User, session.user_id)


async def logout(db: AsyncSession, raw_token: str) -> None:
    await db.execute(delete(Session).where(Session.token_hash == hash_token(raw_token)))
    await db.commit()


async def logout_everywhere(db: AsyncSession, user_id: uuid.UUID) -> None:
    await db.execute(delete(Session).where(Session.user_id == user_id))
    await db.commit()


async def _send_token_email(db: AsyncSession, user: User, purpose: str) -> None:
    settings = get_settings()
    # Only one live token per purpose: invalidate older ones.
    await db.execute(
        update(AuthToken)
        .where(
            AuthToken.user_id == user.id,
            AuthToken.purpose == purpose,
            AuthToken.used_at.is_(None),
        )
        .values(used_at=_now())
    )
    ttl = (
        timedelta(hours=settings.verify_email_ttl_hours)
        if purpose == "verify_email"
        else timedelta(minutes=settings.reset_password_ttl_minutes)
    )
    raw, digest = new_token()
    db.add(AuthToken(user_id=user.id, purpose=purpose, token_hash=digest, expires_at=_now() + ttl))
    path = "verify-email" if purpose == "verify_email" else "reset-password"
    link = f"{settings.app_base_url.rstrip('/')}/{user.locale}/{path}?token={raw}"
    await get_email_sender().send(render(purpose, user.locale, user.email, user.full_name, link))


async def _consume_token(db: AsyncSession, raw: str, purpose: str) -> User:
    token = await db.scalar(
        select(AuthToken).where(
            AuthToken.token_hash == hash_token(raw), AuthToken.purpose == purpose
        )
    )
    if not token or token.used_at is not None or token.expires_at <= _now():
        raise InvalidTokenError("This link is invalid or has expired")
    token.used_at = _now()
    user = await db.get(User, token.user_id)
    if not user:
        raise InvalidTokenError("This link is invalid or has expired")
    return user


async def resend_verification(db: AsyncSession, user: User) -> None:
    if user.email_verified_at is None:
        await _send_token_email(db, user, "verify_email")
        await db.commit()


async def verify_email(db: AsyncSession, raw: str) -> User:
    user = await _consume_token(db, raw, "verify_email")
    if user.email_verified_at is None:
        user.email_verified_at = _now()
        await activity.record(db, actor_user_id=user.id, action="user.email_verified")
    await db.commit()
    return user


async def request_password_reset(db: AsyncSession, email: str) -> None:
    """Always succeeds from the caller's view, so it can't be used to discover accounts."""
    user = await db.scalar(select(User).where(User.email == email.strip().lower()))
    if user:
        await _send_token_email(db, user, "reset_password")
        await db.commit()


async def reset_password(db: AsyncSession, raw: str, new_password: str) -> None:
    user = await _consume_token(db, raw, "reset_password")
    user.password_hash = hash_password(new_password)
    user.failed_logins = 0
    user.locked_until = None
    # Proving control of the inbox also verifies the email.
    user.email_verified_at = user.email_verified_at or _now()
    await db.execute(delete(Session).where(Session.user_id == user.id))
    await activity.record(db, actor_user_id=user.id, action="user.password_reset")
    await db.commit()
    log.info("password_reset", user_id=str(user.id))


class WrongPasswordError(AppError):
    status_code = 400
    code = "wrong_password"


async def change_password(
    db: AsyncSession, user: User, current_password: str, new_password: str, keep_token: str
) -> None:
    """Change password and sign out every other session (the current one stays)."""
    if not verify_password(user.password_hash, current_password):
        raise WrongPasswordError("Current password is incorrect")
    user.password_hash = hash_password(new_password)
    await db.execute(
        delete(Session).where(
            Session.user_id == user.id, Session.token_hash != hash_token(keep_token)
        )
    )
    await activity.record(db, actor_user_id=user.id, action="user.password_changed")
    await db.commit()


async def update_profile(
    db: AsyncSession, user: User, *, full_name: str | None, locale: str | None, theme: str | None
) -> User:
    changed = []
    if full_name is not None and full_name.strip() != user.full_name:
        user.full_name = full_name.strip()
        changed.append("full_name")
    if locale is not None and locale != user.locale:
        user.locale = locale
        changed.append("locale")
    if theme is not None and theme != user.theme:
        user.theme = theme
        changed.append("theme")
    if changed:
        await activity.record(
            db, actor_user_id=user.id, action="user.profile_updated", metadata={"fields": changed}
        )
        await db.commit()
    return user
