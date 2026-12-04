"""Outgoing email. Development and tests log emails instead of sending them.

A real provider is plugged in behind `EmailSender` once one is approved (see docs/costs.md).
"""

from dataclasses import dataclass
from typing import Protocol

from app.core.logging import get_logger

log = get_logger(__name__)


@dataclass(frozen=True)
class Email:
    to: str
    subject: str
    text: str


class EmailSender(Protocol):
    async def send(self, email: Email) -> None: ...


class ConsoleEmailSender:
    """Logs the email (including links) so developers can click through flows locally."""

    def __init__(self) -> None:
        self.outbox: list[Email] = []

    async def send(self, email: Email) -> None:
        self.outbox.append(email)
        log.info("email_sent", to=email.to, subject=email.subject, body=email.text)


_sender: EmailSender = ConsoleEmailSender()


def get_email_sender() -> EmailSender:
    return _sender


def set_email_sender(sender: EmailSender) -> None:
    global _sender
    _sender = sender


_TEMPLATES: dict[str, dict[str, tuple[str, str]]] = {
    "verify_email": {
        "en": (
            "Confirm your Wasl AI email",
            "Hi {name},\n\nConfirm your email address:\n{link}\n\nThis link expires in 48 hours.",
        ),
        "ar": (
            "تأكيد بريدك الإلكتروني في وصل",
            "مرحبًا {name}،\n\nأكّد بريدك الإلكتروني عبر الرابط:\n{link}\n\n"
            "تنتهي صلاحية الرابط خلال ٤٨ ساعة.",
        ),
    },
    "reset_password": {
        "en": (
            "Reset your Wasl AI password",
            "Hi {name},\n\nReset your password:\n{link}\n\n"
            "This link expires in 1 hour. If you didn't ask for this, ignore this email.",
        ),
        "ar": (
            "إعادة تعيين كلمة المرور في وصل",
            "مرحبًا {name}،\n\nأعد تعيين كلمة المرور عبر الرابط:\n{link}\n\n"
            "تنتهي صلاحية الرابط خلال ساعة. إن لم تطلب ذلك فتجاهل هذه الرسالة.",
        ),
    },
}


def render(kind: str, locale: str, to: str, name: str, link: str) -> Email:
    subject, body = _TEMPLATES[kind]["ar" if locale == "ar" else "en"]
    return Email(to=to, subject=subject, text=body.format(name=name, link=link))
