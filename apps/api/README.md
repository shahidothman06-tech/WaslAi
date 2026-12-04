# Wasl AI API

FastAPI backend. See the repository root README for how to run the full stack.

```bash
uv sync                                   # install
uv run alembic upgrade head               # migrate (needs DATABASE_URL)
uv run uvicorn app.main:app --reload      # http://localhost:8000/api/health
uv run pytest                             # tests (needs a Postgres with pgvector)
uv run ruff check . && uv run ruff format --check . && uv run mypy app
```
