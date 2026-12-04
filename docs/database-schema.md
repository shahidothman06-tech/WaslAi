# Wasl AI: Database schema

_PostgreSQL 16 + pgvector. Managed with SQLAlchemy 2.0 models and Alembic migrations. Status: proposal._

Conventions: UUID primary keys (`gen_random_uuid()`), `timestamptz` everywhere, `created_at`/`updated_at` on mutable tables, snake_case names, and **every tenant-owned row carries `workspace_id`**. Tables are introduced in the phase where they're first needed, so early migrations stay small.

## Entity overview

```
users ─┬─< workspace_members >─ workspaces ─┬─< agents ─┬─< agent_tools >── tools
       │                                    │           ├─< agent_knowledge_bases >─┐
       ├─< sessions                         │           └─< conversations ─< messages
       │                                    │                                └─< tool_calls
       │                                    ├─< knowledge_bases ─< documents ─< document_chunks
       │                                    ├─< workflows ─< workflow_runs
       │                                    ├─< integrations
       │                                    ├─< usage_events
       │                                    └─< activity_log
agent_templates (marketplace catalogue, global)      plans (global)
```

## Phase 1: identity and workspaces

```sql
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS vector;   -- enabled now, used in Phase 3

CREATE TYPE workspace_role AS ENUM ('owner', 'admin', 'member', 'viewer');

CREATE TABLE users (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email             citext NOT NULL UNIQUE,
  password_hash     text,                       -- null for OAuth-only users later
  full_name         text NOT NULL,
  locale            text NOT NULL DEFAULT 'ar' CHECK (locale IN ('ar', 'en')),
  theme             text NOT NULL DEFAULT 'system' CHECK (theme IN ('light', 'dark', 'system')),
  email_verified_at timestamptz,
  is_platform_admin boolean NOT NULL DEFAULT false,
  failed_logins     int NOT NULL DEFAULT 0,
  locked_until      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash   bytea NOT NULL UNIQUE,          -- sha256 of the cookie value
  expires_at   timestamptz NOT NULL,
  ip           inet,
  user_agent   text,
  created_at   timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON sessions (user_id);

CREATE TABLE auth_tokens (                       -- email verification, password reset
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose     text NOT NULL CHECK (purpose IN ('verify_email', 'reset_password')),
  token_hash  bytea NOT NULL UNIQUE,
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz
);

CREATE TABLE plans (
  id          text PRIMARY KEY,                  -- 'free', 'pro', 'business', 'enterprise'
  name_en     text NOT NULL,
  name_ar     text NOT NULL,
  limits      jsonb NOT NULL                     -- {"max_agents":3,"monthly_messages":200,"models":[...],"kb_mb":20}
);

CREATE TABLE workspaces (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name        text NOT NULL,
  slug        text NOT NULL UNIQUE,
  plan_id     text NOT NULL DEFAULT 'free' REFERENCES plans(id),
  settings    jsonb NOT NULL DEFAULT '{}',       -- default model, approval policy overrides
  created_by  uuid NOT NULL REFERENCES users(id),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE workspace_members (
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role         workspace_role NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (workspace_id, user_id)
);
CREATE INDEX ON workspace_members (user_id);

CREATE TABLE activity_log (
  id            bigserial PRIMARY KEY,
  workspace_id  uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action        text NOT NULL,                   -- 'agent.created', 'tool_call.approved', ...
  entity_type   text,
  entity_id     uuid,
  metadata      jsonb NOT NULL DEFAULT '{}',
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON activity_log (workspace_id, created_at DESC);
```

Every new user gets a personal workspace where they are `owner`. Team workspaces (Business plan) reuse the same tables.

## Phase 2: agents, conversations, tools, usage

