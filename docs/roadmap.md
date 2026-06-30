# Roadmap & Status

Legend: ✅ implemented · 🟡 partial / pluggable · ⬜ planned

## Phase 0 — Foundation ✅
- ✅ zod-validated config (`config/env.ts`)
- ✅ Prisma schema + migration-ready models
- ✅ Encrypted token storage (AES-256-GCM)
- ✅ OAuth install + token refresh (`routes/oauth.ts`, `integrations/ghl/tokens.ts`)
- ✅ Generic authenticated GHL client with retry/backoff + 429 handling
- ✅ Raw-body webhook receiver + signature verification + idempotent dedupe
- ✅ BullMQ queues, worker process, repeatable-job scheduler

## Phase 1 — AI Lead Response ✅ (flagship)
- ✅ `ContactCreate` / `InboundMessage` → enqueue → handler
- ✅ Pulls contact + recent conversation context
- ✅ Single Claude call that detects language and drafts a non-templated reply
- ✅ Sends via GHL Conversations (SMS if phone present, else Email)
- ✅ Persists to `ai_interactions` with end-to-end latency + outcome
- ✅ Speed-to-lead target enforced and surfaced on the dashboard

## Phase 2 — AI Receptionist 🟡
- ✅ Voice-provider webhook (`routes/voice.ts`): call started / function-call / ended
- ✅ Qualification → book onto GHL calendar → create opportunity → log interaction
- 🟡 Vendor choice (Vapi/Bland/Twilio) is pluggable — wire one set of creds in `.env`

## Phase 3 — Content Studio ✅
- ✅ Listing description, market report, social post, email campaign generators
- ✅ Output stored in `content_assets` as drafts, pushable to GHL Social Planner / Email
- ✅ HTTP endpoints for the dashboard to request generation

## Phase 4 — Reputation ✅
- ✅ Post-close review-request trigger (from transaction milestone)
- ✅ Review ingestion + sentiment classification + negative-review alerting
- ✅ Reviews mirrored to `reviews` for dashboard reputation analytics

## Phase 5 — Referral Engine ✅
- ✅ Scheduled lifecycle campaigns (home anniversary / birthday / quarterly value)
- ✅ Daily scheduler scans contacts and enqueues due touches

## Phase 6 — Reporting & Dashboard ✅
- ✅ Internal read API (summary, leads, response-time, conversion, revenue, reviews)
- ✅ Next.js dashboard consuming it

## Out of scope for v1 (documented, schema-ready) ⬜
- ⬜ IDX/MLS listing ingestion (depends on each agent's MLS data source)
- ⬜ Direct social posting (we draft into GHL Social Planner; GHL does the posting)

## Cross-cutting ✅
- ✅ Multi-tenant isolation (location-scoped everywhere)
- ✅ Retry/backoff + rate-limit handling on outbound GHL calls
- ✅ Structured logging (pino) + `jobs_log` execution history
- ✅ Vitest test suite + GitHub Actions CI
