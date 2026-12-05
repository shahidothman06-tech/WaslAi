import uuid

from httpx import AsyncClient

from app.db.session import get_sessionmaker
from app.models import Agent, WorkspaceMember, WorkspaceRole
from app.services.agents import system_prompt, template_draft
from tests.helpers import register
from tests.test_models_api import parse_sse

AGENT = {
    "name": "Coffee Marketer",
    "description": "Writes posts for a Riyadh coffee shop.",
    "avatar": "☕",
    "personality": "Warm and witty.",
    "objectives": ["Write Instagram captions", "Plan weekly offers"],
    "instructions": "Write short, friendly posts. Always mention the shop's opening hours.",
    "tools": ["datetime", "create_document"],
}


async def setup(client: AsyncClient) -> str:
    return str((await register(client)).json()["workspaces"][0]["id"])


async def test_create_list_get_agent(client: AsyncClient) -> None:
    ws = await setup(client)
    res = await client.post(f"/api/workspaces/{ws}/agents", json=AGENT)
    assert res.status_code == 201, res.text
    agent = res.json()
    assert agent["status"] == "draft"
    assert agent["model"] == "test:echo"  # the default when no key is set
    assert agent["model_available"] is True
    assert agent["version"] == 1

    listed = (await client.get(f"/api/workspaces/{ws}/agents")).json()
    assert [a["id"] for a in listed] == [agent["id"]]
    got = (await client.get(f"/api/workspaces/{ws}/agents/{agent['id']}")).json()
    assert got["objectives"] == AGENT["objectives"]

    overview = (await client.get(f"/api/workspaces/{ws}/overview")).json()
    assert overview["stats"]["total_agents"] == 1
    actions = [a["action"] for a in overview["recent_activity"]]
    assert "agent_created" in actions


async def test_validation(client: AsyncClient) -> None:
    ws = await setup(client)
    url = f"/api/workspaces/{ws}/agents"
    assert (await client.post(url, json={**AGENT, "tools": ["rm_rf"]})).status_code == 422
    assert (await client.post(url, json={**AGENT, "name": ""})).status_code == 422
    assert (await client.post(url, json={**AGENT, "instructions": "short"})).status_code == 422
    res = await client.post(url, json={**AGENT, "model": "anthropic:claude-opus-5-5"})
    assert res.status_code == 400 and res.json()["error"]["code"] == "model_unavailable"


async def test_update_versions_and_publish(client: AsyncClient) -> None:
    ws = await setup(client)
    agent = (await client.post(f"/api/workspaces/{ws}/agents", json=AGENT)).json()
    url = f"/api/workspaces/{ws}/agents/{agent['id']}"

    # Renaming doesn't change behaviour, so the version stays.
    res = await client.patch(url, json={"name": "Qahwa Bot"})
    assert res.json()["name"] == "Qahwa Bot" and res.json()["version"] == 1
    res = await client.patch(url, json={"instructions": "Write posts in Saudi dialect, short."})
    assert res.json()["version"] == 2
    res = await client.patch(url, json={"tools": None, "objectives": None})
    assert res.json()["tools"] == [] and res.json()["objectives"] == []

    res = await client.patch(url, json={"status": "published"})
    assert res.json()["status"] == "published"
    res = await client.patch(url, json={"status": "archived"})
    assert res.json()["status"] == "archived"
    assert (await client.get(f"/api/workspaces/{ws}/agents")).json() == []
    archived = (await client.get(f"/api/workspaces/{ws}/agents?include_archived=true")).json()
    assert len(archived) == 1

    activity = (await client.get(f"/api/workspaces/{ws}/activity")).json()
    actions = {a["action"] for a in activity}
    assert {"agent_published", "agent_archived"} <= actions

    assert (await client.patch(url, json={"name": None})).status_code == 400


async def test_delete_needs_admin_and_isolation(
    client: AsyncClient, other_client: AsyncClient
) -> None:
    ws = await setup(client)
    agent = (await client.post(f"/api/workspaces/{ws}/agents", json=AGENT)).json()
    url = f"/api/workspaces/{ws}/agents/{agent['id']}"
    b_id = (await register(other_client, email="b@example.sa")).json()["user"]["id"]

    # Strangers can't see it at all.
    assert (await other_client.get(url)).status_code == 404

    async with get_sessionmaker()() as db:
        db.add(
            WorkspaceMember(
                workspace_id=uuid.UUID(ws), user_id=uuid.UUID(b_id), role=WorkspaceRole.member
            )
        )
        await db.commit()
    assert (await other_client.get(url)).status_code == 200
    assert (await other_client.patch(url, json={"name": "X"})).status_code == 200
    assert (await other_client.delete(url)).status_code == 403  # members can't delete

    assert (await client.delete(url)).status_code == 204
    assert (await client.get(url)).status_code == 404
    # An agent id from another workspace is a 404 too.
    b_ws = (await other_client.get("/api/auth/me")).json()["workspaces"]
    own = next(w["id"] for w in b_ws if w["role"] == "owner")
    assert (await client.get(f"/api/workspaces/{own}/agents/{agent['id']}")).status_code == 404


