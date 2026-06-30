import Fastify, { type FastifyInstance } from "fastify";
import { getConfig } from "./config/env.js";
import { registerWebhookRoutes } from "./routes/webhooks.js";
import { registerVoiceRoutes } from "./routes/voice.js";
import { registerOAuthRoutes } from "./routes/oauth.js";
import { registerInternalRoutes } from "./routes/internal.js";

/**
 * Builds the Fastify app. Exported so tests can spin it up with `app.inject()`
 * without binding a port.
 */
export function buildServer(): FastifyInstance {
  const app = Fastify({ logger: { level: getConfig().LOG_LEVEL } });

  // Capture the RAW request bytes for signature verification, while still
  // exposing a parsed body. JSON.stringify(parsedBody) would NOT match the
  // bytes GHL signed, so we keep the originals.
  app.addContentTypeParser(
    "application/json",
    { parseAs: "buffer" },
    (req, body: Buffer, done) => {
      (req as unknown as { rawBody?: Buffer }).rawBody = body;
      try {
        done(null, body.length ? JSON.parse(body.toString("utf8")) : {});
      } catch (err) {
        done(err as Error, undefined);
      }
    },
  );

  registerWebhookRoutes(app); // FROM GoHighLevel
  registerVoiceRoutes(app); // FROM the voice provider (receptionist)
  registerOAuthRoutes(app); // app install flow
  registerInternalRoutes(app); // consumed by the dashboard

  app.get("/healthz", async () => ({ status: "ok" }));

  return app;
}
