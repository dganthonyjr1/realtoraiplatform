import { ghlClient } from "./client.js";

export type GhlContact = {
  id: string;
  locationId: string;
  firstName?: string;
  lastName?: string;
  name?: string;
  email?: string;
  phone?: string;
  source?: string;
  tags?: string[];
  dateOfBirth?: string;
  customFields?: Array<{ id: string; value: unknown }> | Record<string, unknown>;
};

export async function getContact(locationId: string, contactId: string): Promise<GhlContact> {
  const res = await ghlClient.request<{ contact: GhlContact }>({
    path: `/contacts/${contactId}`,
    locationId,
  });
  return res.contact;
}

export async function updateContact(
  locationId: string,
  contactId: string,
  data: Partial<Pick<GhlContact, "firstName" | "lastName" | "tags">> & {
    customFields?: Array<{ id: string; field_value: unknown }>;
  },
): Promise<void> {
  await ghlClient.request({
    method: "PUT",
    path: `/contacts/${contactId}`,
    locationId,
    body: data,
  });
}

export async function addTags(
  locationId: string,
  contactId: string,
  tags: string[],
): Promise<void> {
  await ghlClient.request({
    method: "POST",
    path: `/contacts/${contactId}/tags`,
    locationId,
    body: { tags },
  });
}

export async function searchContacts(
  locationId: string,
  query: { query?: string; limit?: number },
): Promise<GhlContact[]> {
  const res = await ghlClient.request<{ contacts: GhlContact[] }>({
    method: "POST",
    path: `/contacts/search`,
    locationId,
    body: { locationId, pageLimit: query.limit ?? 50, query: query.query },
  });
  return res.contacts ?? [];
}
