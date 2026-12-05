"""Agents: the tool catalogue, system prompt assembly, and drafting an agent from a description."""

import json
import re
import uuid
from dataclasses import dataclass, field
from typing import Literal

from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from app.core.logging import get_logger
from app.llm import registry
from app.llm.base import ChatMessage, LLMError
from app.llm.fake import is_arabic
from app.models import Agent
from app.services import chat

log = get_logger(__name__)

Risk = Literal["read", "draft", "external"]


@dataclass(frozen=True)
class ToolInfo:
    key: str
    risk: Risk  # "external" tools always pause for the user's approval (Milestone 2.4)


# Built-in tools an agent can be given. They start working in Milestone 2.4.
TOOLS: tuple[ToolInfo, ...] = (
    ToolInfo("datetime", "read"),
    ToolInfo("calculator", "read"),
    ToolInfo("web_fetch", "read"),
    ToolInfo("draft_email", "draft"),
    ToolInfo("create_document", "draft"),
)
TOOL_KEYS = {t.key for t in TOOLS}


def system_prompt(agent: Agent) -> str:
    """Turn the builder's fields into the system prompt the model sees."""
    parts = [
        f"You are {agent.name}, an AI agent on Wasl AI, a platform for businesses in Saudi Arabia."
    ]
    if agent.description:
        parts.append(f"Your role: {agent.description}")
    if agent.personality:
        parts.append(f"Tone and personality: {agent.personality}")
    if agent.objectives:
        parts.append("Your objectives:\n" + "\n".join(f"- {o}" for o in agent.objectives))
    parts.append(f"Instructions:\n{agent.instructions}")
    parts.append(
        "Reply in the language the user writes in (Arabic or English). Use Modern Standard "
        "Arabic unless the user writes in a Saudi dialect. If you are unsure or lack "
        "information, say so instead of guessing."
    )
    return "\n\n".join(parts)


@dataclass
class AgentDraft:
    name: str
    description: str
    avatar: str
    personality: str
    objectives: list[str]
    instructions: str
    tools: list[str] = field(default_factory=list)


# --- drafting with a real model ---------------------------------------------------------------

DRAFT_SYSTEM = """You design AI agents for small and medium businesses in Saudi Arabia.
From the user's description, write the agent's setup as a JSON object with these keys:
"name" (short, max 40 characters), "description" (one sentence), "avatar" (one emoji),
"personality" (one sentence on tone), "objectives" (3 to 5 short strings),
"instructions" (clear second-person instructions for the agent, 80 to 200 words),
"tools" (a subset of: datetime, calculator, web_fetch, draft_email, create_document).
Write every text value in the same language as the user's description.
Return only the JSON object, with no other text."""


def _parse_draft(text: str) -> AgentDraft | None:
    match = re.search(r"\{.*\}", text, re.DOTALL)
    if not match:
        return None
    try:
        data = json.loads(match.group(0))
        return AgentDraft(
            name=str(data["name"])[:80],
            description=str(data.get("description", ""))[:500],
            avatar=str(data.get("avatar", "🤖"))[:16],
            personality=str(data.get("personality", ""))[:500],
            objectives=[str(o)[:200] for o in data.get("objectives", [])][:8],
            instructions=str(data["instructions"]),
            tools=[t for t in data.get("tools", []) if t in TOOL_KEYS],
        )
    except (ValueError, KeyError, TypeError):
        return None


# --- drafting without a model (free test model) -----------------------------------------------

KINDS: dict[str, tuple[str, ...]] = {
    "marketing": (
        "market",
        "social",
        "tweet",
        "instagram",
        "campaign",
        "content",
        "تسويق",
        "محتوى",
        "إعلان",
        "حملة",
        "تغريد",
        "انستقرام",
    ),
    "sales": (
        "sale",
        "lead",
        "customer list",
        "deal",
        "offer",
        "مبيعات",
        "عملاء محتمل",
        "عرض سعر",
        "صفق",
    ),
    "support": (
        "support",
        "help desk",
        "complaint",
        "question",
        "faq",
        "ticket",
        "دعم",
        "شكوى",
        "شكاوى",
        "استفسار",
        "خدمة العملاء",
    ),
    "research": ("research", "report", "analy", "competitor", "بحث", "تقرير", "تحليل", "منافس"),
}

