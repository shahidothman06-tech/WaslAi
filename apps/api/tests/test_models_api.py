import json
import uuid

from httpx import AsyncClient

from app.db.session import get_sessionmaker
from app.models import WorkspaceMember, WorkspaceRole
from tests.helpers import register


def parse_sse(body: str) -> list[tuple[str, dict[str, object]]]:
    events = []
    for block in body.strip().split("\n\n"):
        lines = dict(line.split(": ", 1) for line in block.splitlines())
        events.append((lines["event"], json.loads(lines["data"])))
    return events


async def test_models_lists_free_test_model(client: AsyncClient) -> None:
    assert (await client.get("/api/models")).status_code == 401
    await register(client)
    data = (await client.get("/api/models")).json()
    assert data["default"] == "test:echo"
    assert [m["id"] for m in data["models"]] == ["test:echo"]
    assert data["models"][0]["is_test"] is True


async def test_playground_streams_and_records_usage(client: AsyncClient) -> None:
    ws = (await register(client)).json()["workspaces"][0]["id"]
    res = await client.post(
        f"/api/workspaces/{ws}/playground",
        json={"messages": [{"role": "user", "content": "اكتب لي تغريدة عن القهوة"}]},
    )
    assert res.status_code == 200
    assert res.headers["content-type"].startswith("text/event-stream")
    events = parse_sse(res.text)
    deltas = [e for e in events if e[0] == "delta"]
    assert len(deltas) > 3
    assert "نموذج الاختبار المجاني" in "".join(str(d["text"]) for _, d in deltas)
    name, done = events[-1]
    assert name == "done"
    assert done["model"] == "test:echo"
    assert done["cost_usd"] == "0.000000"
    assert done["stop_reason"] == "end"

    usage = (await client.get(f"/api/workspaces/{ws}/usage")).json()
    assert usage["total_calls"] == 1
    assert usage["by_model"][0]["model"] == "test:echo"
    assert usage["by_model"][0]["output_tokens"] > 0


async def test_playground_rejects_bad_input(client: AsyncClient) -> None:
    ws = (await register(client)).json()["workspaces"][0]["id"]
    url = f"/api/workspaces/{ws}/playground"
    res = await client.post(
        url,
        json={
            "model": "anthropic:claude-opus-5-5",
            "messages": [{"role": "user", "content": "hi"}],
        },
    )
    assert res.status_code == 400 and res.json()["error"]["code"] == "model_unavailable"
    res = await client.post(url, json={"messages": [{"role": "assistant", "content": "hi"}]})
    assert res.json()["error"]["code"] == "invalid_messages"
    res = await client.post(url, json={"messages": [{"role": "user", "content": "x" * 5000}]})
    assert res.json()["error"]["code"] == "too_long"
    assert (await client.post(url, json={"messages": []})).status_code == 422


async def test_playground_permissions(client: AsyncClient, other_client: AsyncClient) -> None:
    a_ws = (await register(client, email="a@example.sa")).json()["workspaces"][0]["id"]
    b_id = (await register(other_client, email="b@example.sa")).json()["user"]["id"]
    body = {"messages": [{"role": "user", "content": "hi"}]}

    res = await other_client.post(f"/api/workspaces/{a_ws}/playground", json=body)
    assert res.status_code == 404
    assert (await other_client.get(f"/api/workspaces/{a_ws}/usage")).status_code == 404

    async with get_sessionmaker()() as db:
        db.add(
            WorkspaceMember(
                workspace_id=uuid.UUID(a_ws), user_id=uuid.UUID(b_id), role=WorkspaceRole.viewer
            )
        )
        await db.commit()
    # Viewers can see usage but cannot spend money on model calls.
    assert (
        await other_client.post(f"/api/workspaces/{a_ws}/playground", json=body)
    ).status_code == 403
    assert (await other_client.get(f"/api/workspaces/{a_ws}/usage")).status_code == 200
