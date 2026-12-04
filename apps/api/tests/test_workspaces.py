import uuid

import pytest
from httpx import AsyncClient

from app.api.deps import require_role
from app.core.errors import ForbiddenError
from app.db.session import get_sessionmaker
from app.models import User, WorkspaceMember, WorkspaceRole
from tests.helpers import register


async def test_member_can_read_own_workspace(client: AsyncClient) -> None:
    ws_id = (await register(client)).json()["workspaces"][0]["id"]
    res = await client.get(f"/api/workspaces/{ws_id}")
    assert res.status_code == 200
    assert res.json()["role"] == "owner"


async def test_cannot_see_another_users_workspace(
    client: AsyncClient, other_client: AsyncClient
) -> None:
    a_ws = (await register(client, email="a@example.sa")).json()["workspaces"][0]["id"]
    await register(other_client, email="b@example.sa")

    res = await other_client.get(f"/api/workspaces/{a_ws}")
    assert res.status_code == 404  # not 403: existence is not revealed
    assert (await other_client.get(f"/api/workspaces/{uuid.uuid4()}")).status_code == 404


async def test_requires_login(client: AsyncClient) -> None:
    assert (await client.get(f"/api/workspaces/{uuid.uuid4()}")).status_code == 401


async def test_role_ranking_enforced(client: AsyncClient, other_client: AsyncClient) -> None:
    a_ws = uuid.UUID((await register(client, email="a@example.sa")).json()["workspaces"][0]["id"])
    b_id = uuid.UUID((await register(other_client, email="b@example.sa")).json()["user"]["id"])

    async with get_sessionmaker()() as db:
        db.add(WorkspaceMember(workspace_id=a_ws, user_id=b_id, role=WorkspaceRole.viewer))
        await db.commit()
        b = await db.get(User, b_id)
        assert b is not None

        # Viewer may read...
        res = await other_client.get(f"/api/workspaces/{a_ws}")
        assert res.status_code == 200 and res.json()["role"] == "viewer"

        # ...but not pass an admin-level check.
        with pytest.raises(ForbiddenError):
            await require_role(WorkspaceRole.admin)(a_ws, b, db)
        workspace, member = await require_role(WorkspaceRole.viewer)(a_ws, b, db)
        assert member.role is WorkspaceRole.viewer and workspace.id == a_ws
