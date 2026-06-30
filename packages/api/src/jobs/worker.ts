import { Worker } from "bullmq";
import { connection } from "../lib/redis.js";
import { logger } from "../lib/logger.js";
import { prisma } from "../lib/prisma.js";
import { QUEUE_NAMES } from "./queues.js";
import { handleLeadResponseJob } from "../services/lead-response/index.js";
import { handleReputationJob } from "../services/reputation/index.js";
import { handleReferralJob } from "../services/referral-engine/index.js";

/**
 * Worker process — run separately from the API (`npm run dev:worker`) so slow
 * AI/voice work never blocks webhook ingestion. Each job's outcome is recorded in
 * `jobs_log` for observability.
 */

function instrument(queueName: string, handler: (job: any) => Promise<unknown>) {
  return async (job: any) => {
    const start = Date.now();
    try {
      const result = await handler(job);
      await prisma.jobsLog
        .create({
          data: {
            queueName,
            jobId: String(job.id),
            status: "completed",
            durationMs: Date.now() - start,
          },
        })
        .catch(() => undefined);
      return result;
    } catch (err) {
      await prisma.jobsLog
        .create({
          data: {
            queueName,
            jobId: String(job.id),
            status: "failed",
            error: (err as Error).message,
            durationMs: Date.now() - start,
          },
        })
        .catch(() => undefined);
      throw err;
    }
  };
}

const workers = [
  new Worker(QUEUE_NAMES.leadResponse, instrument(QUEUE_NAMES.leadResponse, handleLeadResponseJob), {
    connection,
    concurrency: 10,
  }),
  new Worker(QUEUE_NAMES.reputation, instrument(QUEUE_NAMES.reputation, handleReputationJob), {
    connection,
    concurrency: 5,
  }),
  new Worker(
    QUEUE_NAMES.referralEngine,
    instrument(QUEUE_NAMES.referralEngine, handleReferralJob),
    { connection, concurrency: 5 },
  ),
];

for (const w of workers) {
  w.on("failed", (job, err) => logger.error({ queue: w.name, jobId: job?.id, err }, "job failed"));
  w.on("completed", (job) => logger.debug({ queue: w.name, jobId: job.id }, "job completed"));
}

logger.info({ queues: workers.map((w) => w.name) }, "Worker process started");

async function shutdown() {
  logger.info("Worker shutting down");
  await Promise.all(workers.map((w) => w.close()));
  process.exit(0);
}
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
