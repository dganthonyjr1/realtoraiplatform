import type { FastifyInstance } from "fastify";
import { getConfig } from "../config/env.js";
import { requestOAuthTokens, saveOAuthTokens } from "../integrations/ghl/tokens.js";

/**
 * GHL Marketplace App OAuth install flow.
 *  - GET /integrations/ghl/oauth/install   → redirect the agent to GHL consent
 *  - GET /integrations/ghl/oauth/callback  → exchange code, store encrypted tokens
 */
export function registerOAuthRoutes(app: FastifyInstance): void {
  app.get("/integrations/ghl/oauth/install", async (_request, reply) => {
    const cfg = getConfig();
    if (!cfg.GHL_OAUTH_CLIENT_ID) {
      return reply.code(500).send({ error: "OAuth client id not configured" });
    }
    const url = new URL(`${cfg.GHL_BASE_URL}/oauth/chooselocation`);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("client_id", cfg.GHL_OAUTH_CLIENT_ID);
    url.searchParams.set("redirect_uri", cfg.GHL_OAUTH_REDIRECT_URI);
    url.searchParams.set(
      "scope",
      [
        "contacts.readonly",
        "contacts.write",
        "conversations.readonly",
        "conversations/message.write",
        "opportunities.readonly",
        "opportunities.write",
        "calendars.readonly",
        "calendars/events.write",
        "locations.readonly",
        "socialplanner/post.write",
      ].join(" "),
    );
    return reply.redirect(url.toString());
  });

  app.get("/integrations/ghl/oauth/callback", async (request, reply) => {
    const { code } = request.query as { code?: string };
    if (!code) return reply.code(400).send({ error: "missing code" });

    try {
      const tokens = await requestOAuthTokens({ grantType: "authorization_code", code });
      const locationId = await saveOAuthTokens(tokens);
      return reply.send({ status: "connected", locationId });
    } catch (err) {
      request.log.error({ err }, "OAuth callback failed");
      return reply.code(500).send({ error: "oauth_exchange_failed" });
    }
  });
}
