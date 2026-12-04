# Wasl AI: Infrastructure and API costs

_Prices checked December 2026. They change often; re-check before committing to a service. All figures in USD._

## 1. Model API prices (per 1 million tokens)

| Provider | Model | Input | Output | Good for |
|---|---|---|---|---|
| Anthropic | Claude Haiku 5.5 | $0.10 | $0.50 | Free plan, classification, titles, routing (prompts up to 100K tokens) |
| Anthropic | Claude Sonnet 5.5 | $2.00 | $10.00 | Default for paid agents, tool use |
| Anthropic | Claude Opus 5.5 | $4.00 | $20.00 | Hardest tasks, research reports |
| OpenAI | gpt-5.4-nano | $0.20 | $1.25 | Cheap fallback |
| OpenAI | gpt-5.4-mini | $0.75 | $4.50 | Mid-tier fallback |
| OpenAI | text-embedding-3-small | $0.02 | — | Knowledge base embeddings |

Sources: Anthropic model pricing (Claude API docs), [OpenAI pricing](https://developers.openai.com/api/docs/pricing).

Extra levers that cut cost: prompt caching (cached input is billed far below normal input on Claude), the Batch API (50% off for non-urgent jobs such as report generation), and keeping system prompts and conversation history short.

### Cost per chat message (estimate)

Assumes ~3,000 input tokens (instructions + history) and ~600 output tokens per reply. Agent turns with tool calls are often 2–3× this.

| Model | Per message | 1,000 messages |
|---|---|---|
| Claude Haiku 5.5 | ≈ $0.0006 | ≈ $0.60 |
| gpt-5.4-mini | ≈ $0.005 | ≈ $5 |
| Claude Sonnet 5.5 | ≈ $0.012 | ≈ $12 |
| Claude Opus 5.5 | ≈ $0.024 | ≈ $24 |

Embedding a 50-page document (~30,000 tokens) costs well under $0.01.

Web search, if the Research Agent uses a provider's built-in search tool, is billed separately per search (roughly $10 per 1,000 searches on Claude); fetching a known URL ourselves is free.

## 2. Infrastructure

| Item | Option | Monthly cost | When |
|---|---|---|---|
| Local development | Docker Compose on your machine | $0 | Phase 1 onward |
| Server | 1 VPS, 2 vCPU / 4 GB (e.g. Hetzner CPX22 ≈ €20 ≈ $22, DigitalOcean 4 GB ≈ $24) | $20–25 | From milestone 2.6 |
| Database | Postgres + pgvector on the same VPS | $0 extra | — |
| Managed DB (alternative) | Neon free tier: 1 GB storage, 100 compute-hours/month, pgvector included; paid is usage-based (≈ $15/mo for a small DB) | $0–15 | Only if we want managed backups |
| n8n | Self-hosted community edition on the VPS | $0 | Phase 4 |
| HTTPS | Caddy + Let's Encrypt | $0 | — |
| Backups | Nightly `pg_dump` to cheap object storage or provider snapshots | $1–5 | From 2.6 |
| Domain | `.com` (~$10–15/yr); `.sa` costs more and needs local registration | ~$1–5 | Before 2.6 |
| Transactional email | Free tier of an email API (verification and reset emails) | $0 | 1.4 (dev uses console) |
| CI | GitHub Actions free minutes | $0 | 1.1 |
| Error monitoring | Free tier of an error tracker, or just logs | $0 | Optional |

Sources: [Neon pricing](https://neon.com/pricing), [VPS price tracker, Aug 2026](https://findstack.com/resources/vps-price-tracker). Hetzner raised prices in 2026, and its smallest shared plans are often out of stock.

## 3. Budget plan (first ~6 months)

| Phase | Duration | Infra | Model usage (dev + testing) | Subtotal |
|---|---|---|---|---|
| 1 Foundation | ~1 month | $0 | $0 | **$0** |
| 2 Agents | ~1.25 months | $25 (VPS from the end) + $15 domain | $30–60 | **$70–100** |
| 3 Knowledge + marketplace | ~1 month | $25 | $20–40 | **$45–65** |
| 4 Automation | ~1.25 months | $30 | $30–50 | **$60–80** |
| 5 Launch | ~1 month | $30 | $30–50 (+ beta users) | **$60–80** |
| **Total** | **~5.5 months** | | | **≈ $235–325** |

That leaves roughly $650+ of the $1,000 budget as a buffer for beta-user usage, a larger server, a payment provider's setup, or legal review of the privacy policy.

### Beta usage scenario

50 beta users × 100 messages each per month = 5,000 messages:
- on Claude Haiku 5.5: ≈ $3–9 / month
- on Claude Sonnet 5.5: ≈ $60–150 / month

So the Free plan should run on Haiku-class models with a monthly message cap, and Sonnet/Opus should be reserved for paid plans or capped trials.

## 4. Cost guardrails built into the product

- Per-workspace monthly caps enforced before each model call (Phase 2 logs, Phase 5 enforces; a global hard cap exists from Phase 2).
- A platform-wide daily spend alarm on the provider dashboards (free to set up).
- Max tool iterations and max tokens per agent run.
- Tests use a fake provider; no real API calls in CI.

## 5. Things that need your approval before any spend

- Creating Anthropic and OpenAI API accounts and adding credit (needed at milestone 2.1; $20–50 each is plenty to start).
- Renting the VPS and buying the domain (milestone 2.6).
- Choosing an email provider for production.
- Any paid tier of anything.