TEMPLATES: dict[str, dict[str, AgentDraft]] = {
    "marketing": {
        "en": AgentDraft(
            "Marketing Assistant",
            "",
            "📣",
            "Creative, upbeat and on-brand.",
            ["Write social media posts", "Plan campaign ideas", "Keep the brand voice consistent"],
            "Write marketing content for the business. Ask about the audience and goal when they are unclear. Keep posts short, use a clear call to action, and respect Saudi culture and advertising rules.",
            ["datetime", "create_document"],
        ),
        "ar": AgentDraft(
            "مساعد التسويق",
            "",
            "📣",
            "مبدع ومتحمس ويلتزم بهوية العلامة.",
            [
                "كتابة منشورات لوسائل التواصل",
                "اقتراح أفكار للحملات",
                "الحفاظ على نبرة العلامة التجارية",
            ],
            "اكتب محتوى تسويقياً للنشاط التجاري. اسأل عن الجمهور والهدف إذا لم يكونا واضحين. اجعل المنشورات قصيرة مع دعوة واضحة لاتخاذ إجراء، واحترم الثقافة السعودية وأنظمة الإعلان.",
            ["datetime", "create_document"],
        ),
    },
    "sales": {
        "en": AgentDraft(
            "Sales Assistant",
            "",
            "💼",
            "Professional, friendly and to the point.",
            [
                "Answer questions about products and prices",
                "Qualify new leads",
                "Draft follow-up messages",
            ],
            "Help the business sell. Answer product questions accurately, ask short questions to understand what the customer needs, and suggest the next step. Never invent prices or promises.",
            ["calculator", "draft_email"],
        ),
        "ar": AgentDraft(
            "مساعد المبيعات",
            "",
            "💼",
            "مهني وودود ومباشر.",
            [
                "الإجابة عن أسئلة المنتجات والأسعار",
                "تأهيل العملاء المحتملين",
                "صياغة رسائل المتابعة",
            ],
            "ساعد النشاط التجاري في البيع. أجب عن أسئلة المنتجات بدقة، واسأل أسئلة قصيرة لفهم احتياج العميل، واقترح الخطوة التالية. لا تخترع أسعاراً أو وعوداً.",
            ["calculator", "draft_email"],
        ),
    },
    "support": {
        "en": AgentDraft(
            "Customer Support Agent",
            "",
            "🎧",
            "Patient, warm and clear.",
            [
                "Answer customer questions",
                "Handle complaints politely",
                "Escalate what you cannot solve",
            ],
            "Help customers quickly and politely. Confirm you understood the problem, give clear steps, and keep answers short. If you cannot solve something, say so and offer to pass it to the team.",
            ["datetime", "draft_email"],
        ),
        "ar": AgentDraft(
            "وكيل خدمة العملاء",
            "",
            "🎧",
            "صبور ودافئ وواضح.",
            [
                "الإجابة عن استفسارات العملاء",
                "التعامل مع الشكاوى بلباقة",
                "تحويل ما لا يمكن حله إلى الفريق",
            ],
            "ساعد العملاء بسرعة ولباقة. تأكد أنك فهمت المشكلة، وقدّم خطوات واضحة، واجعل الإجابات قصيرة. إذا لم تستطع حل مشكلة فقل ذلك واعرض تحويلها إلى الفريق.",
            ["datetime", "draft_email"],
        ),
    },
    "research": {
        "en": AgentDraft(
            "Research Assistant",
            "",
            "🔎",
            "Careful, structured and factual.",
            ["Research topics and markets", "Summarize findings", "Cite sources"],
            "Research the topic the user gives you. Structure the answer with short headings, separate facts from opinions, cite your sources, and say clearly when information may be out of date.",
            ["web_fetch", "create_document"],
        ),
        "ar": AgentDraft(
            "مساعد البحث",
            "",
            "🔎",
            "دقيق ومنظم ويعتمد على الحقائق.",
            ["البحث في المواضيع والأسواق", "تلخيص النتائج", "ذكر المصادر"],
            "ابحث في الموضوع الذي يطلبه المستخدم. نظّم الإجابة بعناوين قصيرة، وافصل الحقائق عن الآراء، واذكر مصادرك، ونبّه بوضوح عندما تكون المعلومات قديمة.",
            ["web_fetch", "create_document"],
        ),
    },
    "assistant": {
        "en": AgentDraft(
            "Business Assistant",
            "",
            "🤖",
            "Helpful, concise and polite.",
            ["Answer questions", "Draft messages and documents", "Organize tasks"],
            "Help with everyday business work. Ask a short question when a request is unclear, keep answers concise, and use bullet points for steps.",
            ["datetime", "calculator", "draft_email"],
        ),
        "ar": AgentDraft(
            "مساعد الأعمال",
            "",
            "🤖",
            "متعاون وموجز ومهذب.",
            ["الإجابة عن الأسئلة", "صياغة الرسائل والمستندات", "تنظيم المهام"],
            "ساعد في أعمال الشركة اليومية. اسأل سؤالاً قصيراً عندما يكون الطلب غير واضح، واجعل الإجابات موجزة، واستخدم النقاط لعرض الخطوات.",
            ["datetime", "calculator", "draft_email"],
        ),
    },
}


def template_draft(description: str) -> AgentDraft:
    lowered = description.lower()
    kind = next((k for k, words in KINDS.items() if any(w in lowered for w in words)), "assistant")
    base = TEMPLATES[kind]["ar" if is_arabic(description) else "en"]
    summary = " ".join(description.split())
    return AgentDraft(
        name=base.name,
        description=summary[:497] + "..." if len(summary) > 500 else summary,
        avatar=base.avatar,
        personality=base.personality,
        objectives=list(base.objectives),
        instructions=base.instructions,
        tools=list(base.tools),
    )


async def draft_agent(
    sessionmaker: async_sessionmaker[AsyncSession],
    *,
    description: str,
    workspace_id: uuid.UUID,
    user_id: uuid.UUID,
) -> tuple[AgentDraft, str]:
    """Draft an agent setup. Uses the default real model when one is configured, else templates.

    Returns the draft and the model id that wrote it ("template" for the built-in templates).
    """
    model = registry.resolve(None)
    if model.provider == "test":
        return template_draft(description), "template"
    try:
        done = await chat.complete(
            sessionmaker,
            workspace_id=workspace_id,
            user_id=user_id,
            model=model,
            system=DRAFT_SYSTEM,
            messages=[ChatMessage("user", description)],
            max_tokens=1500,
            kind="agent_draft",
        )
    except LLMError as exc:
        log.warning("agent_draft_failed", code=exc.code)
        return template_draft(description), "template"
    draft = _parse_draft(done.result.text)
    if draft is None:
        log.warning("agent_draft_unparsable", model=model.id)
        return template_draft(description), "template"
    return draft, model.id
