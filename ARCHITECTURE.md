# Architecture

## Mental model

GHL is the **CRM / automation engine and system of record**. This platform is a
**satellite service** that:

1. Listens to GHL webhooks (new contact, inbound message, opportunity stage change,
   appointment, call).
2. Does the "smart" work GHL can't (LLM generation, voice qualification, analytics).
3. Writes results back into GHL via the API (send a message, book an appointment, move a
   pipeline stage, set a custom field, draft a social post).

It does **not** replace GHL's contact DB, pipelines or calendar — it reads and writes
them so GHL stays the single source of truth the agent sees.

## High-level flow

```
   Lead sources (Zillow / Realtor.com / FB / website / open house QR / call)
                                  │
                                  ▼  (native GHL connectors, forms, Lead Connector)
                        ┌───────────────────────┐
                        │     GoHighLevel        │  Contacts · Pipelines · Calendars
                        │  (system of record)    │  Conversations · Social · Reviews
                        └─────┬──────────────▲───┘
                  webhook out │              │ API calls in
                              ▼              │
   ┌──────────────────────────────────────────────────────────────┐
   │  SIA Platform — packages/api (Fastify)                         │
   │                                                                │
   │  routes/webhooks ──verify(raw HMAC)──dedupe(ghl_events)──┐     │
   │  routes/voice    ──voice provider events────────────────┤     │
   │  routes/oauth    ──install + token refresh──────────────┤     │
   │                                                          ▼     │
   │                                              BullMQ queues (Redis)
   │                                                          │     │
   │   (separate process) jobs/worker  ◀──────────────────────┘     │
   │      └─ services/*  ──Claude (ai/*)──▶ writes back to GHL       │
   │            lead-response · receptionist · content-studio        │
   │            reputation · referral-engine · reporting             │
   │                          │                                      │
   │                          ▼  Postgres (Prisma)                   │
   │   ghl_events · ai_interactions · content_assets · transactions  │
   │   reviews · referral_campaigns · jobs_log                       │
   └──────────────────────────────┬───────────────────────────────┘
                                   │ routes/internal (read API)
                                   ▼
                        ┌───────────────────────┐
                        │  Realtor Dashboard     │  packages/dashboard (Next.js)
                        └───────────────────────┘
```

## Why two processes

The **API process** (`src/index.ts`) only ingests webhooks/HTTP and enqueues jobs, so it
acks GHL in milliseconds and never times out while an LLM call is in flight. The
**worker process** (`src/jobs/worker.ts`) consumes the queues and does the slow AI/GHL
work with retries. The **scheduler** (`src/jobs/scheduler.ts`) registers repeatable jobs
(referral campaigns, scheduled market reports). All three share the same code and DB.

## Core integration points (GHL API v2)

| Capability | GHL objects | Direction |
|---|---|---|
| AI Lead Response | Contacts, Conversations | webhook in → message out |
| AI Receptionist | Calendars, Contacts, Opportunities | call event in → appointment out |
| Content Studio | Social Planner, Email, Custom Values | content out (as drafts) |
| Reputation | Reviews, Conversations | trigger out, monitor in |
| Referral Engine | Contacts (anniversary/birthday fields) | scheduled job → campaign |
| Reporting | Opportunities, Conversations, Reviews (read) | aggregated read → Postgres → UI |

## Data model (Postgres / Prisma)

- `GhlLocation` — one row per connected sub-account; OAuth/PIT tokens **encrypted at rest**.
- `GhlEvent` — raw webhook log; `eventId` unique → idempotency + replay + audit.
- `AiInteraction` — every AI message/call with latency + outcome (powers speed-to-lead).
- `ContentAsset` — Content Studio output with approval status.
- `Transaction` — local mirror of deal milestones + sale amount (revenue reporting).
- `Review` — mirrored reviews for monitoring + reputation analytics.
- `ReferralCampaign` — scheduled lifecycle touches (anniversary/birthday/value).
- `JobsLog` — background job execution history (observability).

## Key design decisions (and the weaknesses they fix)

- **AI behind an interface** (`ai/provider.ts`): real Anthropic client in prod, mock in
  tests. Fixes the original invalid hardcoded model id and makes the whole pipeline
  testable without network.
- **Raw-body signature verification** (`integrations/ghl/webhooks.ts`): Fastify captures
  the raw payload via a content-type parser; HMAC is computed over those exact bytes and
  compared with a length-safe constant-time compare. The original `JSON.stringify(body)`
  approach could never match GHL's signature.
- **Idempotent ingestion**: every webhook is upserted into `GhlEvent` by `eventId`;
  duplicates are dropped before enqueueing.
- **Token encryption + refresh** (`integrations/ghl/tokens.ts`): AES-256-GCM at rest,
  automatic refresh when an access token is near expiry.
- **Centralized GHL client** (`integrations/ghl/client.ts`): retry with exponential
  backoff, `429 Retry-After` handling, per-location token resolution.

## Multi-tenancy

Every service is location-scoped. A `locationId` flows from the webhook → job payload →
service → GHL client (which loads that location's token) and into every DB row. There is
no global mutable tenant state, so onboarding agent #2 needs no retrofit.

## Open / pluggable decisions

- **Voice vendor** for the receptionist: the `routes/voice.ts` handler is provider-shaped
  (Vapi/Bland/Twilio) — pick one in `docs/voice-provider.md`.
- **IDX/MLS** ingestion is out of scope for v1 (depends on the agent's MLS); the schema
  and content studio are ready to consume it when added.