async def test_viewer_is_read_only(client: AsyncClient, other_client: AsyncClient) -> None:
    ws = await setup(client)
    agent = (await client.post(f"/api/workspaces/{ws}/agents", json=AGENT)).json()
    b_id = (await register(other_client, email="b@example.sa")).json()["user"]["id"]
    async with get_sessionmaker()() as db:
        db.add(
            WorkspaceMember(
                workspace_id=uuid.UUID(ws), user_id=uuid.UUID(b_id), role=WorkspaceRole.viewer
            )
        )
        await db.commit()
    url = f"/api/workspaces/{ws}/agents"
    assert (await other_client.get(url)).status_code == 200
    assert (await other_client.post(url, json=AGENT)).status_code == 403
    assert (await other_client.patch(f"{url}/{agent['id']}", json={"name": "X"})).status_code == 403
    chat = {"messages": [{"role": "user", "content": "hi"}]}
    assert (await other_client.post(f"{url}/{agent['id']}/chat", json=chat)).status_code == 403


async def test_draft_from_description(client: AsyncClient) -> None:
    ws = await setup(client)
    url = f"/api/workspaces/{ws}/agents/draft"
    res = await client.post(
        url, json={"description": "أبغى وكيل يرد على استفسارات وشكاوى عملاء متجري الإلكتروني"}
    )
    assert res.status_code == 200, res.text
    draft = res.json()
    assert draft["name"] == "وكيل خدمة العملاء"
    assert draft["written_by"] == "template"
    assert draft["model"] == "test:echo"
    assert draft["tools"] and draft["objectives"]

    res = await client.post(
        url, json={"description": "Help me write Instagram posts for my bakery"}
    )
    assert res.json()["name"] == "Marketing Assistant"
    assert (await client.post(url, json={"description": "too short"})).status_code == 422

    # The draft can be saved as-is.
    body = {k: draft[k] for k in AGENT if k in draft}
    assert (await client.post(f"/api/workspaces/{ws}/agents", json=body)).status_code == 201


async def test_agent_test_chat_streams_and_logs_usage(client: AsyncClient) -> None:
    ws = await setup(client)
    agent = (await client.post(f"/api/workspaces/{ws}/agents", json=AGENT)).json()
    res = await client.post(
        f"/api/workspaces/{ws}/agents/{agent['id']}/chat",
        json={"messages": [{"role": "user", "content": "Write a post about our new latte"}]},
    )
    assert res.status_code == 200
    events = parse_sse(res.text)
    assert events[-1][0] == "done"
    assert "new latte" in "".join(str(d.get("text", "")) for _, d in events)

    async with get_sessionmaker()() as db:
        from sqlalchemy import select

        from app.models import UsageEvent

        row = (await db.scalars(select(UsageEvent))).one()
        assert str(row.agent_id) == agent["id"]

    # Overriding the agent's model or instructions from the chat isn't allowed.
    res = await client.post(
        f"/api/workspaces/{ws}/agents/{agent['id']}/chat",
        json={"model": "test:echo", "messages": [{"role": "user", "content": "hi"}]},
    )
    assert res.status_code == 422


def test_system_prompt_includes_builder_fields() -> None:
    agent = Agent(
        name="Qahwa Bot",
        description="Posts for a coffee shop",
        personality="Warm",
        objectives=["Write captions"],
        instructions="Be brief.",
    )
    prompt = system_prompt(agent)
    for part in ("Qahwa Bot", "Posts for a coffee shop", "Warm", "- Write captions", "Be brief."):
        assert part in prompt
    assert "Arabic" in prompt


def test_template_draft_detects_kind_and_language() -> None:
    assert template_draft("I need a sales assistant for leads").name == "Sales Assistant"
    assert template_draft("أحتاج مساعد بحث يكتب تقارير عن المنافسين").name == "مساعد البحث"
    assert template_draft("Something general for my office").name == "Business Assistant"


def test_parse_model_draft() -> None:
    from app.services.agents import _parse_draft

    text = (
        'Here you go:\n{"name": "Bot", "instructions": "Do things well.", '
        '"tools": ["calculator", "hack"], "objectives": ["a"]}'
    )
    draft = _parse_draft(text)
    assert draft is not None
    assert draft.name == "Bot" and draft.tools == ["calculator"]
    assert _parse_draft("no json here") is None
    assert _parse_draft('{"name": "missing instructions"}') is None
