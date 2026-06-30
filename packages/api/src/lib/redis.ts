import IORedis from "ioredis";
import type { ConnectionOptions } from "bullmq";
import { getConfig } from "../config/env.js";

/**
 * Shared Redis connection for BullMQ. `maxRetriesPerRequest: null` is required
 * by BullMQ for blocking commands.
 */
export function createRedisConnection(): IORedis {
  return new IORedis(getConfig().REDIS_URL, {
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  });
}

const redis = createRedisConnection();

/**
 * BullMQ bundles its own pinned copy of ioredis, so our IORedis instance has a
 * distinct (but structurally identical) type. The instance is fully compatible
 * at runtime; this cast bridges the two type identities at the single boundary
 * where we hand the connection to BullMQ.
 */
export const connection = redis as unknown as ConnectionOptions;
