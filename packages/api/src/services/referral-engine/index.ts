import type { Job } from "bullmq";
import { logger } from "../../lib/logger.js";
import { prisma } from "../../lib/prisma.js";
import { sendMessage } from "../../integrations/ghl/conversations.js";
import type { ReferralScanJob } from "../../jobs/queues.js";

/**
 * Referral / past-client engine. Lifecycle touches that keep an agent top-of-mind
 * with past clients (where referrals actually come from). Campaigns are scheduled
 * rows; this job sends the ones that are due and reschedules the recurring ones.
 */

const MESSAGES: Record<string, string> = {
  "home-anniversary":
    "Happy home anniversary! 🎉 Hard to believe it's been a year. If you ever want a " +
    "free updated value on your place — or know someone looking to move — I'm here.",
  birthday: "Happy birthday from your favorite realtor! 🎂 Wishing you a wonderful year ahead.",
  "quarterly-value":
    "Quick update: home values in your area have shifted this quarter. Want a free, " +
    "no-pressure estimate of what your home could sell for today?",
};

const PERIOD_DAYS: Record<string, number> = {
  "home-anniversary": 365,
  birthday: 365,
  "quarterly-value": 90,
};

export async function runReferralScan(
  data: ReferralScanJob,
): Promise<{ sent: number }> {
  const due = await prisma.referralCampaign.findMany({
    where: { locationId: data.locationId, active: true, nextRunAt: { lte: new Date() } },
    take: 200,
  });

  let sent = 0;
  for (const campaign of due) {
    const message = MESSAGES[campaign.kind];
    if (!message) continue;
    try {
      await sendMessage(campaign.locationId, campaign.contactId, "SMS", message);
      await prisma.aiInteraction.create({
        data: {
          locationId: campaign.locationId,
          contactId: campaign.contactId,
          channel: "SMS",
          service: "referral-engine",
          direction: "outbound",
          content: message,
          outcome: `sent-${campaign.kind}`,
        },
      });
      const periodDays = PERIOD_DAYS[campaign.kind] ?? 365;
      await prisma.referralCampaign.update({
        where: { id: campaign.id },
        data: {
          lastRunAt: new Date(),
          nextRunAt: new Date(Date.now() + periodDays * 24 * 3600 * 1000),
        },
      });
      sent++;
    } catch (err) {
      logger.error({ err, campaignId: campaign.id }, "referral touch failed");
    }
  }
  return { sent };
}

export async function handleReferralJob(job: Job<ReferralScanJob>) {
  return runReferralScan(job.data);
}
