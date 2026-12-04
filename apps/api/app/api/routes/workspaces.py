import uuid
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.api.deps import require_role
from app.models import Workspace, WorkspaceMember, WorkspaceRole

router = APIRouter(prefix="/workspaces", tags=["workspaces"])


class WorkspaceOut(BaseModel):
    id: uuid.UUID
    name: str
    slug: str
    plan_id: str
    role: str


Membership = tuple[Workspace, WorkspaceMember]


@router.get("/{workspace_id}")
async def get_workspace(
    m: Annotated[Membership, Depends(require_role(WorkspaceRole.viewer))],
) -> WorkspaceOut:
    workspace, member = m
    return WorkspaceOut(
        id=workspace.id,
        name=workspace.name,
        slug=workspace.slug,
        plan_id=workspace.plan_id,
        role=member.role.value,
    )
