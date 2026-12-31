"use client";

import { Bell, BellRing } from "lucide-react";
import { toast } from "sonner";
import { BANK_BY_ID } from "@upi-down/shared";
import { bankCopy } from "@/lib/bank-copy";
import { useT } from "@/lib/i18n";
import { useLive } from "@/lib/live";
import { cn } from "@/lib/utils";
import { notificationPermission } from "@/lib/alerts";
import { featureCopy } from "@/lib/feature-copy";
import { isNative } from "@/lib/native";
import { getWatch, setWatchNotifications, startWatching, stopWatching, useWatches } from "@/lib/watches";

export function WatchBank({ bankId, className }: { bankId: string; className?: string }) {
  const { snapshot } = useLive();
  const { lang } = useT();
  const c = bankCopy(lang);
  const bank = BANK_BY_ID[bankId];
  const watches = useWatches();
  const watching = Object.hasOwn(watches, bankId);
  const currentStatus = snapshot ? (snapshot.banks.find((b) => b.id === bankId)?.status ?? "unknown") : null;

  function toggleWatch() {
    if (getWatch(bankId)) {
      stopWatching(bankId);
      toast("Stopped watching " + (bank?.short ?? "bank"));
      return;
    }
    // Save before asking for permission, so closing the panel cannot lose the choice.
    startWatching(bankId, currentStatus);
    const goal = currentStatus === "down" || currentStatus === "slow" ? "when it recovers" : "if it goes down";
    toast.success(
      "Watching " + (bank?.short ?? "bank") + ": we will alert you " + goal + (isNative() ? "." : " while this tab is open."),
      { description: isNative() ? featureCopy(lang)("nativeLimits") : featureCopy(lang)("webLimits") },
    );

    const since = getWatch(bankId)?.since;
    void notificationPermission(true).then((permission) => {
      if (getWatch(bankId)?.since === since) setWatchNotifications(bankId, permission === "granted");
      if (permission === "denied") toast(featureCopy(lang)("denied"));
    });
  }

  if (!bank) return null;

  return (
    <button
      type="button"
      onClick={toggleWatch}
      aria-pressed={watching}
      aria-label={(watching ? c.watching : c.watch) + " " + bank.short}
      className={cn(
        "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[3px] border px-3.5 text-sm font-semibold transition-colors",
        watching
          ? "border-base-content bg-base-content text-base-100"
          : "border-base-300 text-base-content hover:border-base-content",
        className,
      )}
    >
      {watching ? <BellRing className="size-4" aria-hidden /> : <Bell className="size-4" aria-hidden />}
      {watching ? c.watching : c.watch}
    </button>
  );
}

export function WatchingIndicator({ bankId, className }: { bankId: string; className?: string }) {
  const { lang } = useT();
  const watches = useWatches();
  if (!Object.hasOwn(watches, bankId)) return null;
  return (
    <span className={cn("inline-flex items-center gap-1 text-[11px] font-medium leading-tight text-base-content", className)}>
      <BellRing className="size-3 shrink-0" aria-hidden />
      {bankCopy(lang).watching}
    </span>
  );
}
