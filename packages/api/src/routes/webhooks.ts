import type { FastifyInstance, FastifyRequest } from "fastify";
import { getConfig } from "../config/env.js";
import { verifyGhlSignature } from "../integrations/ghl/webhooks.js";
import { ingestWebhook } from "../services/ingest/index.js";

export function registerWebhookRoutes(app: FastifyInstance): void {
  app.post("/webhooks/ghl", async (request: FastifyRequest, reply) => {
    const rawBody = (request as unknown as { rawBody?: Buffer }).rawBody ?? Buffer.from("");
    const signature =
      (request.headers["x-ghl-signature"] as string | undefined) ??
      (request.headers["x-wh-signature"] as string | undefined);

    const secret = getConfig().GHL_WEBHOOK_SIGNING_SECRET;
    // Only enforce signatures when a secret is configured (lets you run locally
    // without one, but never skips verification in a configured environment).
    if (secret && !verifyGhlSignature(rawBody, signature, secret)) {
      request.log.warn("Rejected GHL webhook: invalid signature");
      return reply.code(401).send({ error: "invalid signature" });
    }

    // Ack fast; the heavy work happens async in the worker.
    const result = await ingestWebhook((request.body as Record<string, unknown>) ?? {});
    return reply.code(200).send({ received: true, ...result });
  });
}
