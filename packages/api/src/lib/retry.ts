/** Sleep helper. */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class RetryableError extends Error {
  constructor(
    message: string,
    /** Suggested wait before next attempt, in ms (e.g. from Retry-After). */
    public readonly retryAfterMs?: number,
  ) {
    super(message);
    this.name = "RetryableError";
  }
}

export interface RetryOptions {
  attempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  /** Decide whether a thrown error is worth retrying. */
  isRetryable?: (err: unknown) => boolean;
  onRetry?: (err: unknown, attempt: number, delayMs: number) => void;
}

/**
 * Retry an async operation with exponential backoff + jitter. Honors an explicit
 * `retryAfterMs` carried on a RetryableError (used for HTTP 429 Retry-After).
 */
export async function withRetry<T>(fn: () => Promise<T>, opts: RetryOptions = {}): Promise<T> {
  const attempts = opts.attempts ?? 4;
  const base = opts.baseDelayMs ?? 300;
  const max = opts.maxDelayMs ?? 8000;
  const isRetryable = opts.isRetryable ?? (() => true);

  let lastErr: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt === attempts || !isRetryable(err)) break;

      const explicit = err instanceof RetryableError ? err.retryAfterMs : undefined;
      const backoff = Math.min(max, base * 2 ** (attempt - 1));
      const jitter = Math.random() * base;
      const delay = explicit ?? backoff + jitter;

      opts.onRetry?.(err, attempt, delay);
      await sleep(delay);
    }
  }
  throw lastErr;
}
