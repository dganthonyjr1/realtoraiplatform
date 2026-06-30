import { Queue, type JobsOptions } from "bullmq";
import { connection } from "../lib/redis.js";

export const QUEUE_NAMES = {
  leadResponse: "ai-lead-response",
  contentStudio: "content-studio",
  reputation: "reputation",
  referralEngine: "referral-engine",
  receptionist: "receptionist",
} as const;

const defaultJobOptions: JobsOptions = {
  attempts: 4,
  backoff: { type: "exponential", delay: 2000 },
  removeOnComplete: { age: 24 * 3600, count: 1000 },
  removeOnFail: { age: 7 * 24 * 3600 },
};

export const leadResponseQueue = new Queue(QUEUE_NAMES.leadResponse, {
  connection,
  defaultJobOptions,
});
export const contentStudioQueue = new Queue(QUEUE_NAMES.contentStudio, {
  connection,
  defaultJobOptions,
});
export const reputationQueue = new Queue(QUEUE_NAMES.reputation, {
  connection,
  defaultJobOptions,
});
export const referralEngineQueue = new Queue(QUEUE_NAMES.referralEngine, {
  connection,
  defaultJobOptions,
});
export const receptionistQueue = new Queue(QUEUE_NAMES.receptionist, {
  connection,
  defaultJobOptions,
});

// ── Job payload types ──────────────────────────────────────────────────────
export interface LeadResponseJob {
  locationId: string;
  contactId: string;
  eventId: string;
  message?: string;
  source?: string;
  type?: string;
}

export interface ReputationScanJob {
  locationId: string;
}

export interface ReviewRequestJob {
  locationId: string;
  contactId: string;
}

export interface ReferralScanJob {
  locationId: string;
}
