import { describe, expect, it } from "vitest";
import { decrypt, encrypt, encryptNullable, decryptNullable } from "./crypto.js";

describe("crypto (AES-256-GCM)", () => {
  it("round-trips a secret", () => {
    const secret = "ghl-access-token-abc123";
    const enc = encrypt(secret);
    expect(enc).not.toContain(secret);
    expect(enc.startsWith("v1:")).toBe(true);
    expect(decrypt(enc)).toBe(secret);
  });

  it("produces different ciphertext each time (random IV)", () => {
    expect(encrypt("same")).not.toBe(encrypt("same"));
  });

  it("rejects tampered ciphertext", () => {
    const enc = encrypt("tamper-me");
    const parts = enc.split(":");
    parts[3] = parts[3]!.replace(/.$/, (c) => (c === "a" ? "b" : "a"));
    expect(() => decrypt(parts.join(":"))).toThrow();
  });

  it("rejects malformed input", () => {
    expect(() => decrypt("not-a-valid-blob")).toThrow();
  });

  it("passes through null/undefined", () => {
    expect(encryptNullable(null)).toBeNull();
    expect(decryptNullable(undefined)).toBeNull();
    const e = encryptNullable("x");
    expect(decryptNullable(e)).toBe("x");
  });
});