```sql
CREATE TYPE agent_status     AS ENUM ('draft', 'published', 'archived');
CREATE TYPE message_role     AS ENUM ('user', 'assistant', 'tool', 'system');
CREATE TYPE tool_risk        AS ENUM ('read', 'draft', 'external');
CREATE TYPE tool_call_status AS ENUM ('pending_approval', 'approved', 'rejected',
                                      'running', 'succeeded', 'failed');

CREATE TABLE agent_templates (                   -- marketplace catalogue (global, curated)
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug           text NOT NULL UNIQUE,           -- 'marketing-agent'
  category       text NOT NULL,                  -- 'marketing', 'sales', 'support', ...
  name_en        text NOT NULL,
  name_ar        text NOT NULL,
  description_en text NOT NULL,
  description_ar text NOT NULL,
  icon           text,
  instructions   text NOT NULL,
  personality    text,
  default_tools  text[] NOT NULL DEFAULT '{}',   -- tool keys
  default_model  text NOT NULL,                  -- 'anthropic:claude-haiku-5-5'
  is_featured    boolean NOT NULL DEFAULT false,
  is_published   boolean NOT NULL DEFAULT true,
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE agents (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id  uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  template_id   uuid REFERENCES agent_templates(id) ON DELETE SET NULL,
  created_by    uuid NOT NULL REFERENCES users(id),
  name          text NOT NULL,
  description   text,
  avatar        text,
  personality   text,                            -- tone and style
  objectives    text[] NOT NULL DEFAULT '{}',    -- responsibilities / goals
  instructions  text NOT NULL,                   -- the core system prompt
  model         text NOT NULL,                   -- 'provider:model' from the registry
  settings      jsonb NOT NULL DEFAULT '{}',     -- effort, max_tokens, language preference
  status        agent_status NOT NULL DEFAULT 'draft',
  version       int NOT NULL DEFAULT 1,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON agents (workspace_id, status);

CREATE TABLE tools (                             -- registry of available tools
  key          text PRIMARY KEY,                 -- 'web_fetch', 'send_email', 'n8n_trigger'
  name_en      text NOT NULL,
  name_ar      text NOT NULL,
  description  text NOT NULL,
  risk         tool_risk NOT NULL,
  input_schema jsonb NOT NULL,
  requires_integration text                      -- e.g. 'gmail'; null for built-ins
);

CREATE TABLE agent_tools (
  agent_id          uuid NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  tool_key          text NOT NULL REFERENCES tools(key),
  config            jsonb NOT NULL DEFAULT '{}',
  require_approval  boolean,                     -- null = use risk default; can only tighten
  PRIMARY KEY (agent_id, tool_key)
);

CREATE TABLE conversations (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id  uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  agent_id      uuid NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  user_id       uuid NOT NULL REFERENCES users(id),
  title         text,
  is_test       boolean NOT NULL DEFAULT false,  -- builder "test" chats
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON conversations (workspace_id, user_id, updated_at DESC);

CREATE TABLE messages (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id  uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  role             message_role NOT NULL,
  content          jsonb NOT NULL,               -- normalized blocks: text, tool_use, tool_result, citations
  model            text,
  input_tokens     int,
  output_tokens    int,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON messages (conversation_id, created_at);

CREATE TABLE tool_calls (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id     uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  conversation_id  uuid REFERENCES conversations(id) ON DELETE CASCADE,
  workflow_run_id  uuid,                         -- FK added in Phase 4
  message_id       uuid REFERENCES messages(id) ON DELETE SET NULL,
  tool_key         text NOT NULL REFERENCES tools(key),
  input            jsonb NOT NULL,
  output           jsonb,
  status           tool_call_status NOT NULL,
  error            text,
  decided_by       uuid REFERENCES users(id),
  decided_at       timestamptz,
  created_at       timestamptz NOT NULL DEFAULT now(),
  finished_at      timestamptz
);
CREATE INDEX ON tool_calls (workspace_id, status);

CREATE TABLE usage_events (
  id                bigserial PRIMARY KEY,
  workspace_id      uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id           uuid REFERENCES users(id) ON DELETE SET NULL,
  agent_id          uuid REFERENCES agents(id) ON DELETE SET NULL,
  conversation_id   uuid REFERENCES conversations(id) ON DELETE SET NULL,
  kind              text NOT NULL,               -- 'chat', 'embedding', 'web_search'
  provider          text NOT NULL,
  model             text NOT NULL,
  input_tokens      int NOT NULL DEFAULT 0,
  output_tokens     int NOT NULL DEFAULT 0,
  cached_tokens     int NOT NULL DEFAULT 0,
  cost_usd          numeric(12, 6) NOT NULL,
  latency_ms        int,
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON usage_events (workspace_id, created_at);
```

LangGraph's Postgres checkpointer creates its own tables (`checkpoints`, `checkpoint_writes`, ...) in a separate `langgraph` schema.

## Phase 3: knowledge base

