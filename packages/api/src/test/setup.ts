// Vitest global setup — provides deterministic config for tests so modules that
// read getConfig() at import time don't fail on missing secrets.
process.env.NODE_ENV = "test";
process.env.ENCRYPTION_KEY =
  process.env.ENCRYPTION_KEY ??
  "0".repeat(64); // 32 zero-bytes; test-only key
process.env.DASHBOARD_API_KEY = process.env.DASHBOARD_API_KEY ?? "test-dashboard-key";
process.env.GHL_WEBHOOK_SIGNING_SECRET =
  process.env.GHL_WEBHOOK_SIGNING_SECRET ?? "test-webhook-secret";
