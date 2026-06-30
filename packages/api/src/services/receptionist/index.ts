import { logger } from "../../lib/logger.js";
import { prisma } from "../../lib/prisma.js";
import { addTags, searchContacts } from "../../integrations/ghl/contacts.js";
import { bookAppointment, getAvailableSlots } from "../../integrations/ghl/calendars.js";

/**
 * AI Receptionist — provider-agnostic handling of voice events. The voice vendor
 * (Vapi/Bland/Twilio) posts events; we translate them into GHL actions and log
 * the call for reporting. See docs/voice-provider.md for the event contract.
 */

export interface VoiceEvent {
  type:
    | "call.started"
    | "call.ended"
    | "function.book_appointment"
    | "function.qualify";
  locationId: string;
  call?: { id?: string; from?: string; durationSeconds?: number };
  // function-call args
  args?: Record<string, unknown>;
  transcriptSummary?: string;
}

export interface VoiceResult {
  /** Spoken/text response handed back to the voice assistant, if any. */
  say?: string;
  outcome?: string;
}

async function findContactByPhone(locationId: string, phone?: string) {
  if (!phone) return undefined;
  const matches = await searchContacts(locationId, { query: phone, limit: 1 });
  return matches[0];
}

export async function handleVoiceEvent(event: VoiceEvent): Promise<VoiceResult> {
  switch (event.type) {
    case "call.started":
      return { outcome: "started" };

    case "function.qualify": {
      const contact = await findContactByPhone(event.locationId, event.call?.from);
      const side = String(event.args?.side ?? ""); // buyer | seller
      if (contact && (side === "buyer" || side === "seller")) {
        await addTags(event.locationId, contact.id, [`receptionist-${side}`]).catch((err) =>
          logger.warn({ err }, "qualify: addTags failed"),
        );
      }
      return { say: "Got it, thank you.", outcome: `qualified-${side || "unknown"}` };
    }

    case "function.book_appointment": {
      const contact = await findContactByPhone(event.locationId, event.call?.from);
      const calendarId = String(event.args?.calendarId ?? "");
      if (!contact || !calendarId) {
        return { say: "I couldn't access the calendar right now; the agent will call you back." };
      }
      const now = Date.now();
      const slots = await getAvailableSlots(
        event.locationId,
        calendarId,
        String(now),
        String(now + 7 * 24 * 3600 * 1000),
      );
      const slot = slots[0];
      if (!slot) return { say: "There aren't open times this week; the agent will reach out." };

      const appt = await bookAppointment(event.locationId, {
        calendarId,
        contactId: contact.id,
        startTime: slot.startTime,
        endTime: slot.endTime,
        title: "Buyer/Seller consultation",
      });
      logger.info({ apptId: appt.id, locationId: event.locationId }, "Receptionist booked appt");
      return { say: `You're booked for ${slot.startTime}. Talk soon!`, outcome: "booked" };
    }

    case "call.ended": {
      await prisma.aiInteraction.create({
        data: {
          locationId: event.locationId,
          contactId:
            (await findContactByPhone(event.locationId, event.call?.from))?.id ?? "unknown",
          channel: "Voice",
          service: "receptionist",
          direction: "inbound",
          content: event.transcriptSummary,
          latencyMs: event.call?.durationSeconds ? event.call.durationSeconds * 1000 : null,
          outcome: "completed",
        },
      });
      return { outcome: "ended" };
    }

    default:
      return {};
  }
}
