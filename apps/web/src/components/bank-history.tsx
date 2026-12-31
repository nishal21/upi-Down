"use client";

import { useEffect, useState } from "react";
import { API_URL } from "@/lib/config";
import { fetchWithTimeout } from "@/lib/live";
import { bankCopy } from "@/lib/bank-copy";
import { useT } from "@/lib/i18n";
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

/** Real daily report counts for the last 7 days, from /api/history. The 24 hour chart lives in BankPanel. */
export function BankHistory({ bankId }: { bankId: string }) {
  const { lang } = useT();
  const c = bankCopy(lang);
  const [history, setHistory] = useState<HistoryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    setLoading(true);
    setFailed(false);
    setHistory(null);
    fetchWithTimeout(`${API_URL}/api/history/${encodeURIComponent(bankId)}`, { signal: controller?.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: HistoryData | null) => {
        if (!active) return;
        if (
          data &&
          Array.isArray(data.days) &&
          data.days.every((d) => d && typeof d.date === "string" && typeof d.total === "number" && Number.isFinite(d.total))
        )
          setHistory(data);
        else setFailed(true);
      })
      .catch(() => active && setFailed(true))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
      controller?.abort();
    };
  }, [bankId]);

  if (failed) return null;

  const days = history?.days ?? [];
  const total7d = days.reduce((a, d) => a + d.total, 0);

  return (
    <section className="mt-8 border-t border-base-300 pt-5" aria-labelledby="history-heading">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="history-heading" className="board-label">
          {c.last7}
        </h2>
        <span className="tnum font-mono text-xs text-muted-foreground">
          {loading ? c.loading : c.reportsCount(total7d)}
        </span>
      </div>

      {loading ? (
        <div className="mt-2.5 grid grid-cols-7 gap-1.5" aria-hidden>
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="h-12 animate-pulse rounded-[3px] bg-base-300/60" />
          ))}
        </div>
      ) : (
        <div className="mt-2.5 grid grid-cols-7 gap-1.5">
          {days.map((d) => (
            <div
              key={d.date}
              title={`${formatDayLabel(d.date)}: ${d.total}`}
              className={cn(
                "flex flex-col items-center justify-center rounded-[3px] border px-1 py-1.5 text-center",
                d.total === 0 ? "border-base-300 text-muted-foreground" : "border-base-300 bg-base-200 text-base-content",
              )}
            >
              <span className="tnum font-mono text-xs font-bold">{d.total}</span>
              <span className="mt-0.5 truncate font-mono text-[9px] opacity-80">{formatDayLabel(d.date)}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
