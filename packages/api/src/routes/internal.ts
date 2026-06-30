import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { z } from "zod";
import { getConfig } from "../config/env.js";
import { generateContent } from "../services/content-studio/index.js";
import type { ContentType } from "../ai/prompts.js";
import {
  getLeads,
  getResponseTimeSeries,
  getRevenue,
  getReviews,
  getSummary,
} from "../services/reporting/index.js";

/**
 * Internal API consumed by the Realtor Dashboard. Read endpoints are
 * location-scoped; auth is a bearer key (DASHBOARD_API_KEY). In production put a
 * real per-user auth layer in front — this guards the service-to-service hop.
 */

function authorize(request: FastifyRequest, reply: FastifyReply): string | null {
  const key = getConfig().DASHBOARD_API_KEY;
  if (key) {
    const header = request.headers.authorization;
    if (header !== `Bearer ${key}`) {
      reply.code(401).send({ error: "unauthorized" });
      return null;
    }
  }
  const locationId = (request.query as { locationId?: string }).locationId;
  if (!locationId) {
    reply.code(400).send({ error: "locationId query param required" });
    return null;
  }
  return locationId;
}

const generateSchema = z.object({
  locationId: z.string().min(1),
  type: z.enum([
    "listing-description",
    "social-post",
    "email-campaign",
    "market-report",
    "video-script",
  ]),
  title: z.string().optional(),
  inputs: z.record(z.unknown()).default({}),
  pushToSocialPlanner: z.boolean().optional(),
});

export function registerInternalRoutes(app: FastifyInstance): void {
  app.get("/api/dashboard/summary", async (request, reply) => {
    const locationId = authorize(request, reply);
    if (!locationId) return;
    const days = Number((request.query as { days?: string }).days ?? 30);
    return reply.send(await getSummary(locationId, days));
  });

  app.get("/api/dashboard/leads", async (request, reply) => {
    const locationId = authorize(request, reply);
    if (!locationId) return;
    return reply.send(await getLeads(locationId));
  });

  app.get("/api/dashboard/response-time", async (request, reply) => {
    const locationId = authorize(request, reply);
    if (!locationId) return;
    return reply.send(await getResponseTimeSeries(locationId));
  });

  app.get("/api/dashboard/revenue", async (request, reply) => {
    const locationId = authorize(request, reply);
    if (!locationId) return;
    return reply.send(await getRevenue(locationId));
  });

  app.get("/api/dashboard/reviews", async (request, reply) => {
    const locationId = authorize(request, reply);
    if (!locationId) return;
    return reply.send(await getReviews(locationId));
  });

  app.post("/api/content/generate", async (request, reply) => {
    // content generation also requires the bearer key
    const key = getConfig().DASHBOARD_API_KEY;
    if (key && request.headers.authorization !== `Bearer ${key}`) {
      return reply.code(401).send({ error: "unauthorized" });
    }
    const parsed = generateSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: "invalid body", details: parsed.error.issues });
    }
    const { locationId, type, title, inputs, pushToSocialPlanner } = parsed.data;
    const result = await generateContent({
      locationId,
      type: type as ContentType,
      title,
      inputs,
      pushToSocialPlanner,
    });
    return reply.send(result);
  });
}
