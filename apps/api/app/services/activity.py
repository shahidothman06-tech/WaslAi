"""Activity log: a user-visible history of what happened in a workspace."""

import uuid
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import ActivityLog, Workspace, WorkspaceMember, WorkspaceRole


async def personal_workspace_id(db: AsyncSession, user_id: uuid.UUID) -> uuid.UUID | None:
    return await db.scalar(
        select(Workspace.id)
        .join(WorkspaceMember, WorkspaceMember.workspace_id == Workspace.id)
        .where(WorkspaceMember.user_id == user_id, WorkspaceMember.role == WorkspaceRole.owner)
        .order_by(Workspace.created_at)
        .limit(1)
    )


async def record(
    db: AsyncSession,
    *,
    actor_user_id: uuid.UUID,
    action: str,
    workspace_id: uuid.UUID | None = None,
    entity_type: str | None = None,
    entity_id: uuid.UUID | None = None,
    metadata: dict[str, Any] | None = None,
) -> None:
    """Add an entry (caller commits). Account-level events go to the personal workspace."""
    workspace_id = workspace_id or await personal_workspace_id(db, actor_user_id)
    if workspace_id is None:
        return
    db.add(
        ActivityLog(
            workspace_id=workspace_id,
            actor_user_id=actor_user_id,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            metadata_=metadata or {},
        )
    )
