# SIA Realtor AI Platform

An AI operating system for real estate agents. It is a **middleware layer on top of
[GoHighLevel](https://www.gohighlevel.com/) (GHL)** — GHL stays the system of record
(contacts, pipelines, calendars, conversations, social planner), and this platform does
the things GHL workflows can't:

- **Speed to lead** — sub-60-second, AI-generated (not templated) replies to new leads
  over SMS/email, in English or Spanish.
- **AI receptionist** — answers/qualifies inbound calls via a voice provider and books
  straight onto the agent's GHL calendar.
- **AI content studio** — listing descriptions, market reports, social posts and email
  campaigns drafted by Claude and pushed to GHL as drafts for approval.
- **Reputation engine** — post-close review requests + negative-review alerting.
- **Referral engine** — home-anniversary / birthday / quarterly-value campaigns on a
  schedule.
- **Realtor dashboard** — speed-to-lead, conversion, revenue and review analytics that
  GHL's native widgets don't surface.

It is **multi-tenant from day one**: one realtor/team = one connected GHL sub-account.

## Why this is more than a scaffold

This started as a skeleton. The weaknesses in that skeleton have been fixed and the
core flows are implemented for real:

| Skeleton weakness | What this repo does instead |
|---|---|
| Invalid model id, no AI abstraction | Real `claude-sonnet-5` calls behind a swappable `AiProvider` (mockable in tests) |
| Webhook signature compared against `JSON.stringify` (never matches), unsafe compare | Verifies the **raw** request body with a length-safe HMAC compare |
| Webhooks not deduped, AI results never stored | Idempotent ingestion keyed on `ghl_events`, every reply logged to `ai_interactions` |
| OAuth unimplemented, tokens in plaintext | Full OAuth install + refresh, tokens **encrypted at rest** (AES-256-GCM) |
| GHL client had no retry / rate-limit handling | Centralized retry + exponential backoff + `429 Retry-After` handling |
| No tests, no dashboard, no CI | Vitest suite, a working Next.js dashboard, and a GitHub Actions pipeline |

## Architecture (one paragraph)

GHL emits webhooks → Fastify ingests, verifies and dedupes them, then enqueues work on
**BullMQ/Redis** so the webhook acks instantly and slow AI/voice work runs in a separate
**worker** process → services call **Claude** and the **GHL API**, write the result back
into GHL, and record analytics in **Postgres (Prisma)** → the **Next.js dashboard** reads
those analytics through the API. Full diagram in [`ARCHITECTURE.md`](./ARCHITECTURE.md).

## Stack

- **Backend:** Node 20+, TypeScript, Fastify, BullMQ (Redis), Prisma (PostgreSQL)
- **AI:** Anthropic Claude (`claude-sonnet-5`) behind a provider interface
- **GHL:** API v2 (OAuth 2.0 marketplace app **or** private-integration token) + webhooks
- **Voice:** pluggable receptionist webhook (Vapi / Bland / Twilio) — see `docs/`
- **Frontend:** Next.js (App Router) + Tailwind
- **Infra:** Docker Compose (Postgres + Redis) locally

## Quick start

```bash
# 1. infra
npm run infra:up                                  # postgres + redis via docker

# 2. backend
cp packages/api/.env.example packages/api/.env    # fill in keys (see below)
npm install
npm run db:migrate --workspace packages/api       # create tables
npm run dev                                        # Fastify API on :3000
npm run dev:worker --workspace packages/api        # BullMQ worker (separate terminal)

# 3. dashboard
cp packages/dashboard/.env.example packages/dashboard/.env.local
npm run dev:dashboard                              # Next.js on :3001
```

You can run and test the backend **without** real GHL/Anthropic credentials — the AI and
GHL layers are injectable and the test suite uses mocks (`npm test`).

### Minimum env to boot

```
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/sia_realtor
REDIS_URL=redis://localhost:6379
ENCRYPTION_KEY=<64 hex chars, run: openssl rand -hex 32>
ANTHROPIC_API_KEY=sk-ant-...
GHL_PRIVATE_INTEGRATION_TOKEN=...        # for single-tenant dev; OAuth for multi-tenant
GHL_WEBHOOK_SIGNING_SECRET=...
```

## Repo layout

```
packages/
  api/                       # Fastify backend + BullMQ worker
    src/
      config/                # zod-validated env
      lib/                   # logger, crypto, prisma, redis
      ai/                    # Claude provider abstraction + prompts
      integrations/ghl/      # GHL API client, token store, webhooks
      services/              # one folder per capability (lead-response, ...)
      jobs/                  # queues, worker, scheduler
      routes/                # webhooks, oauth, voice, internal (dashboard) API
      test/                  # vitest
    prisma/schema.prisma
  dashboard/                 # Next.js realtor dashboard
docs/                        # GHL setup, API integration, roadmap, voice provider
```

## Tests

```bash
npm test                 # vitest (no external services needed)
npm run typecheck        # tsc --noEmit
```

See [`docs/roadmap.md`](./docs/roadmap.md) for what's implemented vs. planned, and
[`docs/ghl-setup.md`](./docs/ghl-setup.md) for what to configure natively inside GHL.
