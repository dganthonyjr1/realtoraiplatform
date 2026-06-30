"use client";

import { useEffect, useState } from "react";
import { StatCard } from "@/components/StatCard";
import { ResponseTimeChart } from "@/components/ResponseTimeChart";

type Summary = {
  leadCount: number;
  avgResponseTimeSeconds: number;
  speedToLeadTargetSeconds: number;
  meetingSla: boolean | null;
  conversionRate: number;
  closedDeals: number;
  revenue: number;
  commission: number;
  reviewCount: number;
  avgRating: number | null;
};

type Lead = {
  id: string;
  contactId: string;
  channel: string;
  language: string | null;
  source: string | null;
  latencyMs: number | null;
  outcome: string | null;
  converted: boolean;
  createdAt: string;
};

async function fetchJson<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`/api/proxy?path=${path}`, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function money(n: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
}

export default function Page() {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [series, setSeries] = useState<{ date: string; avgSeconds: number; count: number }[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    (async () => {
      const [s, rt, l] = await Promise.all([
        fetchJson<Summary>("summary"),
        fetchJson<{ date: string; avgSeconds: number; count: number }[]>("response-time"),
        fetchJson<Lead[]>("leads"),
      ]);
      setSummary(s);
      setSeries(rt ?? []);
      setLeads(l ?? []);
      setLoaded(true);
    })();
  }, []);

  if (!loaded) {
    return <p className="text-slate-400">Loading…</p>;
  }

  if (!summary) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-amber-800">
        <h2 className="font-semibold">Can&apos;t reach the SIA API</h2>
        <p className="mt-1 text-sm">
          Start the API (<code>npm run dev</code>) and set <code>NEXT_PUBLIC_API_BASE_URL</code> and{" "}
          <code>NEXT_PUBLIC_DEFAULT_LOCATION_ID</code> in <code>.env.local</code>.
        </p>
      </div>
    );
  }

  const target = summary.speedToLeadTargetSeconds;
  return (
    <div className="space-y-8">
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Avg. speed to lead"
          value={summary.avgResponseTimeSeconds > 0 ? `${summary.avgResponseTimeSeconds}s` : "—"}
          sub={`Target ${target}s`}
          tone={summary.meetingSla === null ? "default" : summary.meetingSla ? "good" : "bad"}
        />
        <StatCard label="Leads (30d)" value={String(summary.leadCount)} sub="AI-answered" />
        <StatCard
          label="Conversion"
          value={`${Math.round(summary.conversionRate * 100)}%`}
          sub={`${summary.closedDeals} closed deals`}
        />
        <StatCard label="Revenue (30d)" value={money(summary.revenue)} sub={`${money(summary.commission)} commission`} />
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <h3 className="mb-4 text-sm font-semibold text-slate-700">
            Daily avg. response time (green = under {target}s SLA)
          </h3>
          <ResponseTimeChart data={series} target={target} />
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h3 className="mb-4 text-sm font-semibold text-slate-700">Reputation</h3>
          <div className="text-3xl font-semibold">
            {summary.avgRating ? summary.avgRating.toFixed(1) : "—"} ★
          </div>
          <p className="mt-1 text-sm text-slate-400">{summary.reviewCount} reviews tracked</p>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="mb-4 text-sm font-semibold text-slate-700">Recent leads</h3>
        {leads.length === 0 ? (
          <p className="text-sm text-slate-400">No leads yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-slate-400">
                <tr>
                  <th className="py-2">When</th>
                  <th>Source</th>
                  <th>Channel</th>
                  <th>Lang</th>
                  <th>Speed</th>
                  <th>Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {leads.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2 text-slate-500">{new Date(l.createdAt).toLocaleString()}</td>
                    <td>{l.source ?? "—"}</td>
                    <td>{l.channel}</td>
                    <td className="uppercase">{l.language ?? "—"}</td>
                    <td className={l.latencyMs && l.latencyMs <= target * 1000 ? "text-emerald-600" : "text-rose-600"}>
                      {l.latencyMs ? `${Math.round(l.latencyMs / 1000)}s` : "—"}
                    </td>
                    <td>{l.outcome ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
