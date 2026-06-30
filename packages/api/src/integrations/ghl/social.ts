import { ghlClient } from "./client.js";

/**
 * GHL Social Planner. The Content Studio drafts posts here for the agent to
 * review/schedule — GHL owns the actual posting to connected channels.
 */
export async function createSocialDraft(
  locationId: string,
  data: {
    summary: string; // post text
    accountIds?: string[]; // connected social accounts; empty = draft only
    scheduleDate?: string; // ISO; omit to leave as draft
    media?: Array<{ url: string }>;
  },
): Promise<{ id?: string }> {
  return ghlClient.request<{ id?: string }>({
    method: "POST",
    path: `/social-media-posting/${locationId}/posts`,
    locationId,
    body: {
      accountIds: data.accountIds ?? [],
      summary: data.summary,
      media: data.media ?? [],
      status: data.scheduleDate ? "scheduled" : "draft",
      ...(data.scheduleDate ? { scheduleDate: data.scheduleDate } : {}),
    },
  });
}
