# Wasl AI: Architecture

_Status: proposal for approval · December 2026_

## 1. Requirements review: what the MVP really needs

The brief describes a full platform (builder, marketplace, automation, workspace, five agents, four plan tiers). For a solo build under $1,000, the MVP is the smallest slice where a Saudi business user can:

1. Sign up in Arabic or English, and get a personal workspace.
2. Pick one of the five starter agents, or create one from plain-language instructions.
3. Chat with it, see it use simple tools, and approve any action that touches the outside world.
4. Give it documents to answer from (Phase 3).
5. Trigger a simple automation (Phase 4).

Things deliberately **not** in the MVP: real billing, team workspaces with sharing, private deployments, a public marketplace where third parties publish agents, a visual drag-and-drop workflow editor (we use n8n for that instead of building one), and mobile apps (the web app is responsive).

Key product constraints that shape the architecture:

| Constraint | Consequence |
|---|---|
| Arabic + English, full RTL | i18n and `dir="rtl"` from the first component; logical CSS properties (`ms-*`, `pe-*`) everywhere; bilingual fields on templates. |
| Multiple model providers | A thin provider layer in the backend. Agents store `provider` + `model`, never call an SDK directly. |
| "External actions need authorization" | Every tool has a risk level. Risky tools pause the agent until a human approves, and the approval is logged. |
| Budget under $1,000 | One VPS running Docker Compose, self-hosted n8n and Postgres, cheap models by default, no paid SaaS until needed. |
| Saudi market (PDPL) | Personal data is kept minimal, all model calls are logged per workspace, and the hosting region can be moved into KSA later without code changes. |

## 2. System overview

```
                ┌──────────────────────────────────────────┐
 Browser ──────▶│  Next.js (apps/web)                      │
 (ar / en)      │  App Router, TS, Tailwind, shadcn/ui     │
                │  next-intl, RTL, dark/light              │
                │  /api/* rewritten to FastAPI (same origin)│
                └───────────────┬──────────────────────────┘
                                │ HTTPS, httpOnly session cookie, SSE for streaming
                ┌───────────────▼──────────────────────────┐
                │  FastAPI (apps/api)                      │
                │  ├─ auth + RBAC                          │
                │  ├─ workspaces, agents, conversations    │
                │  ├─ agent runtime (LangGraph)            │
                │  │    └─ tools + approval gate           │
                │  ├─ LLM provider layer ─────────────────────▶ Anthropic API
                │  │                      └───────────────────▶ OpenAI API
                │  ├─ knowledge base (ingest, embed, search)│
                │  ├─ automations ◀──────── webhooks ──────┐ │
                │  └─ usage metering + activity log      │ │
                └───────────────┬────────────────────────┼─┘
                                │                        │
                ┌───────────────▼─────────┐   ┌──────────▼─────────┐
                │ PostgreSQL 16 + pgvector│   │ n8n (self-hosted)  │
                │ app data, vectors,      │   │ integrations,      │
                │ LangGraph checkpoints   │   │ scheduled flows    │
                └─────────────────────────┘   └────────────────────┘
```

Everything runs in one `docker-compose.yml`, locally and on the server. Caddy sits in front in production for automatic HTTPS.

## 3. Repository layout

```
waslai/
├─ apps/
│  ├─ web/                 Next.js frontend
│  │  ├─ app/[locale]/     (marketing)/, (auth)/, (dashboard)/ route groups
│  │  ├─ components/       ui/ (shadcn), agents/, chat/, layout/
│  │  ├─ lib/              api client, auth helpers, utils
│  │  └─ messages/         ar.json, en.json
│  └─ api/                 FastAPI backend
│     ├─ app/
│     │  ├─ core/          config, security, logging, errors
│     │  ├─ db/            SQLAlchemy models, session, Alembic migrations
│     │  ├─ api/routes/    auth, workspaces, agents, conversations, kb, workflows ...
│     │  ├─ services/      business logic, one module per domain
│     │  ├─ llm/           provider layer: base.py, anthropic.py, openai.py, registry.py
│     │  ├─ agents/        LangGraph graph, prompts, starter agent definitions
│     │  ├─ tools/         built-in tools + registry + approval policy
│     │  └─ rag/           chunking, embedding, retrieval
│     └─ tests/
├─ infra/                  docker-compose.yml, Caddyfile, .env.example
├─ docs/                   this folder
└─ .github/workflows/      CI: lint, type-check, tests
```

A monorepo keeps one PR per feature across frontend and backend, which matters when one person reviews everything.

## 4. Frontend

