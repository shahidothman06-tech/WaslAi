"""Agent Builder API: create, edit, publish and test-chat with a workspace's agents."""

import uuid
from datetime import datetime
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Query, Response
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import func, select

from app.api.deps import CurrentUser, require_role
from app.api.routes.models import ChatIn, check_chat, to_messages
from app.api.sse import stream_turn
from app.core.errors import AppError, NotFoundError
from app.core.rate_limit import rate_limiter
from app.db.session import DbSession, get_sessionmaker
from app.llm import registry
from app.llm.base import LLMError
from app.models import Agent, AgentStatus, Workspace, WorkspaceMember, WorkspaceRole
from app.services import activity
from app.services import agents as agent_service

router = APIRouter(prefix="/workspaces/{workspace_id}/agents", tags=["agents"])

Membership = tuple[Workspace, WorkspaceMember]
ViewerAccess = Annotated[Membership, Depends(require_role(WorkspaceRole.viewer))]
MemberAccess = Annotated[Membership, Depends(require_role(WorkspaceRole.member))]
AdminAccess = Annotated[Membership, Depends(require_role(WorkspaceRole.admin))]

MAX_AGENTS_PER_WORKSPACE = 100

Name = Annotated[str, Field(min_length=1, max_length=80)]
ShortText = Annotated[str, Field(max_length=500)]
Objective = Annotated[str, Field(min_length=1, max_length=200)]
Instructions = Annotated[str, Field(min_length=10, max_length=8000)]
Avatar = Annotated[str, Field(max_length=16)]


def _check_tools(tools: list[str] | None) -> list[str] | None:
    if tools is None:
        return None
    unknown = set(tools) - agent_service.TOOL_KEYS
    if unknown:
        raise ValueError(f"Unknown tools: {', '.join(sorted(unknown))}")
    return list(dict.fromkeys(tools))  # dedupe, keep order


class AgentIn(BaseModel):
    name: Name
    description: ShortText | None = None
    avatar: Avatar | None = None
    personality: ShortText | None = None
    objectives: list[Objective] = Field(default_factory=list, max_length=8)
    instructions: Instructions
    model: str | None = None  # default model when omitted
    tools: list[str] = Field(default_factory=list)

    @field_validator("tools")
    @classmethod
    def known_tools(cls, v: list[str]) -> list[str]:
        return _check_tools(v) or []


class AgentPatch(BaseModel):
    name: Name | None = None
    description: ShortText | None = None
    avatar: Avatar | None = None
    personality: ShortText | None = None
    objectives: list[Objective] | None = Field(default=None, max_length=8)
    instructions: Instructions | None = None
    model: str | None = None
    tools: list[str] | None = None
    status: AgentStatus | None = None

    @field_validator("tools")
    @classmethod
    def known_tools(cls, v: list[str] | None) -> list[str] | None:
        return _check_tools(v)


class AgentOut(BaseModel):
    id: uuid.UUID
    name: str
    description: str | None
    avatar: str | None
    personality: str | None
    objectives: list[str]
    instructions: str
    model: str
    model_available: bool
    tools: list[str]
    status: AgentStatus
    version: int
    created_at: datetime
    updated_at: datetime


def to_out(agent: Agent) -> AgentOut:
    available = {m.id for m in registry.available_models()}
    return AgentOut(
        id=agent.id,
        name=agent.name,
        description=agent.description,
        avatar=agent.avatar,
        personality=agent.personality,
        objectives=agent.objectives,
        instructions=agent.instructions,
        model=agent.model,
        model_available=agent.model in available,
        tools=agent.tools,
        status=agent.status,
        version=agent.version,
        created_at=agent.created_at,
        updated_at=agent.updated_at,
    )


def _resolve_model(model_id: str | None) -> str:
    try:
        return registry.resolve(model_id).id
    except LLMError as exc:
        raise AppError(str(exc), code=exc.code) from exc


async def _get_agent(db: DbSession, workspace_id: uuid.UUID, agent_id: uuid.UUID) -> Agent:
    agent = await db.scalar(
        select(Agent).where(Agent.id == agent_id, Agent.workspace_id == workspace_id)
    )
    if not agent:
        raise NotFoundError("Agent not found")
    return agent


class ToolOut(BaseModel):
    key: str
    risk: str


@router.get("/tools", response_model=list[ToolOut])
async def list_tools(_: ViewerAccess) -> list[ToolOut]:
    return [ToolOut(key=t.key, risk=t.risk) for t in agent_service.TOOLS]


@router.get("", response_model=list[AgentOut])
async def list_agents(
    access: ViewerAccess, db: DbSession, include_archived: Annotated[bool, Query()] = False
) -> list[AgentOut]:
    workspace, _ = access
    query = select(Agent).where(Agent.workspace_id == workspace.id)
    if not include_archived:
        query = query.where(Agent.status != AgentStatus.archived)
    agents = (await db.scalars(query.order_by(Agent.updated_at.desc()))).all()
    return [to_out(a) for a in agents]


