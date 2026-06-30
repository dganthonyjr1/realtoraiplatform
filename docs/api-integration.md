# API Integration Notes

## GHL auth

```
GHL_BASE_URL=https://services.leadconnectorhq.com
GHL_API_VERSION=2021-07-28          # confirm current version in GHL docs
```

Token resolution order in `integrations/ghl/client.ts`:
1. If the location has an OAuth access token in `GhlLocation`, use it (refresh if expiring).
2. Else fall back to `GHL_PRIVATE_INTEGRATION_TOKEN` (single-tenant dev).

## Webhook verification

GHL signs webhooks. `routes/webhooks.ts` registers a raw-body parser so the exact bytes
are available, and `integrations/ghl/webhooks.ts::verifyGhlSignature` computes
HMAC-SHA256 over those bytes and compares constant-time (length-safe). Never trust an
unverified payload in production.

## Idempotency

Every webhook is upserted into `GhlEvent` keyed by its event id. If the row already
exists, the event is dropped before enqueueing — so GHL re-deliveries are safe.

## Outbound rate limiting

All outbound GHL calls go through `ghlClient.request()`, which retries with exponential
backoff and honors `Retry-After` on `429`. BullMQ jobs additionally set `attempts` +
`backoff` so a transient GHL outage doesn't drop work.

## AI generation

All Claude calls go through `ai/provider.ts`. The default provider targets
`claude-sonnet-5`; swap `AiProvider` for `MockAiProvider` in tests. Model id, token
limits and prompt templates live in `ai/` so changes are made in one place.

## Internal (dashboard) API

`routes/internal.ts` exposes read-only, location-scoped analytics:
`GET /api/dashboard/summary`, `/leads`, `/response-time`, `/conversion`, `/revenue`,
`/reviews`, and content-studio generation endpoints. Authenticated with
`DASHBOARD_API_KEY` (bearer) + a `locationId` query param.