```sql
CREATE TYPE document_status AS ENUM ('uploaded', 'processing', 'ready', 'failed');

CREATE TABLE knowledge_bases (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id    uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name            text NOT NULL,
  description     text,
  embedding_model text NOT NULL,                 -- 'openai:text-embedding-3-small'
  embedding_dim   int NOT NULL,                  -- 1536
  created_by      uuid NOT NULL REFERENCES users(id),
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE documents (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id      uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  knowledge_base_id uuid NOT NULL REFERENCES knowledge_bases(id) ON DELETE CASCADE,
  filename          text NOT NULL,
  mime_type         text NOT NULL,
  size_bytes        bigint NOT NULL,
  storage_path      text NOT NULL,
  sha256            bytea NOT NULL,
  status            document_status NOT NULL DEFAULT 'uploaded',
  error             text,
  created_by        uuid NOT NULL REFERENCES users(id),
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE document_chunks (
  id                bigserial PRIMARY KEY,
  workspace_id      uuid NOT NULL,
  knowledge_base_id uuid NOT NULL REFERENCES knowledge_bases(id) ON DELETE CASCADE,
  document_id       uuid NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  chunk_index       int NOT NULL,
  content           text NOT NULL,
  token_count       int NOT NULL,
  metadata          jsonb NOT NULL DEFAULT '{}', -- page number, heading
  embedding         vector(1536) NOT NULL,
  tsv               tsvector GENERATED ALWAYS AS (to_tsvector('simple', content)) STORED
);
CREATE INDEX ON document_chunks USING hnsw (embedding vector_cosine_ops);
CREATE INDEX ON document_chunks USING gin (tsv);
CREATE INDEX ON document_chunks (knowledge_base_id);

CREATE TABLE agent_knowledge_bases (
  agent_id          uuid NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  knowledge_base_id uuid NOT NULL REFERENCES knowledge_bases(id) ON DELETE CASCADE,
  PRIMARY KEY (agent_id, knowledge_base_id)
);
```

The `simple` text-search config is used because Postgres has no built-in Arabic stemmer; vector search covers meaning, `simple` covers exact words and names.

## Phase 4: automations and integrations

```sql
CREATE TYPE workflow_trigger AS ENUM ('manual', 'webhook', 'schedule', 'n8n');
CREATE TYPE run_status       AS ENUM ('queued', 'running', 'waiting_approval',
                                      'succeeded', 'failed', 'cancelled');

CREATE TABLE integrations (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id          uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  provider              text NOT NULL,           -- 'gmail', 'google_sheets', 'webhook', 'n8n'
  display_name          text NOT NULL,
  status                text NOT NULL DEFAULT 'active',
  encrypted_credentials bytea,                   -- Fernet/AES-GCM, key from env
  scopes                text[] NOT NULL DEFAULT '{}',
  connected_by          uuid NOT NULL REFERENCES users(id),
  created_at            timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE workflows (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id    uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  name            text NOT NULL,
  description     text,
  trigger         workflow_trigger NOT NULL,
  trigger_config  jsonb NOT NULL DEFAULT '{}',   -- cron, webhook secret hash
  definition      jsonb NOT NULL,                -- ordered steps: agent, condition, action
  n8n_workflow_id text,
  is_active       boolean NOT NULL DEFAULT false,
  created_by      uuid NOT NULL REFERENCES users(id),
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE workflow_runs (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  workflow_id  uuid NOT NULL REFERENCES workflows(id) ON DELETE CASCADE,
  status       run_status NOT NULL DEFAULT 'queued',
  input        jsonb,
  output       jsonb,
  error        text,
  started_at   timestamptz,
  finished_at  timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON workflow_runs (workflow_id, created_at DESC);

ALTER TABLE tool_calls
  ADD CONSTRAINT tool_calls_workflow_run_fk
  FOREIGN KEY (workflow_run_id) REFERENCES workflow_runs(id) ON DELETE CASCADE;

CREATE TABLE jobs (                              -- simple background queue
  id          bigserial PRIMARY KEY,
  kind        text NOT NULL,                     -- 'ingest_document', 'run_workflow'
  payload     jsonb NOT NULL,
  status      text NOT NULL DEFAULT 'queued',
  attempts    int NOT NULL DEFAULT 0,
  run_after   timestamptz NOT NULL DEFAULT now(),
  last_error  text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON jobs (status, run_after);        -- worker uses SELECT ... FOR UPDATE SKIP LOCKED
```

## Phase 5: subscriptions (no billing provider yet)

```sql
CREATE TABLE subscriptions (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id       uuid NOT NULL UNIQUE REFERENCES workspaces(id) ON DELETE CASCADE,
  plan_id            text NOT NULL REFERENCES plans(id),
  status             text NOT NULL,              -- 'trialing', 'active', 'past_due', 'cancelled'
  current_period_end timestamptz,
  provider           text,                       -- 'moyasar' | 'tap' | 'stripe' (later)
  provider_ref       text,
  created_at         timestamptz NOT NULL DEFAULT now()
);
```

Monthly usage is computed from `usage_events` (a materialized daily rollup can be added when the table grows).
