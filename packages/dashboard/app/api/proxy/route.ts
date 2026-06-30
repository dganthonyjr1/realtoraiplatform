import { NextRequest, NextResponse } from "next/server";

/**
 * Server-side proxy to the SIA API. Keeps the DASHBOARD_API_KEY off the browser
 * and injects the locationId. Usage: /api/proxy?path=summary&locationId=...
 */
const ALLOWED = new Set(["summary", "leads", "response-time", "revenue", "reviews"]);

export async function GET(req: NextRequest) {
  const path = req.nextUrl.searchParams.get("path") ?? "summary";
  if (!ALLOWED.has(path)) {
    return NextResponse.json({ error: "unknown path" }, { status: 400 });
  }
  const locationId =
    req.nextUrl.searchParams.get("locationId") ??
    process.env.NEXT_PUBLIC_DEFAULT_LOCATION_ID ??
    "";
  if (!locationId) {
    return NextResponse.json({ error: "locationId required" }, { status: 400 });
  }

  const base = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3000";
  const url = `${base}/api/dashboard/${path}?locationId=${encodeURIComponent(locationId)}`;

  try {
    const res = await fetch(url, {
      headers: process.env.DASHBOARD_API_KEY
        ? { authorization: `Bearer ${process.env.DASHBOARD_API_KEY}` }
        : {},
      cache: "no-store",
    });
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json({ error: "api_unreachable" }, { status: 502 });
  }
}