- **Next.js (App Router) + TypeScript**, server components for pages, client components for chat and the builder.
- **Tailwind CSS + shadcn/ui** (copied-in Radix components, no license cost). Brand tokens as CSS variables: deep navy `#0B1530`, electric blue `#2563FF`, white, purple accent `#7C5CFF`. Dark and light themes via `next-themes`. A living component reference lives at `/ar/ui` and `/en/ui`.
- **i18n with Next.js built-in routing** (`app/[lang]`, `next/root-params`, JSON dictionaries; no extra library): locale in the URL (`/ar/...`, `/en/...`), Arabic is the default for Saudi visitors. `<html dir>` set from the locale. Fonts: IBM Plex Sans Arabic + Inter, self-hosted via `next/font`.
- **Data fetching**: a small typed API client generated from FastAPI's OpenAPI schema (`openapi-typescript`), with TanStack Query on the client.
- **Streaming chat**: Server-Sent Events from FastAPI, rendered token by token; tool calls and approval requests render as cards in the message list.
- No API keys or secrets ever reach the browser. The browser only holds an httpOnly session cookie.

## 5. Backend

- **FastAPI + Pydantic v2**, async SQLAlchemy 2.0, Alembic migrations, `asyncpg`.
- **Structure**: thin routes → services → DB. Services are plain Python and unit-testable without HTTP.
- **Errors**: one exception hierarchy (`AppError` with `code`, `status`, `message_key`) mapped to JSON `{error: {code, message}}`. Message keys are translated on the frontend, so errors appear in Arabic too.
- **Logging**: `structlog` JSON logs with a request id on every line, user/workspace ids where known, and every LLM call logged with model, tokens, latency and cost (never the API key, and prompt text only at debug level).
- **Background jobs**: document ingestion and workflow runs need to run outside the request. Start with FastAPI background tasks plus a `jobs` table polled by a small worker process (same image, different command). No Redis or Celery until load demands it.

### 5.1 Authentication and authorization

Built in-house in FastAPI so there's no paid auth service and no vendor lock-in:

- Email + password, hashed with **argon2id**. Email verification and password reset via signed, single-use tokens. In development the emails print to the log; in production we use the free tier of a transactional email service (to be approved).
- **Server-side sessions**: random token in an `httpOnly; Secure; SameSite=Lax` cookie, only its SHA-256 hash stored in `sessions`. Logout and "sign out everywhere" just delete rows.
- CSRF: same-origin requests only (Next.js rewrites `/api/*`), SameSite cookie, and an `Origin` check on mutating requests.
- Login rate limiting and lockout after repeated failures.
- **RBAC** at the workspace level: `owner`, `admin`, `member`, `viewer`. Every route that touches workspace data goes through a `require_role(min_role)` dependency, and every query is scoped by `workspace_id`. Tests assert cross-workspace access returns 404.
- Google sign-in can be added later through the same session mechanism.

### 5.2 LLM provider layer

The rest of the code never imports a provider SDK directly.

```python
class ChatProvider(Protocol):
    name: str
    async def stream(self, req: ChatRequest) -> AsyncIterator[ChatEvent]: ...
    async def complete(self, req: ChatRequest) -> ChatResult: ...

class EmbeddingProvider(Protocol):
    async def embed(self, texts: list[str]) -> list[list[float]]: ...
```

- `ChatRequest` holds normalized messages, tool definitions (JSON Schema), and a few options; `ChatEvent` is a normalized stream event (`text_delta`, `tool_call`, `usage`, `done`, `error`).
- Adapters: `AnthropicProvider` (official `anthropic` SDK) and `OpenAIProvider` (official `openai` SDK). Each translates the normalized format to its API and back, including tool calls.
- `registry.py` maps `"anthropic:claude-sonnet-5-5"`-style ids to an adapter plus a price table, so cost is computed in one place.
- Per-agent model choice, plus workspace-level defaults and plan-level allowed models.
- Retries, timeouts and fallbacks (e.g. if a provider is down, retry on the other) live in this layer.
- Later: "bring your own key" per workspace, stored encrypted.

### 5.3 Agent runtime (LangGraph)

One reusable graph powers every agent; agents differ by configuration (instructions, model, tools, knowledge bases), not by code.

```
 load_context ─▶ call_model ─▶ has tool calls? ──no──▶ finish
                     ▲                │yes
                     │                ▼
                     │          approval needed? ──yes──▶ interrupt (wait for user)
                     │                │no                        │approved / rejected
                     └──── run_tools ◀┴──────────────────────────┘
```

- `load_context`: builds the system prompt from the agent's name, personality, objectives and instructions, plus retrieved knowledge chunks (Phase 3).
- State is checkpointed in Postgres (`langgraph-checkpoint-postgres`), so a run paused for approval survives restarts.
- Hard limits per run: max tool iterations, max tokens, wall-clock timeout.

