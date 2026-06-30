import crypto from "node:crypto";

/**
 * Verifies the signature GHL attaches to webhook payloads.
 *
 * Two correctness fixes over the naive approach:
 *  1. HMAC is computed over the RAW request bytes — not `JSON.stringify(parsedBody)`,
 *     which re-serializes with different key order/spacing and never matches.
 *  2. The compare is length-safe: `crypto.timingSafeEqual` throws if the two
 *     buffers differ in length, so we guard before calling it.
 *
 * NOTE: confirm the exact header name + algorithm against current GHL docs
 * (https://highlevel.stoplight.io) per webhook type before production.
 */
export function verifyGhlSignature(
  rawBody: Buffer | string,
  signatureHeader: string | undefined,
  secret: string | undefined,
): boolean {
  if (!secret || !signatureHeader) return false;

  const body = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody, "utf8");
  const expected = crypto.createHmac("sha256", secret).update(body).digest("hex");

  // Strip an optional "sha256=" prefix some providers add.
  const provided = signatureHeader.includes("=")
    ? signatureHeader.split("=").pop()!
    : signatureHeader;

  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(provided.trim(), "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
