type Point = { date: string; avgSeconds: number; count: number };

/** Lightweight inline bar chart (no chart lib needed). */
export function ResponseTimeChart({ data, target }: { data: Point[]; target: number }) {
  if (!data.length) {
    return <p className="text-sm text-slate-400">No lead responses yet.</p>;
  }
  const max = Math.max(target, ...data.map((d) => d.avgSeconds));
  return (
    <div className="flex h-40 items-end gap-2">
      {data.map((d) => {
        const heightPct = Math.max(4, (d.avgSeconds / max) * 100);
        const good = d.avgSeconds <= target;
        return (
          <div key={d.date} className="flex flex-1 flex-col items-center gap-1">
            <div
              className={`w-full rounded-t ${good ? "bg-emerald-500" : "bg-rose-500"}`}
              style={{ height: `${heightPct}%` }}
              title={`${d.date}: ${d.avgSeconds}s avg (${d.count} leads)`}
            />
            <span className="text-[10px] text-slate-400">{d.date.slice(5)}</span>
          </div>
        );
      })}
    </div>
  );
}
