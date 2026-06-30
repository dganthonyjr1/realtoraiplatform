import { ghlClient } from "./client.js";

export type FreeSlot = { startTime: string; endTime: string };

/**
 * Used by the AI Receptionist to book qualified callers onto the agent's
 * calendar, and by Open House / Home Valuation flows.
 */
export async function bookAppointment(
  locationId: string,
  data: {
    calendarId: string;
    contactId: string;
    startTime: string; // ISO 8601
    endTime: string;
    title?: string;
  },
): Promise<{ id: string }> {
  return ghlClient.request<{ id: string }>({
    method: "POST",
    path: `/calendars/events/appointments`,
    locationId,
    body: { locationId, ...data },
  });
}

export async function getAvailableSlots(
  locationId: string,
  calendarId: string,
  startDate: string, // epoch ms or ISO depending on GHL version
  endDate: string,
): Promise<FreeSlot[]> {
  const res = await ghlClient.request<{ slots?: FreeSlot[] }>({
    path: `/calendars/${calendarId}/free-slots`,
    locationId,
    query: { startDate, endDate },
  });
  return res.slots ?? [];
}
