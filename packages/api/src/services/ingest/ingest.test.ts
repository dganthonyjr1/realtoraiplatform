import { describe, expect, it, vi } from "vitest";

// normalizeWebhook is pure, but importing the module pulls in the BullMQ queues
// (which would open a Redis connection). Mock them so the unit test stays offline.
vi.mock("../../jobs/queues.js", () => ({
  leadResponseQueue: { add: vi.fn() },
  reputationQueue: { add: vi.fn() },
}));

import { normalizeWebhook } from "./index.js";

describe("normalizeWebhook", () => {
  it("normalizes a ContactCreate payload", () => {
    const e = normalizeWebhook({
      type: "ContactCreate",
      locationId: "loc_1",
      contactId: "c_1",
      source: "Zillow",
      id: "evt_123",
    });
    expect(e).toMatchObject({
      type: "ContactCreate",
      locationId: "loc_1",
      contactId: "c_1",
      source: "Zillow",
      eventId: "evt_123",
    });
  });

  it("reads nested contact/location shapes", () => {
    const e = normalizeWebhook({
      type: "InboundMessage",
      location: { id: "loc_2" },
      contact: { id: "c_2", source: "Website" },
      body: "Hi, is 123 Main still available?",
    });
    expect(e?.locationId).toBe("loc_2");
    expect(e?.contactId).toBe("c_2");
    expect(e?.message).toContain("123 Main");
    expect(e?.source).toBe("Website");
  });

  it("returns null when type or locationId is missing", () => {
    expect(normalizeWebhook({ contactId: "c" })).toBeNull();
    expect(normalizeWebhook({ type: "X" })).toBeNull();
  });

  it("synthesizes a stable eventId when none provided", () => {
    const e = normalizeWebhook({ type: "ContactCreate", locationId: "loc", contactId: "c" });
    expect(e?.eventId).toContain("ContactCreate:loc:c");
  });
});
