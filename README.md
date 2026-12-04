# Wasl AI · وصل

**Intelligent Agents. Smarter Business.**

An AI agent platform for Saudi businesses (Arabic and English), where users create, discover and run AI agents that use tools, automate workflows and deliver results.

Planning docs (architecture, database schema, roadmap, costs): [docs/](docs/README.md).

## Repository layout

```
apps/api   FastAPI backend (Python 3.12, uv, SQLAlchemy, Alembic)
apps/web   Next.js frontend (TypeScript, Tailwind)
infra      Docker Compose for the full stack
docs       Planning documents
```

## Run everything with Docker

```bash
docker compose -f infra/docker-compose.yml up --build
```

Then open http://localhost:3000. The page shows "API connected" when the frontend, backend and database are all talking. API docs: http://localhost:8000/api/docs.

## Run for development (hot reload)

Prerequisites: Docker, [uv](https://docs.astral.sh/uv/), Node.js 22.

```bash
# 1. Database only
docker compose -f infra/docker-compose.yml up -d db

# 2. Backend  (http://localhost:8000)
cd apps/api
cp .env.example .env
uv sync
uv run alembic upgrade head
uv run uvicorn app.main:app --reload

# 3. Frontend (http://localhost:3000), in another terminal
cd apps/web
npm install
npm run dev
```

The frontend proxies `/api/*` to the backend, so the browser only ever talks to one origin.

## AI models

Out of the box Wasl uses a **free built-in test model**: no key, no cost. It streams sample
replies so you can try every screen. Open **Try AI** in the dashboard sidebar to chat with it.

To get real answers, put a key in `infra/.env` (never in code or chat) and restart:

```bash
ANTHROPIC_API_KEY=sk-ant-...   # Claude Haiku / Sonnet / Opus
OPENAI_API_KEY=sk-...          # GPT-5.4 mini / nano
```

Models with a key appear in the model picker automatically. Every call is logged to
`usage_events` with its tokens and cost in US dollars.

## Checks (same as CI)

```bash
cd apps/api && uv run ruff check . && uv run ruff format --check . && uv run mypy app && uv run pytest
cd apps/web && npm run lint && npm run typecheck && npm test && npm run build
cd apps/web && npm run e2e   # end-to-end, needs the stack running on :3000
```

In development, emails (verification, password reset) are not sent: the API logs them, links included.

## Rules of the road

- Never put API keys or secrets in frontend code or in git. Use `.env` files (ignored) and see the `.env.example` files.
- One milestone per pull request, with tests. CI must be green before merging.
