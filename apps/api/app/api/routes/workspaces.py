import uuid
from datetime import datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel
from sqlalchemy import func, select

from app.api.deps import require_role
from app.db.session import DbSession
from app.models import (
    ActivityLog,
    Agent,
    AgentStatus,
    User,
    Workspace,
    WorkspaceMember,
    WorkspaceRole,
)

router = APIRouter(prefix="/workspaces", tags=["workspaces"])

Membership = tuple[Workspace, WorkspaceMember]
ViewerAccess = Annotated[Membership, Depends(require_role(WorkspaceRole.viewer))]


class WorkspaceOut(BaseModel):
    id: uuid.UUID
    name: str
    slug: str
    plan_id: str
    role: str


class OverviewStats(BaseModel):
    total_agents: int
    active_workflows: int
    tasks_completed: int


class ActivityOut(BaseModel):
    id: int
    action: str
    actor_name: str | None
    entity_type: str | None
    metadata: dict[str, Any]
    created_at: datetime


class AgentPerformance(BaseModel):
    agent_id: uuid.UUID
    name: str
    tasks_completed: int
    success_rate: float


class OverviewOut(BaseModel):
    stats: OverviewStats
    recent_activity: list[ActivityOut]
    agent_performance: list[AgentPerformance]


@router.get("/{workspace_id}")
async def get_workspace(m: ViewerAccess) -> WorkspaceOut:
    workspace, member = m
    return WorkspaceOut(
        id=workspace.id,
        name=workspace.name,
        slug=workspace.slug,
        plan_id=workspace.plan_id,
        role=member.role.value,
    )


async def _recent_activity(db: DbSession, workspace_id: uuid.UUID, limit: int) -> list[ActivityOut]:
    rows = (
        await db.execute(
            select(ActivityLog, User.full_name)
            .outerjoin(User, User.id == ActivityLog.actor_user_id)
            .where(ActivityLog.workspace_id == workspace_id)
            .order_by(ActivityLog.created_at.desc(), ActivityLog.id.desc())
            .limit(limit)
        )
    ).all()
    return [
        ActivityOut(
            id=a.id,
            action=a.action,
            actor_name=name,
            entity_type=a.entity_type,
            metadata=a.metadata_,
            created_at=a.created_at,
        )
        for a, name in rows
    ]


@router.get("/{workspace_id}/overview")
async def overview(m: ViewerAccess, db: DbSession) -> OverviewOut:
    """Dashboard numbers. Workflows and tasks are counted once those features exist."""
    workspace, _ = m
    total_agents = await db.scalar(
        select(func.count())
        .select_from(Agent)
        .where(Agent.workspace_id == workspace.id, Agent.status != AgentStatus.archived)
    )
    return OverviewOut(
        stats=OverviewStats(total_agents=total_agents or 0, active_workflows=0, tasks_completed=0),
        recent_activity=await _recent_activity(db, workspace.id, 8),
        agent_performance=[],
    )


@router.get("/{workspace_id}/activity")
async def activity(
    m: ViewerAccess, db: DbSession, limit: Annotated[int, Query(ge=1, le=100)] = 50
) -> list[ActivityOut]:
    workspace, _ = m
    return await _recent_activity(db, workspace.id, limit)
