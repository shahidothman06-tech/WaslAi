import enum
import uuid
from typing import Any

from sqlalchemy import Enum, ForeignKey, Index, Integer, String, Text, text
from sqlalchemy.dialects.postgresql import ARRAY, JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base
from app.models.mixins import Timestamps, UUIDPk


class AgentStatus(enum.StrEnum):
    draft = "draft"
    published = "published"
    archived = "archived"


class Agent(UUIDPk, Timestamps, Base):
    __tablename__ = "agents"
    __table_args__ = (Index("ix_agents_workspace_status", "workspace_id", "status"),)

    workspace_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("workspaces.id", ondelete="CASCADE"), nullable=False
    )
    created_by: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    description: Mapped[str | None] = mapped_column(String(500))
    avatar: Mapped[str | None] = mapped_column(String(16))  # an emoji for now
    personality: Mapped[str | None] = mapped_column(String(500))  # tone and style
    objectives: Mapped[list[str]] = mapped_column(
        ARRAY(Text), nullable=False, server_default=text("'{}'")
    )
    instructions: Mapped[str] = mapped_column(Text, nullable=False)  # the core system prompt
    model: Mapped[str] = mapped_column(String(80), nullable=False)  # "provider:model"
    tools: Mapped[list[str]] = mapped_column(
        ARRAY(String(40)), nullable=False, server_default=text("'{}'")
    )
    settings: Mapped[dict[str, Any]] = mapped_column(JSONB, nullable=False, server_default="{}")
    status: Mapped[AgentStatus] = mapped_column(
        Enum(AgentStatus, name="agent_status"), nullable=False, server_default="draft"
    )
    version: Mapped[int] = mapped_column(Integer, nullable=False, server_default="1")
