import type { Job } from "bullmq";
import { logger } from "../../lib/logger.js";
import { prisma } from "../../lib/prisma.js";
import { getAiProvider } from "../../ai/provider.js";
import { sentimentPrompt } from "../../ai/prompts.js";
import { listReviews } from "../../integrations/ghl/reviews.js";
import { sendMessage } from "../../integrations/ghl/conversations.js";
import type { ReputationScanJob, ReviewRequestJob } from "../../jobs/queues.js";

/** Heuristic sentiment first (cheap), AI only for the ambiguous middle. */
export async function classifySentiment(
  rating: number | undefined,
  text: string | undefined,
): Promise<"positive" | "neutral" | "negative"> {
  if (typeof rating === "number") {
    if (rating >= 4) return "positive";
    if (rating <= 2) return "negative";
  }
  if (!text) return "neutral";
  const raw = await getAiProvider()
    .generate({ ...sentimentPrompt(text), maxTokens: 20, temperature: 0 })
    .catch(() => "");
  const m = raw.match(/positive|neutral|negative/i);
  return (m?.[0]?.toLowerCase() as "positive" | "neutral" | "negative") ?? "neutral";
}

/** Pull reviews, mirror to Postgres, classify, alert on new negative reviews. */
export async function scanReviews(data: ReputationScanJob): Promise<{ ingested: number; negative: number }> {
  const reviews = await listReviews(data.locationId);
  let ingested = 0;
  let negative = 0;

  for (const r of reviews) {
    const existing = await prisma.review.findUnique({ where: { externalId: r.id } });
    if (existing) continue;

    const sentiment = await classifySentiment(r.rating, r.comment);
    if (sentiment === "negative") negative++;

    await prisma.review.create({
      data: {
        locationId: data.locationId,
        externalId: r.id,
        platform: r.platform ?? "unknown",
        author: r.reviewer?.name,
        rating: r.rating,
        text: r.comment,
        sentiment,
      },
    });
    ingested++;

    if (sentiment === "negative") {
      logger.warn(
        { locationId: data.locationId, reviewId: r.id, rating: r.rating },
        "Negative review detected — alert the agent",
      );
    }
  }

  return { ingested, negative };
}

/** Send a post-close review request to a happy client. */
export async function requestReview(data: ReviewRequestJob): Promise<void> {
  const message =
    "Thank you for trusting us with your move! If you have a moment, a quick review " +
    "would mean the world and helps other families find their home. 🙏";
  await sendMessage(data.locationId, data.contactId, "SMS", message);
  await prisma.aiInteraction.create({
    data: {
      locationId: data.locationId,
      contactId: data.contactId,
      channel: "SMS",
      service: "reputation",
      direction: "outbound",
      content: message,
      outcome: "review-requested",
    },
  });
}

export async function handleReputationJob(job: Job) {
  if (job.name === "scan-reviews") return scanReviews(job.data as ReputationScanJob);
  if (job.name === "request-review") return requestReview(job.data as ReviewRequestJob);
}
