import { getConfig } from "../../config/env.js";
import { logger } from "../../lib/logger.js";
import { RetryableError, withRetry } from "../../lib/retry.js";
import { getAccessTokenForLocation } from "./tokens.js";

export type GhlRequestOptions = {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  path: string;
  /** Which sub-account this request is scoped to (drives token resolution). */
  locationId: string;
  body?: unknown;
  query?: Record<string, string | undefined>;
};

export class GhlApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: string,
    path: string,
  ) {
    super(`GHL API ${status} for ${path}: ${body.slice(0, 500)}`);
    this.name = "GhlApiError";
  }
}

/**
 * Generic authenticated client for the GoHighLevel API v2. Every integration
 * module calls through here so auth, retry/backoff and rate-limit handling live
 * in one place.
 */
export class GhlClient {
  private get baseUrl(): string {
    return getConfig().GHL_BASE_URL;
  }
  private get apiVersion(): string {
    return getConfig().GHL_API_VERSION;
  }

  // Indirection so tests can inject a fake token resolver / fetch.
  constructor(
    private readonly resolveToken: (locationId: string) => Promise<string> = getAccessTokenForLocation,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async request<T = unknown>(opts: GhlRequestOptions): Promise<T> {
    const token = await this.resolveToken(opts.locationId);
    const url = new URL(this.baseUrl + opts.path);
    if (opts.query) {
      for (const [k, v] of Object.entries(opts.query)) {
        if (v !== undefined) url.searchParams.set(k, v);
      }
    }

    return withRetry(
      async () => {
        const res = await this.fetchImpl(url.toString(), {
          method: opts.method ?? "GET",
          headers: {
            Authorization: `Bearer ${token}`,
            Version: this.apiVersion,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: opts.body ? JSON.stringify(opts.body) : undefined,
        });

        if (res.status === 429) {
          const retryAfter = Number(res.headers.get("retry-after"));
          throw new RetryableError(
            "GHL rate limited (429)",
            Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : undefined,
          );
        }
        if (res.status >= 500) {
          throw new RetryableError(`GHL server error ${res.status}`);
        }
        if (!res.ok) {
          throw new GhlApiError(res.status, await res.text(), opts.path);
        }

        // Some endpoints (e.g. 204) have no body.
        const text = await res.text();
        return (text ? JSON.parse(text) : {}) as T;
      },
      {
        attempts: 4,
        isRetryable: (err) => err instanceof RetryableError,
        onRetry: (err, attempt, delay) =>
          logger.warn(
            { err: (err as Error).message, attempt, delayMs: Math.round(delay), path: opts.path },
            "Retrying GHL request",
          ),
      },
    );
  }
}

export const ghlClient = new GhlClient();
