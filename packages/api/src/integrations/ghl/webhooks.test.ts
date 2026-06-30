import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyGhlSignature } from "./webhooks.js";

const SECRET = "test-webhook-secret";

function sign(body: string): string {
  return crypto.createHmac("sha256", SECRET).update(body).digest("hex");
}

describe("verifyGhlSignature", () => {
  const raw = JSON.stringify({ type: "ContactCreate", locationId: "loc_1", contactId: "c_1" });

  it("accepts a valid signature over the raw body", () => {
    expect(verifyGhlSignature(raw, sign(raw), SECRET)).toBe(true);
  });

  it("accepts a Buffer raw body", () => {
    expect(verifyGhlSignature(Buffer.from(raw), sign(raw), SECRET)).toBe(true);
  });

  it("strips a sha256= prefix", () => {
    expect(verifyGhlSignature(raw, `sha256=${sign(raw)}`, SECRET)).toBe(true);
  });

  it("rejects a wrong signature", () => {
    expect(verifyGhlSignature(raw, sign("different body"), SECRET)).toBe(false);
  });

  it("does not throw on length mismatch (the original bug)", () => {
    expect(() => verifyGhlSignature(raw, "short", SECRET)).not.toThrow();
    expect(verifyGhlSignature(raw, "short", SECRET)).toBe(false);
  });

  it("rejects when secret or header missing", () => {
    expect(verifyGhlSignature(raw, sign(raw), undefined)).toBe(false);
    expect(verifyGhlSignature(raw, undefined, SECRET)).toBe(false);
  });
});
