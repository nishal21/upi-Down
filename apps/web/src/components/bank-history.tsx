"use client";

import { useEffect, useState } from "react";
import { API_URL } from "@/lib/config";
import { cn } from "@/lib/utils";

interface HistoryData {
  bankId: string;
  days: { date: string; total: number }[];
  hours24: number[];
}

function formatDayLabel(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  return dt.toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
}

function formatHourSlot(indexFromOldest: number): string {
  const nowIst = new Date(Date.now() + 330 * 60_000);
  const slotMs = nowIst.getTime() - (23 - indexFromOldest) * 3_600_000;
  const h = new Date(slotMs).getUTCHours();
  const suffix = h >= 12 ? "PM" : "AM";
  const hr12 = h % 12 || 12;
  return `${hr12} ${suffix} IST`;
}

export function BankHistory({
  bankId,
  spark,
  counts,
}: {
  bankId: string;
  spark: number[];
  counts?: { failed: number; pending: number; slow: number };
}) {
  const [history, setHistory] = useState<HistoryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedHour, setSelectedHour] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`${API_URL}/api/history/${encodeURIComponent(bankId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: HistoryData | null) => {
        if (active && data && Array.isArray(data.days)) setHistory(data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [bankId]);

  const hours = history?.hours24?.length === 24 ? history.hours24 : spark;
  const peakVal = Math.max(0, ...hours);
  const peakIdx = hours.lastIndexOf(peakVal);
  const maxHour = Math.max(1, peakVal);
  const total24h = hours.reduce((a, b) => a + b, 0);
  const days = history?.days ?? [];
  const total7d = days.reduce((a, d) => a + d.total, 0);

  let dominantKind = "";
  if (counts) {
    const { failed, pending, slow } = counts;
    const sum = failed + pending + slow;
    if (sum > 0) {
      if (failed >= pending && failed >= slow) dominantKind = ", mostly payment failures";
      else if (pending >= failed && pending >= slow) dominantKind = ", mostly stuck or pending";
      else dominantKind = ", mostly slow payments";
    }
  }

  const plainSummary =
    total24h === 0
      ? "No failed payment reports in the last 24 hours."
      : peakVal >= 3
        ? `Reports peaked at ${formatHourSlot(peakIdx)} (${peakVal} reports)${dominantKind}.`
        : `${total24h} isolated ${total24h === 1 ? "report" : "reports"} in the last 24 hours${dominantKind}.`;

  return (
    <section className="mt-8 rounded-[4px] border border-base-300 bg-base-200/30 p-4" aria-labelledby="history-heading">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="history-heading" className="board-label">
          Report history (real user reports)
        </h2>
        <span className="tnum font-mono text-xs text-muted-foreground">
          {selectedHour !== null
            ? `${formatHourSlot(selectedHour)}: ${hours[selectedHour]} report${hours[selectedHour] === 1 ? "" : "s"}`
            : `Last 24h: ${total24h} report${total24h === 1 ? "" : "s"}`}
        </span>
      </div>

      <p className="mt-2 text-sm text-base-content">{plainSummary}</p>

      <div
        className="mt-3 flex h-20 items-end gap-[3px]"
        role="img"
        aria-label={`Hourly failed payment reports over the last 24 hours, total ${total24h}`}
      >
        {hours.map((count, i) => {
          const pct = count > 0 ? Math.max(12, Math.round((count / maxHour) * 100)) : 4;
          const active = selectedHour === i;
          return (
            <button
              key={i}
              type="button"
              onMouseEnter={() => setSelectedHour(i)}
              onFocus={() => setSelectedHour(i)}
              onClick={() => setSelectedHour(active ? null : i)}
              aria-label={`${formatHourSlot(i)}: ${count} reports`}
              className="group flex h-full flex-1 items-end focus:outline-none"
            >
              <span
                style={{ height: `${pct}%` }}
                className={cn(
                  "block w-full rounded-t-[2px] transition-colors",
                  count === 0
                    ? "bg-base-300/80 group-hover:bg-base-content/40"
                    : count >= 15
                      ? "bg-down"
                      : count >= 6
                        ? "bg-slow"
                        : "bg-ok/80",
                  active && "ring-1 ring-base-content",
                )}
              />
            </button>
          );
        })}
      </div>
      <div className="mt-1.5 flex justify-between font-mono text-[10px] text-muted-foreground">
        <span>24h ago</span>
        <span>12h ago</span>
        <span>Now</span>
      </div>

      <div className="mt-5 border-t border-base-300 pt-4">
        <div className="flex items-baseline justify-between gap-2">
          <span className="board-label">Last 7 days</span>
          <span className="tnum font-mono text-xs text-muted-foreground">
            {loading ? "Loading..." : `${total7d} total report${total7d === 1 ? "" : "s"}`}
          </span>
        </div>

        {loading ? (
          <div className="mt-2.5 grid grid-cols-7 gap-1.5">
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="h-12 animate-pulse rounded-[3px] bg-base-300/60" />
            ))}
          </div>
        ) : days.length > 0 ? (
          <div className="mt-2.5 grid grid-cols-7 gap-1.5">
            {days.map((d) => {
              const tone =
                d.total === 0
                  ? "border-base-300 bg-base-100/60 text-muted-foreground"
                  : d.total >= 30
                    ? "border-down/50 bg-down/15 text-down-ink"
                    : d.total >= 10
                      ? "border-slow/50 bg-slow/15 text-slow"
                      : "border-ok/40 bg-ok/10 text-ok";
              return (
                <div
                  key={d.date}
                  title={`${formatDayLabel(d.date)}: ${d.total} reports`}
                  className={cn("flex flex-col items-center justify-center rounded-[3px] border px-1 py-1.5 text-center", tone)}
                >
                  <span className="tnum font-mono text-xs font-bold">{d.total}</span>
                  <span className="mt-0.5 truncate font-mono text-[9px] opacity-80">{formatDayLabel(d.date)}</span>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="mt-2 text-xs text-muted-foreground">
            7-day breakdown will show here once the API is reachable.
          </p>
        )}
      </div>
    </section>
  );
}
