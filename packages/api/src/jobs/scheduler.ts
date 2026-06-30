import { prisma } from "../lib/prisma.js";
import { logger } from "../lib/logger.js";
import { referralEngineQueue, reputationQueue } from "./queues.js";

/**
 * Registers repeatable jobs (BullMQ cron). Run once at deploy / boot:
 *   npm run dev:scheduler
 * BullMQ dedupes repeatable jobs by key, so re-running is safe.
 *
 * Daily, for every active location, enqueue a referral scan and a review scan.
 */
export async function registerSchedules(): Promise<void> {
  const locations = await prisma.ghlLocation.findMany({
    where: { active: true },
    select: { locationId: true },
  });

  for (const { locationId } of locations) {
    await referralEngineQueue.add(
      "referral-scan",
      { locationId },
      { repeat: { pattern: "0 14 * * *" }, jobId: `referral-${locationId}` }, // 14:00 UTC daily
    );
    await reputationQueue.add(
      "scan-reviews",
      { locationId },
      { repeat: { pattern: "0 */6 * * *" }, jobId: `reviews-${locationId}` }, // every 6h
    );
  }

  logger.info({ count: locations.length }, "Registered repeatable schedules");
}

// Allow running directly.
if (import.meta.url === `file://${process.argv[1]}`) {
  registerSchedules()
    .then(() => process.exit(0))
    .catch((err) => {
      logger.error({ err }, "Failed to register schedules");
      process.exit(1);
    });
}
