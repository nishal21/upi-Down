"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import type { BankCopy } from "@/lib/bank-copy";
import { cn } from "@/lib/utils";

function hourLabel(indexFromOldest: number): string {
  const nowIst = new Date(Date.now() + 330 * 60_000);
  const slot = new Date(nowIst.getTime() - (23 - indexFromOldest) * 3_600_000);
  const h = slot.getUTCHours();
  return `${h % 12 || 12} ${h >= 12 ? "PM" : "AM"}`;
}

/** Full-width 24 hour bar chart with hour ticks, tap/hover readout and a plain summary. */
export function HourChart({ hours, copy, last24Label }: { hours: number[]; copy: BankCopy; last24Label: string }) {
  const [active, setActive] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const series = hours.length === 24 ? hours : [...Array(Math.max(0, 24 - hours.length)).fill(0), ...hours].slice(-24);
  const total = series.reduce((a, b) => a + b, 0);
  const peak = Math.max(0, ...series);
  const peakIdx = series.lastIndexOf(peak);
  const max = Math.max(1, peak);

  const summary =
    total === 0 ? copy.chartEmpty : peak >= 3 ? copy.chartPeak(`${hourLabel(peakIdx)} IST`, peak) : copy.chartFew(total);

  const tip = (i: number) => copy.hourTip(`${hourLabel(i)} IST`, series[i]);

  function pick(e: PointerEvent<HTMLDivElement>) {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const rtl = getComputedStyle(el).direction === "rtl";
    const x = rtl ? rect.right - e.clientX : e.clientX - rect.left;
    const i = Math.min(23, Math.max(0, Math.floor((x / rect.width) * 24)));
    setActive(i);
  }

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      const rtl = ref.current ? getComputedStyle(ref.current).direction === "rtl" : false;
      const back = (e.key === "ArrowLeft") !== rtl;
      setActive((a) => {
        const cur = a ?? 24;
        return back ? Math.max(0, cur - 1) : Math.min(23, cur + 1);
      });
    } else if (e.key === "Escape") setActive(null);
  }

  return (
    <section aria-label={last24Label}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className="board-label">{last24Label}</p>
        <p className="tnum min-h-5 font-mono text-xs text-muted-foreground" aria-live="polite">
          {active !== null ? tip(active) : ""}
        </p>
      </div>
      <p className="mt-1.5 text-[15px] leading-relaxed text-base-content">{summary}</p>

      <div className="relative mt-4">
        <div
          ref={ref}
          tabIndex={0}
          role="group"
          aria-label={`${last24Label}. ${summary}`}
          onPointerMove={pick}
          onPointerDown={pick}
          onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
          onKeyDown={onKey}
          onBlur={() => setActive(null)}
          className="flex h-28 cursor-crosshair touch-pan-y items-end gap-[3px] border-b border-base-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-base-content sm:gap-1"
        >
          {series.map((count, i) => {
            const pct = count > 0 ? Math.max(8, Math.round((count / max) * 100)) : 0;
            const on = active === i;
            return (
              <span key={i} aria-hidden className="relative flex h-full min-w-0 flex-1 items-end">
                {count === 0 ? (
                  <span className={cn("block h-[2px] w-full bg-base-300", on && "bg-base-content/50")} />
                ) : (
                  <span
                    style={{ height: `${pct}%` }}
                    className={cn(
                      "block w-full rounded-t-[2px] bg-base-content/55",
                      (i === series.length - 1 || on) && "bg-base-content",
                    )}
                  />
                )}
              </span>
            );
          })}
        </div>
        <div className="relative mt-1.5 h-4 font-mono text-[10px] text-muted-foreground" aria-hidden>
          {[0, 6, 12, 18].map((i) => (
            <span
              key={i}
              className="absolute whitespace-nowrap"
              style={{ left: `${((i + 0.5) / 24) * 100}%`, transform: "translateX(-50%)" }}
            >
              {hourLabel(i)}
            </span>
          ))}
          <span className="absolute end-0 whitespace-nowrap">{copy.now}</span>
        </div>
      </div>
      <ul className="sr-only">
        {series.map((_, i) => (
          <li key={i}>{tip(i)}</li>
        ))}
      </ul>
    </section>
  );
}
