import { beforeEach, describe, expect, it, vi } from "vitest";

// Mock GHL + DB so the flagship flow can be exercised without network/Postgres.
// `vi.hoisted` ensures the spies exist before the hoisted vi.mock factories run.
const m = vi.hoisted(() => ({
  sendMessage: vi.fn(),
  getContact: vi.fn(),
  getRecentMessages: vi.fn(),
  createInteraction: vi.fn(),
}));

vi.mock("../../integrations/ghl/contacts.js", () => ({ getContact: m.getContact }));
vi.mock("../../integrations/ghl/conversations.js", () => ({
  sendMessage: m.sendMessage,
  getRecentMessages: m.getRecentMessages,
}));
vi.mock("../../lib/prisma.js", () => ({
  prisma: { aiInteraction: { create: m.createInteraction } },
}));

import { parseLeadReply, runLeadResponse } from "./index.js";
import { MockAiProvider, setAiProvider } from "../../ai/provider.js";

describe("parseLeadReply", () => {
  it("parses strict JSON", () => {
    expect(parseLeadReply('{"language":"es","reply":"Hola!"}')).toEqual({
      language: "es",
      reply: "Hola!",
    });
  });

  it("extracts JSON from surrounding prose / code fences", () => {
    const raw = '```json\n{"language":"en","reply":"Hi there"}\n```';
    expect(parseLeadReply(raw)).toEqual({ language: "en", reply: "Hi there" });
  });

  it("falls back to raw text when not JSON", () => {
    expect(parseLeadReply("Just a reply")).toEqual({ language: "en", reply: "Just a reply" });
  });
});

describe("runLeadResponse", () => {
  beforeEach(() => {
    m.sendMessage.mockReset().mockResolvedValue({ messageId: "m1" });
    m.getRecentMessages.mockReset().mockResolvedValue([]);
    m.createInteraction.mockReset().mockResolvedValue({});
    m.getContact.mockReset();
  });

  it("sends an SMS reply and logs the interaction with latency", async () => {
    m.getContact.mockResolvedValue({ id: "c1", firstName: "Maria", phone: "+15551234567" });
    setAiProvider(
      new MockAiProvider(() => '{"language":"es","reply":"¡Hola Maria! ¿Cuándo te gustaría verla?"}'),
    );

    const result = await runLeadResponse({
      locationId: "loc1",
      contactId: "c1",
      eventId: "e1",
      message: "¿Sigue disponible la casa?",
      source: "Zillow",
    });

    expect(result.channel).toBe("SMS");
    expect(result.language).toBe("es");
    expect(result.outcome).toBe("replied");
    expect(result.latencyMs).toBeGreaterThanOrEqual(0);

    expect(m.sendMessage).toHaveBeenCalledWith(
      "loc1",
      "c1",
      "SMS",
      expect.stringContaining("Hola Maria"),
      expect.anything(),
    );
    expect(m.createInteraction).toHaveBeenCalledTimes(1);
    const logged = m.createInteraction.mock.calls[0]![0].data;
    expect(logged).toMatchObject({ service: "lead-response", channel: "SMS", outcome: "replied" });
  });

  it("uses Email when the contact has no phone", async () => {
    m.getContact.mockResolvedValue({ id: "c2", firstName: "John", email: "j@example.com" });
    setAiProvider(new MockAiProvider(() => '{"language":"en","reply":"Hi John!"}'));

    const result = await runLeadResponse({ locationId: "loc1", contactId: "c2", eventId: "e2" });
    expect(result.channel).toBe("Email");
    expect(m.sendMessage).toHaveBeenCalledWith("loc1", "c2", "Email", "Hi John!", expect.anything());
  });
});
