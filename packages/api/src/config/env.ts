import { z } from "zod";

/**
 * Single source of truth for configuration. Parsed once, lazily, so importing a
 * module in a test doesn't blow up if an unrelated secret is missing. Call
 * `getConfig()` wherever you need a value.
 */
const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(3000),
  LOG_LEVEL: z
    .enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"])
    .default("info"),

  DATABASE_URL: z.string().default("postgresql://postgres:postgres@localhost:5432/sia_realtor"),
  REDIS_URL: z.string().default("redis://localhost:6379"),

  // 32 bytes hex. Required to encrypt GHL tokens at rest.
  ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, "ENCRYPTION_KEY must be 64 hex chars (32 bytes)")
    .optional(),

  ANTHROPIC_API_KEY: z.string().optional(),
  AI_MODEL: z.string().default("claude-sonnet-5"),

  GHL_BASE_URL: z.string().default("https://services.leadconnectorhq.com"),
  GHL_API_VERSION: z.string().default("2021-07-28"),
  GHL_PRIVATE_INTEGRATION_TOKEN: z.string().optional(),
  GHL_OAUTH_CLIENT_ID: z.string().optional(),
  GHL_OAUTH_CLIENT_SECRET: z.string().optional(),
  GHL_OAUTH_REDIRECT_URI: z
    .string()
    .default("http://localhost:3000/integrations/ghl/oauth/callback"),
  GHL_WEBHOOK_SIGNING_SECRET: z.string().optional(),

  VOICE_AI_PROVIDER: z.string().optional(),
  VOICE_AI_API_KEY: z.string().optional(),
  VOICE_WEBHOOK_SIGNING_SECRET: z.string().optional(),

  SPEED_TO_LEAD_TARGET_SECONDS: z.coerce.number().default(60),
  DASHBOARD_API_KEY: z.string().optional(),
});

export type AppConfig = z.infer<typeof schema>;

let cached: AppConfig | null = null;

export function getConfig(): AppConfig {
  if (cached) return cached;
  const parsed = schema.safeParse(process.env);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  cached = parsed.data;
  return cached;
}

/** Test helper to reset the memoized config after mutating process.env. */
export function resetConfigCache(): void {
  cached = null;
}

export function isProd(): boolean {
  return getConfig().NODE_ENV === "production";
}
