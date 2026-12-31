"use client";

import { useState } from "react";
import { BellRing } from "lucide-react";
import { notificationPermission, pinnedAlerts, setPinnedAlerts } from "@/lib/alerts";
import { featureCopy } from "@/lib/feature-copy";
import { useT } from "@/lib/i18n";
import { useLive } from "@/lib/live";
import { useIsNative } from "@/lib/use-native";

export function PinnedAlerts() {
  const { lang } = useT();
  const f = featureCopy(lang);
  const { snapshot } = useLive();
  const enabled = pinnedAlerts.use();
  const native = useIsNative();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    if (busy) return;
    setError(null);
    if (enabled) {
      setPinnedAlerts(false, null);
      return;
    }
    setBusy(true);
    try {
      const permission = await notificationPermission(true);
      if (permission === "granted") setPinnedAlerts(true, snapshot);
      else setError(f("denied"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-[4px] border border-base-300 bg-base-100 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold">
          <BellRing className="size-4 shrink-0" aria-hidden />
          {f("pinnedAlerts")}
        </p>
        <button
          type="button"
          onClick={() => void toggle()}
          disabled={busy}
          aria-pressed={enabled}
          aria-describedby="pinned-alerts-limits"
          className="inline-flex min-h-[44px] items-center justify-center rounded-[3px] border border-base-300 px-3 text-sm font-semibold hover:border-base-content disabled:opacity-60"
        >
          {enabled ? f("disable") : f("enable")}
        </button>
      </div>
      <p id="pinned-alerts-limits" className="mt-2 text-xs leading-relaxed text-muted-foreground">
        {native ? f("nativeLimits") : f("webLimits")}
      </p>
      {error && <p role="alert" className="mt-2 text-sm text-base-content">{error}</p>}
    </div>
  );
}
