import { ghlClient } from "./client.js";

export type GhlReview = {
  id: string;
  platform?: string; // google | facebook | ...
  reviewer?: { name?: string };
  rating?: number;
  comment?: string;
  createdAt?: string;
};

/**
 * Fetch recent reviews for a location. GHL's reputation endpoints vary by plan;
 * this is the read side the reputation service mirrors into Postgres. If the
 * endpoint isn't available it returns [] so monitoring degrades gracefully.
 */
export async function listReviews(locationId: string, limit = 25): Promise<GhlReview[]> {
  try {
    const res = await ghlClient.request<{ reviews?: GhlReview[] }>({
      path: `/reputation/reviews`,
      locationId,
      query: { locationId, limit: String(limit) },
    });
    return res.reviews ?? [];
  } catch {
    return [];
  }
}
