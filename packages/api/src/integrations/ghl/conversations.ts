import { ghlClient } from "./client.js";

export type Channel = "SMS" | "Email";

export type ConversationMessage = {
  id: string;
  direction: "inbound" | "outbound";
  messageType?: string;
  body?: string;
  dateAdded?: string;
};

/**
 * Sends an SMS or email to a contact via GHL Conversations. Used by AI Lead
 * Response to deliver the generated reply.
 */
export async function sendMessage(
  locationId: string,
  contactId: string,
  channel: Channel,
  message: string,
  opts: { subject?: string } = {},
): Promise<{ messageId?: string }> {
  return ghlClient.request<{ messageId?: string }>({
    method: "POST",
    path: `/conversations/messages`,
    locationId,
    body: {
      type: channel,
      contactId,
      message,
      ...(channel === "Email" && opts.subject ? { subject: opts.subject } : {}),
    },
  });
}

/** Most recent messages for a contact, so the AI can reply in context. */
export async function getRecentMessages(
  locationId: string,
  contactId: string,
  limit = 10,
): Promise<ConversationMessage[]> {
  const search = await ghlClient.request<{ conversations: Array<{ id: string }> }>({
    path: `/conversations/search`,
    locationId,
    query: { locationId, contactId, limit: "1" },
  });
  const conversationId = search.conversations?.[0]?.id;
  if (!conversationId) return [];

  const res = await ghlClient.request<{ messages: { messages: ConversationMessage[] } }>({
    path: `/conversations/${conversationId}/messages`,
    locationId,
    query: { limit: String(limit) },
  });
  return res.messages?.messages ?? [];
}