### 5.4 Tools and the approval gate

Each tool declares a name, JSON-Schema input, and a **risk level**:

| Risk | Examples | Default behaviour |
|---|---|---|
| `read` | current date/time, calculator, search the knowledge base, fetch a public web page | runs automatically |
| `draft` | draft an email, create a report | runs automatically; output is shown, nothing is sent |
| `external` | send an email, post to a webhook, trigger an n8n workflow, write to a connected app | **pauses for user approval** every time |

Workspace admins can tighten rules (e.g. require approval for web fetches) but cannot remove approval from `external` tools in the MVP. Every tool call, approval and rejection is stored in `tool_calls` and `activity_log`.

### 5.5 Knowledge base (Phase 3)

- Upload PDF, DOCX, TXT, MD, CSV (size-limited per plan). Files stored on the server disk volume first, S3-compatible storage later.
- Extract text → split into ~800-token chunks with overlap → embed → store in `document_chunks` with an HNSW index.
- Retrieval: vector similarity plus Postgres full-text search (keyword), merged. Keyword search matters for Arabic names and product codes.
- Embeddings: OpenAI `text-embedding-3-small` (multilingual, very cheap) through the same provider layer. The dimension is stored per knowledge base so we can switch models later.

### 5.6 Automations and n8n (Phase 4)

- Wasl AI owns the simple, common automations natively: a **trigger** (manual, webhook, schedule) → **agent step(s)** → **actions** (with approvals). Stored as JSON in `workflows.definition`, executed by the worker.
- **n8n** (self-hosted community edition, free) handles third-party integrations. Wasl calls n8n workflows through their webhook URLs, and n8n calls back into Wasl's API with a workspace-scoped token. Users don't need to see n8n at first; we ship pre-built n8n flows for common cases (Google Sheets, Gmail, WhatsApp Business via a provider, website lead forms).
- Example: "classify incoming support emails": n8n receives the email → calls Wasl's Support Agent → gets category + draft reply → asks for approval in Wasl → n8n sends.

### 5.7 Usage metering and plans (Phase 5, designed now)

- Every model call writes a `usage_events` row (tokens + computed cost). Daily totals per workspace drive the Usage page and plan limits.
- `plans` defines limits (max agents, monthly token or message allowance, allowed models, max KB storage, integrations). Limit checks run before each model call. Billing provider integration comes only after the core works (candidates for Saudi: Moyasar, Tap, or Stripe where available; to be decided).

## 6. Security checklist (applies from Phase 1)

- Secrets only in server environment variables; `.env` files never committed; `.env.example` documents them.
- Third-party credentials (integrations, BYO keys) encrypted at rest with a key from the environment.
- Strict workspace scoping on every query; tests for cross-tenant access.
- Input validation via Pydantic; upload type and size checks; no execution of uploaded content.
- Prompt-injection defence: retrieved documents and tool outputs are passed as data, and anything with side effects requires human approval regardless of what the model says.
- Security headers (CSP, HSTS) via Caddy/Next.js; dependency scanning in CI (Dependabot, free).
- Phase 5: a structured security review (OWASP ASVS level 1), plus a pass with automated scanners.

## 7. Testing strategy

| Layer | Tool | What |
|---|---|---|
| Backend unit | pytest | services, provider adapters (with recorded/mocked responses), tool policy |
| Backend API | pytest + httpx + a real Postgres container | auth flows, RBAC, tenant isolation, agent CRUD |
| Agent runtime | pytest with a fake provider | tool loop, approval interrupt/resume, limits |
| Frontend unit | Vitest + Testing Library | components, RTL rendering |
| End-to-end | Playwright | sign-up → create agent → chat, in both `ar` and `en` |

CI on GitHub Actions runs lint, type-check and tests on every PR. Tests never call real model APIs; a small opt-in "live" smoke suite does, and is run manually.

## 8. Deployment

- **Development**: `docker compose up` on your machine. Cost: $0 plus model usage.
- **Staging/production (from end of Phase 2)**: one VPS (2 vCPU / 4 GB is enough to start) running the same compose file with Caddy for HTTPS. Caddy must be the only public entry point: it replaces any client-sent `X-Forwarded-For`, which the API relies on for per-IP rate limits. Postgres runs on the same box with nightly `pg_dump` backups to off-server storage.
- Optional split: frontend on a free/cheap static-edge host, but keeping everything on one box is simpler and cheaper at this stage.
- **Data residency**: European VPS providers are cheapest. If enterprise customers need data inside Saudi Arabia, the same containers move to a KSA cloud region; nothing in the code depends on the host. This is a Phase 5+ decision.
