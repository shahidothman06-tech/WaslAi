from httpx import AsyncClient

from tests.helpers import PASSWORD, register


async def test_overview_has_stats_and_recent_activity(client: AsyncClient) -> None:
    ws = (await register(client, name="Sara")).json()["workspaces"][0]["id"]
    res = await client.get(f"/api/workspaces/{ws}/overview")
    assert res.status_code == 200
    body = res.json()
    assert body["stats"] == {"total_agents": 0, "active_workflows": 0, "tasks_completed": 0}
    actions = [a["action"] for a in body["recent_activity"]]
    assert actions == ["user.logged_in", "workspace.created"]  # newest first
    assert body["recent_activity"][0]["actor_name"] == "Sara"
    assert body["agent_performance"] == []


async def test_overview_is_private(client: AsyncClient, other_client: AsyncClient) -> None:
    ws = (await register(client, email="a@example.sa")).json()["workspaces"][0]["id"]
    await register(other_client, email="b@example.sa")
    assert (await other_client.get(f"/api/workspaces/{ws}/overview")).status_code == 404
    assert (await other_client.get(f"/api/workspaces/{ws}/activity")).status_code == 404


async def test_update_profile(client: AsyncClient) -> None:
    ws = (await register(client, locale="ar")).json()["workspaces"][0]["id"]
    res = await client.patch(
        "/api/auth/me", json={"full_name": "Sara Q", "locale": "en", "theme": "dark"}
    )
    assert res.status_code == 200
    user = res.json()["user"]
    assert (user["full_name"], user["locale"], user["theme"]) == ("Sara Q", "en", "dark")

    activity = (await client.get(f"/api/workspaces/{ws}/activity")).json()
    assert activity[0]["action"] == "user.profile_updated"
    assert activity[0]["metadata"] == {"fields": ["full_name", "locale", "theme"]}

    bad = await client.patch("/api/auth/me", json={"locale": "fr"})
    assert bad.status_code == 422


async def test_change_password_keeps_current_session_only(
    client: AsyncClient, other_client: AsyncClient
) -> None:
    await register(client, email="pw@example.sa")
    await other_client.post(
        "/api/auth/login", json={"email": "pw@example.sa", "password": PASSWORD}
    )

    wrong = await client.post(
        "/api/auth/change-password",
        json={"current_password": "nope nope", "new_password": "new passphrase 1"},
    )
    assert wrong.status_code == 400
    assert wrong.json()["error"]["code"] == "wrong_password"

    ok = await client.post(
        "/api/auth/change-password",
        json={"current_password": PASSWORD, "new_password": "new passphrase 1"},
    )
    assert ok.status_code == 200
    assert (await client.get("/api/auth/me")).status_code == 200
    assert (await other_client.get("/api/auth/me")).status_code == 401
    relogin = await other_client.post(
        "/api/auth/login", json={"email": "pw@example.sa", "password": "new passphrase 1"}
    )
    assert relogin.status_code == 200
