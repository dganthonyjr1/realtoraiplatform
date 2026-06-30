import type { Job } from "bullmq";
import { getConfig } from "../../config/env.js";
import { logger } from "../../lib/logger.js";
import { prisma } from "../../lib/prisma.js";
import { getAiProvider } from "../../ai/provider.js";
import { leadResponsePrompt } from "../../ai/prompts.js";
import { getContact } from "../../integrations/ghl/contacts.js";
import { getRecentMessages, sendMessage } from "../../integrations/ghl/conversations.js";
import type { LeadResponseJob } from "../../jobs/queues.js";

/**
 * AI Lead Response — the flagship "speed to lead" service.
 *
 * New lead / inbound message → personalized, non-templated reply in the lead's
 * language, sent within seconds, every interaction logged with end-to-end latency
 * so the dashboard can prove the SLA.
 */

interface LeadReply {
  language: "en" | "es";
  reply: string;
}

/** Parse the model's strict-JSON output, tolerating stray prose/code fences. */
export function parseLeadReply(raw: string): LeadReply {
  const match = raw.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      const obj = JSON.parse(match[0]) as Partial<LeadReply>;
      if (obj.reply) {
        return { language: obj.language === "es" ? "es" : "en", reply: obj.reply.trim() };
      }
    } catch {
      /* fall through */
    }
  }
  // Fallback: treat the whole output as the reply, default to English.
  return { language: "en", reply: raw.trim() };
}

export async function runLeadResponse(data: LeadResponseJob): Promise<{
  latencyMs: number;
  channel: "SMS" | "Email";
  language: string;
  outcome: string;
}> {
  const start = Date.now();
  const { locationId, contactId, message, source } = data;

  const contact = await getContact(locationId, contactId);
  // Best-effort context; never let history fetch block the reply.
  const history = await getRecentMessages(locationId, contactId).catch(() => []);

  const channel: "SMS" | "Email" = contact.phone ? "SMS" : "Email";

  const { system, prompt } = leadResponsePrompt({
    firstName: contact.firstName,
    source: source ?? contact.source,
    inboundMessage: message,
    history,
    isSms: channel === "SMS",
  });

  const rawReply = await getAiProvider().generate({
    system,
    prompt,
    maxTokens: 400,
    temperature: 0.7,
  });
  const { language, reply } = parseLeadReply(rawReply);

  let outcome = "replied";
  try {
    await sendMessage(locationId, contactId, channel, reply, {
      subject: channel === "Email" ? "Thanks for reaching out!" : undefined,
    });
  } catch (err) {
    outcome = "error";
    logger.error({ err, locationId, contactId }, "lead-response: send failed");
    throw err; // let BullMQ retry; we still record the attempt below via finally-less path
  } finally {
    const latencyMs = Date.now() - start;
    await prisma.aiInteraction
      .create({
        data: {
          locationId,
          contactId,
          channel,
          service: "lead-response",
          direction: "outbound",
          language,
          source: source ?? contact.source,
          prompt: message ?? "(form submission)",
          content: reply,
          latencyMs,
          outcome,
        },
      })
      .catch((err) => logger.error({ err }, "lead-response: failed to log interaction"));

    const target = getConfig().SPEED_TO_LEAD_TARGET_SECONDS * 1000;
    if (latencyMs > target) {
      logger.warn({ latencyMs, target, locationId }, "Speed-to-lead SLA missed");
    }
  }

  const latencyMs = Date.now() - start;
  return { latencyMs, channel, language, outcome };
}

/** BullMQ entry point. */
export async function handleLeadResponseJob(job: Job<LeadResponseJob>) {
  return runLeadResponse(job.data);
}
