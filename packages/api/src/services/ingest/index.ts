import { Prisma } from "@prisma/client";
import { logger } from "../../lib/logger.js";
import { prisma } from "../../lib/prisma.js";
import { leadResponseQueue, reputationQueue } from "../../jobs/queues.js";

/**
 * Normalizes a raw GHL webhook into the fields our services need. GHL payload
 * shapes vary by event + API version, so we read defensively.
 */
export interface NormalizedEvent {
  eventId: string;
  type: string;
  locationId: string;
  contactId?: string;
  message?: string;
  source?: string;
  raw: Record<string, unknown>;
}

export function normalizeWebhook(body: Record<string, unknown>): NormalizedEvent | null {
  const type = (body.type as string) ?? (body.eventType as string);
  const locationId =
    (body.locationId as string) ??
    ((body.location as { id?: string } | undefined)?.id ?? undefined);
  if (!type || !locationId) return null;

  // Stable dedupe key: prefer GHL's own id, else a composite, else random-ish.
  const eventId =
    (body.webhookId as string) ??
    (body.id as string) ??
    `${type}:${locationId}:${(body.contactId as string) ?? (body.messageId as string) ?? Date.now()}`;

  const contactId =
    (body.contactId as string) ??
    ((body.contact as { id?: string } | undefined)?.id ?? undefined);

  const message =
    (body.message as string) ??
    ((body.body as string) || undefined) ??
    ((body.message as { body?: string } | undefined)?.body ?? undefined);

  const source =
    (body.source as string) ??
    ((body.contact as { source?: string } | undefined)?.source ?? undefined);

  return { eventId, type, locationId, contactId, message, source, raw: body };
}

/**
 * Idempotent ingestion: record the event (deduped by eventId) then route it to
 * the right queue. Returns whether the event was newly accepted.
 */
export async function ingestWebhook(
  body: Record<string, unknown>,
): Promise<{ accepted: boolean; reason?: string }> {
  const event = normalizeWebhook(body);
  if (!event) return { accepted: false, reason: "unrecognized payload" };

  // Dedupe: a unique eventId means GHL re-delivered — drop it.
  try {
    await prisma.ghlEvent.create({
      data: {
        eventId: event.eventId,
        type: event.type,
        locationId: event.locationId,
        payload: event.raw as Prisma.InputJsonValue,
      },
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { accepted: false, reason: "duplicate" };
    }
    throw err;
  }

  await routeEvent(event);
  return { accepted: true };
}

async function routeEvent(event: NormalizedEvent): Promise<void> {
  switch (event.type) {
    case "ContactCreate":
    case "InboundMessage":
      if (event.contactId) {
        await leadResponseQueue.add("respond-to-lead", {
          locationId: event.locationId,
          contactId: event.contactId,
          eventId: event.eventId,
          message: event.message,
          source: event.source,
          type: event.type,
        });
      }
      break;

    case "LCReviewReceived":
    case "ReviewReceived":
      await reputationQueue.add("scan-reviews", { locationId: event.locationId });
      break;

    case "OpportunityStatusUpdate":
    case "AppointmentCreate":
      // Recorded for reporting via the GhlEvent log; no async work needed yet.
      break;

    default:
      logger.info({ type: event.type }, "Unhandled GHL webhook type (logged only)");
  }
}
