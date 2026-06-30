import { getConfig } from "../../config/env.js";
import { prisma } from "../../lib/prisma.js";

/**
 * Read-only analytics aggregations powering the realtor dashboard. Everything is
 * location-scoped and computed from the data our services write.
 */

function sinceDays(days: number): Date {
  return new Date(Date.now() - days * 24 * 3600 * 1000);
}

export async function getSummary(locationId: string, days = 30) {
  const since = sinceDays(days);

  const [leadInteractions, latencyAgg, conversions, reviewAgg, revenueAgg] = await Promise.all([
    prisma.aiInteraction.count({
      where: { locationId, service: "lead-response", createdAt: { gte: since } },
    }),
    prisma.aiInteraction.aggregate({
      where: {
        locationId,
        service: "lead-response",
        latencyMs: { not: null },
        createdAt: { gte: since },
      },
      _avg: { latencyMs: true },
    }),
    prisma.aiInteraction.count({
      where: { locationId, service: "lead-response", converted: true, createdAt: { gte: since } },
    }),
    prisma.review.aggregate({
      where: { locationId },
      _avg: { rating: true },
      _count: true,
    }),
    prisma.transaction.aggregate({
      where: { locationId, milestone: "closed", closedAt: { gte: since } },
      _sum: { saleAmount: true, commission: true },
      _count: true,
    }),
  ]);

  const avgMs = latencyAgg._avg.latencyMs ?? 0;
  const target = getConfig().SPEED_TO_LEAD_TARGET_SECONDS;
  const avgSeconds = Math.round(avgMs / 1000);

  return {
    windowDays: days,
    leadCount: leadInteractions,
    avgResponseTimeSeconds: avgSeconds,
    speedToLeadTargetSeconds: target,
    meetingSla: avgSeconds > 0 ? avgSeconds <= target : null,
    conversionCount: conversions,
    conversionRate: leadInteractions > 0 ? conversions / leadInteractions : 0,
    closedDeals: revenueAgg._count,
    revenue: Number(revenueAgg._sum.saleAmount ?? 0),
    commission: Number(revenueAgg._sum.commission ?? 0),
    reviewCount: reviewAgg._count,
    avgRating: reviewAgg._avg.rating ?? null,
  };
}

export async function getLeads(locationId: string, limit = 50) {
  return prisma.aiInteraction.findMany({
    where: { locationId, service: "lead-response" },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      contactId: true,
      channel: true,
      language: true,
      source: true,
      latencyMs: true,
      outcome: true,
      converted: true,
      createdAt: true,
    },
  });
}

export async function getResponseTimeSeries(locationId: string, days = 14) {
  const since = sinceDays(days);
  const rows = await prisma.aiInteraction.findMany({
    where: {
      locationId,
      service: "lead-response",
      latencyMs: { not: null },
      createdAt: { gte: since },
    },
    select: { latencyMs: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });

  // Bucket by day.
  const byDay = new Map<string, { total: number; count: number }>();
  for (const r of rows) {
    const day = r.createdAt.toISOString().slice(0, 10);
    const b = byDay.get(day) ?? { total: 0, count: 0 };
    b.total += r.latencyMs ?? 0;
    b.count += 1;
    byDay.set(day, b);
  }
  return [...byDay.entries()].map(([date, b]) => ({
    date,
    avgSeconds: Math.round(b.total / b.count / 1000),
    count: b.count,
  }));
}

export async function getRevenue(locationId: string, days = 90) {
  const since = sinceDays(days);
  const deals = await prisma.transaction.findMany({
    where: { locationId, milestone: "closed", closedAt: { gte: since } },
    select: { saleAmount: true, commission: true, closedAt: true, side: true },
    orderBy: { closedAt: "desc" },
  });
  return deals.map((d) => ({
    closedAt: d.closedAt,
    side: d.side,
    saleAmount: Number(d.saleAmount ?? 0),
    commission: Number(d.commission ?? 0),
  }));
}

export async function getReviews(locationId: string, limit = 50) {
  return prisma.review.findMany({
    where: { locationId },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      platform: true,
      author: true,
      rating: true,
      text: true,
      sentiment: true,
      createdAt: true,
    },
  });
}
