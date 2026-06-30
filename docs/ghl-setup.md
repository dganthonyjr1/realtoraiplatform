# GoHighLevel Setup

A lot of the product is **native GHL configuration**, not custom code. Build these once as
a reusable **GHL Snapshot** so every new realtor sub-account starts pre-built.

## Configure natively in GHL (no code)

- **Buyer/Seller pipelines** — stages, nurture sequences, task templates
- **Appointment reminders** — Calendar + Workflow reminders
- **Email/SMS nurture sequences** — this app triggers them at the right time via API;
  GHL Workflows do the actual sending
- **Funnels/landing pages** — IDX pages, seller valuation pages, open-house forms

## Connect this app (one of two auth modes)

### Single-tenant dev — Private Integration Token
Fastest path. In the sub-account: Settings → Private Integrations → create a token with
the scopes below, put it in `GHL_PRIVATE_INTEGRATION_TOKEN`.

### Multi-tenant — Marketplace App (OAuth)
1. GHL Marketplace → create app → get Client ID / Secret.
2. Redirect URI: `https://<your-domain>/integrations/ghl/oauth/callback`.
3. Put `GHL_OAUTH_CLIENT_ID` / `GHL_OAUTH_CLIENT_SECRET` in `.env`.
4. Install the app on a sub-account → this app exchanges the code, stores
   **encrypted** access/refresh tokens in `GhlLocation`, and refreshes automatically.

## Scopes (request only what each phase uses)

```
contacts.readonly  contacts.write
conversations.readonly  conversations/message.write
opportunities.readonly  opportunities.write
calendars.readonly  calendars/events.write
locations.readonly
socialplanner/post.write     # content studio
reviews.readonly             # reputation
```

## Webhooks

Point GHL webhooks at `https://<your-domain>/webhooks/ghl` and subscribe to:
`ContactCreate`, `InboundMessage`, `OpportunityStatusUpdate`, `AppointmentCreate`,
`LCReviewReceived` (names vary by API version — confirm at
https://highlevel.stoplight.io).

Set `GHL_WEBHOOK_SIGNING_SECRET` to the secret GHL signs payloads with. The receiver
verifies the **raw** body and rejects anything that doesn't match.

## Notes

- GHL uses **location-level** tokens after OAuth — stored/refreshed per `GhlLocation`.
- Webhooks may be delivered more than once — handlers are idempotent via `GhlEvent.eventId`.
- Confirm per-location rate limits before scaling; the client already backs off on 429.
