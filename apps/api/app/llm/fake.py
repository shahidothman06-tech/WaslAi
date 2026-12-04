"""A free, deterministic test model. Needs no API key and costs nothing.

It lets the whole app (agents, chat, streaming, usage logging) work end to end before
real provider keys are added. Replies are canned and say clearly that they are a test.
"""

import asyncio
import re
from collections.abc import AsyncIterator

from app.llm.base import ChatEvent, ChatRequest, ChatResult, TextDelta, Usage

ARABIC = re.compile(r"[؀-ۿ]")


def estimate_tokens(text: str) -> int:
    return max(1, len(text) // 4) if text else 0


def is_arabic(text: str) -> bool:
    return bool(ARABIC.search(text))


def build_reply(request: ChatRequest) -> str:
    last = next((m.content for m in reversed(request.messages) if m.role == "user"), "")
    quoted = last.strip().replace("\n", " ")
    if len(quoted) > 160:
        quoted = quoted[:157] + "..."
    turns = sum(1 for m in request.messages if m.role == "user")
    if is_arabic(last):
        return (
            "مرحباً! هذا رد من نموذج الاختبار المجاني في وصل، "
            "وليس من نموذج ذكاء اصطناعي حقيقي.\n\n"
            f"وصلتني رسالتك: «{quoted}»\n\n"
            f"هذه الرسالة رقم {turns} في المحادثة. "
            "عند إضافة مفتاح Anthropic أو OpenAI ستحصل على ردود ذكية حقيقية."
        )
    return (
        "Hello! This reply comes from Wasl's free test model, not a real AI model.\n\n"
        f'I received your message: "{quoted}"\n\n'
        f"This is message {turns} in the conversation. "
        "Add an Anthropic or OpenAI key to get real, intelligent answers."
    )


class FakeProvider:
    name = "test"

    def __init__(self, delay_ms: int = 25) -> None:
        self.delay = delay_ms / 1000

    async def stream(self, request: ChatRequest) -> AsyncIterator[ChatEvent]:
        reply = build_reply(request)
        words = re.findall(r"\S+\s*", reply)
        budget = request.max_tokens * 4  # rough chars-per-token cap, like a real max_tokens
        sent = ""
        stop = "end"
        for word in words:
            if len(sent) + len(word) > budget:
                stop = "max_tokens"
                break
            sent += word
            if self.delay:
                await asyncio.sleep(self.delay)
            yield TextDelta(word)
        prompt = (request.system or "") + "".join(m.content for m in request.messages)
        usage = Usage(input_tokens=estimate_tokens(prompt), output_tokens=estimate_tokens(sent))
        yield ChatResult(text=sent, usage=usage, stop_reason=stop)
