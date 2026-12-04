# Wasl AI planning docs

_Intelligent Agents. Smarter Business._ · Proposal for approval, December 2026

| Doc | What's in it |
|---|---|
| [architecture.md](architecture.md) | Requirements review, system design, auth, model layer, agent runtime, tools and approvals, RAG, n8n, security, testing, deployment |
| [database-schema.md](database-schema.md) | PostgreSQL + pgvector schema, introduced phase by phase |
| [roadmap.md](roadmap.md) | Five phases broken into milestones with "done when" criteria |
| [costs.md](costs.md) | Model and infrastructure prices, cost per message, ~6-month budget |

## Key decisions at a glance

1. **Monorepo**: Next.js + TypeScript frontend and FastAPI backend in one repo, run together with Docker Compose.
2. **Auth built in FastAPI** (argon2id passwords, server-side sessions in httpOnly cookies, workspace roles owner/admin/member/viewer). No paid auth service.
3. **Own thin model layer** with Anthropic and OpenAI adapters. Agents store `provider:model`; nothing else imports a provider SDK.
4. **One LangGraph runtime for all agents.** Agents differ by config. Tools carry a risk level; anything that acts on the outside world pauses for human approval.
5. **Postgres does everything**: app data, vectors (pgvector), agent checkpoints, and a simple job queue. No Redis until needed.
6. **n8n self-hosted** for third-party integrations, rather than building a visual workflow editor.
7. **Arabic-first, RTL from day one**, with URL-based locales (`/ar`, `/en`).
8. **One VPS** from the end of Phase 2 (~$22/month). Phase 1 costs $0.
9. **Cheap models by default**: Claude Haiku 5.5 for the Free plan, Claude Sonnet 5.5 for paid agents, Opus 5.5 for heavy tasks, OpenAI as fallback.

Estimated total spend for Phases 1–5: **≈ $235–325**, well inside the $1,000 budget.

## Next step

On approval, start **Milestone 1.1: project skeleton** (repo structure, Docker Compose, CI).
