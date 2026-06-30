import crypto from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { getConfig } from "../config/env.js";
import { handleVoiceEvent, type VoiceEvent } from "../services/receptionist/index.js";

/**
 * Webhook from the voice provider (Vapi/Bland/Twilio). Booking responses must be
 * synchronous so the assistant can speak the result, so we handle it inline.
 */
export function registerVoiceRoutes(app: FastifyInstance): void {
  app.post("/webhooks/voice", async (request: FastifyRequest, reply) => {
    const secret = getConfig().VOICE_WEBHOOK_SIGNING_SECRET;
    if (secret) {
      const raw = (request as unknown as { rawBody?: Buffer }).rawBody ?? Buffer.from("");
      const sig = request.headers["x-vapi-signature"] as string | undefined;
      const expected = crypto.createHmac("sha256", secret).update(raw).digest("hex");
      const ok =
        !!sig &&
        sig.length === expected.length &&
        crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
      if (!ok) return reply.code(401).send({ error: "invalid signature" });
    }

    const event = request.body as VoiceEvent;
    if (!event?.type || !event.locationId) {
      return reply.code(400).send({ error: "missing type or locationId" });
    }

    try {
      const result = await handleVoiceEvent(event);
      return reply.code(200).send(result);
    } catch (err) {
      request.log.error({ err }, "voice event handling failed");
      return reply.code(500).send({ error: "voice_handler_failed" });
    }
  });
}
