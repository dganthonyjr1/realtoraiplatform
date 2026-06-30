import pino from "pino";
import { getConfig } from "../config/env.js";

export const logger = pino({
  level: getConfig().LOG_LEVEL,
  redact: {
    paths: [
      "accessToken",
      "refreshToken",
      "*.accessToken",
      "*.refreshToken",
      "*.authorization",
      "headers.authorization",
    ],
    censor: "[redacted]",
  },
});

export type Logger = typeof logger;
