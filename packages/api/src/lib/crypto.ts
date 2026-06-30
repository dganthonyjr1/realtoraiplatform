import crypto from "node:crypto";
import { getConfig } from "../config/env.js";

/**
 * AES-256-GCM encryption for secrets at rest (GHL OAuth tokens). Output format:
 *   v1:<iv-hex>:<authTag-hex>:<ciphertext-hex>
 * The version prefix lets us rotate the scheme later without ambiguity.
 */
const ALGO = "aes-256-gcm";
const VERSION = "v1";

function key(): Buffer {
  const hex = getConfig().ENCRYPTION_KEY;
  if (!hex) {
    throw new Error(
      "ENCRYPTION_KEY is required to encrypt/decrypt secrets. Generate one with: openssl rand -hex 32",
    );
  }
  return Buffer.from(hex, "hex");
}

export function encrypt(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, key(), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return [VERSION, iv.toString("hex"), authTag.toString("hex"), ciphertext.toString("hex")].join(
    ":",
  );
}

export function decrypt(payload: string): string {
  const parts = payload.split(":");
  if (parts.length !== 4 || parts[0] !== VERSION) {
    throw new Error("Malformed ciphertext (expected v1:iv:tag:data)");
  }
  const [, ivHex, tagHex, dataHex] = parts as [string, string, string, string];
  const decipher = crypto.createDecipheriv(ALGO, key(), Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]);
  return plaintext.toString("utf8");
}

/** Encrypt only if a value is present; pass through null/undefined. */
export function encryptNullable(value: string | null | undefined): string | null {
  return value ? encrypt(value) : null;
}

export function decryptNullable(value: string | null | undefined): string | null {
  return value ? decrypt(value) : null;
}
