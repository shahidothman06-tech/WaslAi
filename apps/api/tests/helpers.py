import re

from httpx import AsyncClient, Response

from app.services.email import ConsoleEmailSender

PASSWORD = "correct horse battery"


async def register(
    client: AsyncClient, email: str = "sara@example.sa", name: str = "Sara", locale: str = "ar"
) -> Response:
    res = await client.post(
        "/api/auth/register",
        json={"email": email, "password": PASSWORD, "full_name": name, "locale": locale},
    )
    assert res.status_code == 201, res.text
    return res


def last_token(outbox: ConsoleEmailSender, path: str) -> str:
    for email in reversed(outbox.outbox):
        match = re.search(rf"/{path}\?token=([\w-]+)", email.text)
        if match:
            return match.group(1)
    raise AssertionError(f"no {path} email in outbox")
