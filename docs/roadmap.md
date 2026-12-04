# Wasl AI: Roadmap and milestones

Each milestone is one or two pull requests, ends in something you can click through, and has a clear "done when". Effort estimates assume one developer working with AI assistance, part-time; they're for ordering, not promises.

## Phase 1: Foundation (≈ 3–4 weeks) — cost: $0

| # | Milestone | Deliverables | Done when |
|---|---|---|---|
| 1.1 | **Project skeleton** | Monorepo (`apps/web`, `apps/api`, `infra`), Docker Compose with Postgres+pgvector, FastAPI health endpoint, Next.js app, Alembic, lint/format/type-check, GitHub Actions CI, `.env.example` | `docker compose up` gives a running web + API + DB; CI is green |
| 1.2 | **Design system, i18n and RTL** | Brand tokens, dark/light themes, shadcn/ui setup, `next-intl` with `ar`/`en`, RTL layout, Arabic + Latin fonts, base components (button, card, input, dialog, sidebar, stat card) | Every component renders correctly in Arabic RTL and English LTR, in both themes |
| 1.3 | **Landing page** | Bilingual marketing page: hero with tagline, features (builder, marketplace, automation, workspace), the five agents, pricing tiers (display only), FAQ, footer; responsive; SEO metadata | Lighthouse ≥ 90 for performance and accessibility on mobile |
| 1.4 | **Authentication** | Sign up, log in, log out, email verification, forgot/reset password, sessions, rate limiting, personal workspace creation, RBAC dependency; matching pages in both languages | API tests cover auth flows, lockout, and cross-workspace isolation; Playwright sign-up → dashboard passes |
| 1.5 | **Dashboard shell** | Sidebar with all nine sections (Overview, Explore Agents, My Agents, Agent Builder, Automations, Knowledge Base, Integrations, Analytics, Settings); Overview with real counts from the API (total agents, active workflows, tasks completed, recent activity, agent performance placeholder chart), quick-create agent button; Settings for profile, language and theme; empty states for unbuilt sections | Logged-in user sees live data (zeros at first) in both languages; unbuilt sections say "coming soon" rather than showing fake data |

**Phase 1 exit**: a real, deployed-locally app where someone can sign up in Arabic, land on a dashboard and change settings.

## Phase 2: Agents that work (≈ 4–5 weeks) — first model spend

| # | Milestone | Deliverables | Done when |
|---|---|---|---|
| 2.1 | **Model provider layer** | `ChatProvider` interface, Anthropic and OpenAI adapters, model registry with prices, streaming, retries, usage logging to `usage_events` | Same test prompt runs through both providers; costs are recorded |
| 2.2 | **Agent Builder** | Create/edit agent: name, description, personality, objectives, instructions, model choice, tools; "describe your agent" mode where a model drafts the config from one paragraph; draft/publish | A user can create an agent without writing a prompt by hand |
| 2.3 | **Conversations** | Chat UI with streaming (SSE), conversation list and history, test-chat panel inside the builder, Markdown rendering, Arabic/English auto-detect | Chat streams in both languages; history persists |
| 2.4 | **Tool calling + approvals** | LangGraph runtime with Postgres checkpoints; built-in tools: date/time, calculator, web page fetch, draft email, create document; approval cards for `external` tools; tool-call log | An agent can call tools; an `external` tool pauses until approved, and resumes or stops correctly |
| 2.5 | **Five starter agents** | Marketing, Sales, Customer Support, Research, Business Assistant as curated templates (bilingual), each with tuned instructions and tools; one-click "use this agent" | Each agent passes a short scripted evaluation (5–10 prompts each, Arabic and English) |
| 2.6 | **First deployment** | VPS + Caddy + HTTPS + backups, staging environment, error alerts | App is reachable on a real domain; a restore from backup has been tested |

**Phase 2 exit**: a usable private beta. Good point to invite 5–20 test users.

## Phase 3: Knowledge and marketplace (≈ 3–4 weeks)

| # | Milestone | Deliverables | Done when |
|---|---|---|---|
| 3.1 | **Knowledge base** | Create KBs, upload PDF/DOCX/TXT/MD/CSV, background ingestion (extract → chunk → embed), status and errors in UI | A 50-page Arabic PDF ingests successfully |
| 3.2 | **Retrieval in agents** | Attach KBs to agents, hybrid search (vector + keyword), citations in answers | Answers cite the right document and page in a test set |
| 3.3 | **Agent marketplace** | Explore page with the eight categories, search and filters, agent detail page, "add to my workspace"; more curated agents per category | A user can find and install any curated agent in two clicks |

## Phase 4: Automation and integrations (≈ 4–5 weeks)

| # | Milestone | Deliverables | Done when |
|---|---|---|---|
| 4.1 | **Workflow engine** | Workflows with manual/webhook/schedule triggers, agent steps, conditions, actions; background worker; run history; approvals inside runs | "Classify inquiry → draft reply → wait for approval → send" works end to end |
| 4.2 | **n8n integration** | Self-hosted n8n in Compose, signed callbacks between Wasl and n8n, `n8n_trigger` tool, pre-built flows | An agent can trigger an n8n flow and receive its result |
| 4.3 | **App integrations** | Encrypted credentials, OAuth for Google (Sheets, Gmail), generic webhook, website lead-form endpoint | A website lead lands in a workflow and in a Google Sheet |

## Phase 5: Plans, hardening and launch (≈ 3–4 weeks)

| # | Milestone | Deliverables | Done when |
|---|---|---|---|
| 5.1 | **Usage and limits** | Usage & billing page, daily rollups, plan limits enforced (agents, messages, models, storage), friendly limit messages | Free plan limits are enforced and visible |
| 5.2 | **Subscription architecture** | Subscriptions table, plan changes by admin, payment-provider interface (no live billing until approved) | Upgrading a workspace manually changes its limits |
| 5.3 | **Security testing** | OWASP ASVS L1 checklist, automated scans, dependency audit, rate limits review, backup/restore drill, privacy policy and terms (PDPL-aware) | No high-severity findings open |
| 5.4 | **Production launch** | Production environment, monitoring, analytics page for agent performance | Public sign-up open |

## How each milestone runs

1. Short plan in the PR description.
2. Code + tests in the same PR.
3. CI green, then you review and merge.
4. Small demo note (screenshots or a short GIF) in the PR.

## Not yet decided (revisit later)

- Payment provider for Saudi Arabia (Moyasar, Tap, Stripe availability).
- Whether enterprise customers need hosting inside KSA.
- WhatsApp Business integration (strong demand in Saudi Arabia, but it needs a Meta-approved provider and has per-conversation fees).
