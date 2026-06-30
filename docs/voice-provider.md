# AI Receptionist — Voice Provider

The receptionist is provider-shaped so you can pick one vendor without touching service
logic. The webhook is `POST /webhooks/voice` (`routes/voice.ts`).

## Recommended: Vapi or Bland

Both let you define an assistant with a system prompt, a voice, and **tool/function
calls**, then POST events to your webhook. Map their events to ours:

| Our event (`type`) | Meaning | What we do |
|---|---|---|
| `call.started` | inbound call connected | look up / create contact by phone |
| `function.book_appointment` | assistant decided to book | check GHL free slots, book, create opportunity |
| `function.qualify` | assistant captured buyer/seller intent | tag contact, set custom fields |
| `call.ended` | call finished | log `ai_interactions` (duration, outcome, transcript summary) |

Configure the assistant prompt from `ai/prompts.ts::receptionistSystemPrompt` so the
voice persona matches the SMS persona.

## Twilio + Claude + TTS (DIY)

If you'd rather own the stack: Twilio Voice → media stream → STT → `ai/provider.ts` →
TTS. More work, more control. Same webhook contract: translate Twilio events into the
`type`s above.

## Env

```
VOICE_AI_PROVIDER=vapi          # vapi | bland | twilio
VOICE_AI_API_KEY=...
VOICE_WEBHOOK_SIGNING_SECRET=... # if the provider signs webhooks
```

The handler verifies the provider signature when a secret is set, books on the GHL
calendar via the same `integrations/ghl/calendars.ts` used elsewhere, and records every
call in `ai_interactions` so receptionist performance shows up on the dashboard next to
SMS/email speed-to-lead.
