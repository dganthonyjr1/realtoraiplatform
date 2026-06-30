import { describe, expect, it, vi } from "vitest";
import { RetryableError, withRetry } from "./retry.js";

describe("withRetry", () => {
  it("returns on first success", async () => {
    const fn = vi.fn().mockResolvedValue("ok");
    expect(await withRetry(fn)).toBe("ok");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("retries retryable errors then succeeds", async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new RetryableError("rate limited", 1))
      .mockResolvedValue("ok");
    const result = await withRetry(fn, { baseDelayMs: 1, isRetryable: () => true });
    expect(result).toBe("ok");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("does not retry when isRetryable returns false", async () => {
    const fn = vi.fn().mockRejectedValue(new Error("fatal"));
    await expect(withRetry(fn, { isRetryable: () => false })).rejects.toThrow("fatal");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("gives up after the attempt budget", async () => {
    const fn = vi.fn().mockRejectedValue(new RetryableError("always"));
    await expect(
      withRetry(fn, { attempts: 3, baseDelayMs: 1, isRetryable: () => true }),
    ).rejects.toThrow("always");
    expect(fn).toHaveBeenCalledTimes(3);
  });
});