@router.post("", response_model=AgentOut, status_code=201)
async def create_agent(
    body: AgentIn, access: MemberAccess, user: CurrentUser, db: DbSession
) -> AgentOut:
    workspace, _ = access
    count = await db.scalar(select(func.count()).where(Agent.workspace_id == workspace.id))
    if (count or 0) >= MAX_AGENTS_PER_WORKSPACE:
        raise AppError("This workspace has reached its agent limit", code="agent_limit")
    agent = Agent(
        workspace_id=workspace.id,
        created_by=user.id,
        name=body.name.strip(),
        description=body.description,
        avatar=body.avatar,
        personality=body.personality,
        objectives=body.objectives,
        instructions=body.instructions,
        model=_resolve_model(body.model),
        tools=body.tools,
    )
    db.add(agent)
    await db.flush()
    await activity.record(
        db,
        actor_user_id=user.id,
        workspace_id=workspace.id,
        action="agent_created",
        entity_type="agent",
        entity_id=agent.id,
        metadata={"name": agent.name},
    )
    await db.commit()
    await db.refresh(agent)
    return to_out(agent)


class DraftIn(BaseModel):
    description: str = Field(min_length=15, max_length=2000)


class DraftOut(BaseModel):
    name: str
    description: str
    avatar: str
    personality: str
    objectives: list[str]
    instructions: str
    tools: list[str]
    model: str
    written_by: str  # a model id, or "template"


@router.post("/draft", response_model=DraftOut)
async def draft_agent(body: DraftIn, access: MemberAccess, user: CurrentUser) -> DraftOut:
    """Turn one paragraph into a suggested agent setup. Nothing is saved."""
    workspace, _ = access
    rate_limiter.hit(f"llm:{user.id}", 20)
    try:
        draft, written_by = await agent_service.draft_agent(
            get_sessionmaker(),
            description=body.description,
            workspace_id=workspace.id,
            user_id=user.id,
        )
    except LLMError as exc:
        raise AppError(str(exc), code=exc.code) from exc
    return DraftOut(
        name=draft.name,
        description=draft.description,
        avatar=draft.avatar,
        personality=draft.personality,
        objectives=draft.objectives,
        instructions=draft.instructions,
        tools=draft.tools,
        model=_resolve_model(None),
        written_by=written_by,
    )


@router.get("/{agent_id}", response_model=AgentOut)
async def get_agent(agent_id: uuid.UUID, access: ViewerAccess, db: DbSession) -> AgentOut:
    workspace, _ = access
    return to_out(await _get_agent(db, workspace.id, agent_id))


# Changing these changes how the agent behaves, so they bump its version.
BEHAVIOUR_FIELDS = {"personality", "objectives", "instructions", "model", "tools"}


@router.patch("/{agent_id}", response_model=AgentOut)
async def update_agent(
    agent_id: uuid.UUID, body: AgentPatch, access: MemberAccess, user: CurrentUser, db: DbSession
) -> AgentOut:
    workspace, _ = access
    agent = await _get_agent(db, workspace.id, agent_id)
    changes: dict[str, Any] = body.model_dump(exclude_unset=True)
    if "name" in changes and changes["name"] is None:
        raise AppError("Name is required", code="validation_error")
    if "instructions" in changes and changes["instructions"] is None:
        raise AppError("Instructions are required", code="validation_error")
    if "model" in changes:
        changes["model"] = _resolve_model(changes["model"])
    for key in ("objectives", "tools"):
        if key in changes and changes[key] is None:
            changes[key] = []

    old_status = agent.status
    changed_behaviour = False
    for key, value in changes.items():
        if getattr(agent, key) != value:
            setattr(agent, key, value)
            changed_behaviour |= key in BEHAVIOUR_FIELDS
    if changed_behaviour:
        agent.version += 1

    if agent.status != old_status:
        await activity.record(
            db,
            actor_user_id=user.id,
            workspace_id=workspace.id,
            action=f"agent_{agent.status.value}",
            entity_type="agent",
            entity_id=agent.id,
            metadata={"name": agent.name},
        )
    await db.commit()
    await db.refresh(agent)
    return to_out(agent)


@router.delete("/{agent_id}", status_code=204)
async def delete_agent(
    agent_id: uuid.UUID, access: AdminAccess, user: CurrentUser, db: DbSession
) -> Response:
    workspace, _ = access
    agent = await _get_agent(db, workspace.id, agent_id)
    await activity.record(
        db,
        actor_user_id=user.id,
        workspace_id=workspace.id,
        action="agent_deleted",
        entity_type="agent",
        entity_id=agent.id,
        metadata={"name": agent.name},
    )
    await db.delete(agent)
    await db.commit()
    return Response(status_code=204)


class AgentChatIn(ChatIn):
    model: None = None  # the agent's own model is used
    system: None = None  # the agent's own instructions are used


@router.post("/{agent_id}/chat")
async def test_chat(
    agent_id: uuid.UUID, body: AgentChatIn, access: MemberAccess, user: CurrentUser, db: DbSession
) -> StreamingResponse:
    """Chat with an agent as it is configured now (drafts included). Streams SSE."""
    workspace, _ = access
    agent = await _get_agent(db, workspace.id, agent_id)
    check_chat(body, user.id)
    try:
        model = registry.resolve(agent.model)
    except LLMError as exc:
        raise AppError(str(exc), code=exc.code) from exc
    return stream_turn(
        workspace_id=workspace.id,
        user_id=user.id,
        model=model,
        messages=to_messages(body),
        system=agent_service.system_prompt(agent),
        agent_id=agent.id,
    )
