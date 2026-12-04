"""Shared FastAPI dependencies: current user, client info, workspace role checks."""

import uuid
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy import select

from app.core.config import get_settings
from app.core.errors import ForbiddenError, NotFoundError, UnauthorizedError
from app.core.rate_limit import rate_limiter
from app.db.session import DbSession
from app.models import User, Workspace, WorkspaceMember, WorkspaceRole
from app.services import auth as auth_service


def client_info(request: Request) -> auth_service.ClientInfo:
    ip = request.client.host if request.client else None
    return auth_service.ClientInfo(ip=ip, user_agent=request.headers.get("user-agent"))


Client = Annotated[auth_service.ClientInfo, Depends(client_info)]


def auth_rate_limit(request: Request) -> None:
    """Per-IP limit for unauthenticated auth endpoints."""
    ip = request.client.host if request.client else "unknown"
    rate_limiter.hit(f"auth:{ip}", get_settings().rate_limit_per_minute)


RateLimited = Depends(auth_rate_limit)


def session_token(request: Request) -> str | None:
    return request.cookies.get(get_settings().session_cookie_name)


async def current_user(request: Request, db: DbSession) -> User:
    token = session_token(request)
    user = await auth_service.user_for_session(db, token) if token else None
    if not user:
        raise UnauthorizedError("Please log in")
    return user


CurrentUser = Annotated[User, Depends(current_user)]


async def get_membership(
    db: DbSession, user: User, workspace_id: uuid.UUID
) -> tuple[Workspace, WorkspaceMember]:
    row = (
        await db.execute(
            select(Workspace, WorkspaceMember)
            .join(WorkspaceMember, WorkspaceMember.workspace_id == Workspace.id)
            .where(Workspace.id == workspace_id, WorkspaceMember.user_id == user.id)
        )
    ).first()
    if not row:
        # 404, not 403: don't reveal that someone else's workspace exists.
        raise NotFoundError("Workspace not found")
    return row[0], row[1]


def require_role(min_role: WorkspaceRole):  # type: ignore[no-untyped-def]
    """Dependency factory: the current user must have at least `min_role` in the path workspace."""

    async def dependency(
        workspace_id: uuid.UUID, user: CurrentUser, db: DbSession
    ) -> tuple[Workspace, WorkspaceMember]:
        workspace, member = await get_membership(db, user, workspace_id)
        if member.role.rank < min_role.rank:
            raise ForbiddenError("You don't have permission to do this")
        return workspace, member

    return dependency
