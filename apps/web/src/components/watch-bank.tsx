"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, BellRing } from "lucide-react";
import { toast } from "sonner";
import { BANK_BY_ID, type Status } from "@upi-down/shared";
import { useLive } from "@/lib/live";

export function WatchBank({ bankId }: { bankId: string }) {
  const { snapshot } = useLive();
  const bank = BANK_BY_ID[bankId];
  const currentStatus: Status = snapshot?.banks.find((b) => b.id === bankId)?.status ?? "unknown";
  const [watching, setWatching] = useState(false);
  const startStatusRef = useRef<Status>(currentStatus);

  useEffect(() => {
    if (!watching || !bank) return;
    const prev = startStatusRef.current;
    const recovered = (prev === "down" || prev === "slow") && currentStatus === "ok";
    const wentDown = prev !== "down" && currentStatus === "down";
    if (!recovered && !wentDown) return;

    const title = recovered ? `${bank.short} UPI looks back up` : `${bank.short} UPI looks down`;
    const body = recovered
      ? `Failed payment reports for ${bank.name} have dropped back to normal.`
      : `People are reporting failed UPI payments on ${bank.name} right now.`;

    toast(title, { description: body });
    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
      try {
        new Notification(title, { body, icon: "/icons/icon-192.png" });
      } catch {}
    }
    setWatching(false);
  }, [watching, currentStatus, bank]);

  async function toggleWatch() {
    if (watching) {
      setWatching(false);
      toast("Stopped watching " + (bank?.short ?? "bank"));
      return;
    }
    startStatusRef.current = currentStatus;
    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") {
      try {
        await Notification.requestPermission();
      } catch {}
    }
    setWatching(true);
    const goal = currentStatus === "down" || currentStatus === "slow" ? "when it recovers" : "if it goes down";
    toast.success(`Watching ${bank?.short ?? "bank"}: we will alert you ${goal} while this tab is open.`);
  }

  if (!bank) return null;

  const label = watching
    ? "Watching live"
    : currentStatus === "down" || currentStatus === "slow"
      ? "Notify when back"
      : "Watch status";

  return (
    <button
      type="button"
      onClick={() => void toggleWatch()}
      aria-pressed={watching}
      className={
        watching
          ? "inline-flex min-h-[44px] items-center gap-1.5 rounded-[3px] border border-ok/50 bg-ok/15 px-3.5 text-xs font-semibold text-ok transition-colors"
          : "inline-flex min-h-[44px] items-center gap-1.5 rounded-[3px] border border-base-300 px-3.5 text-xs font-semibold text-base-content transition-colors hover:border-base-content"
      }
    >
      {watching ? <BellRing className="size-3.5" aria-hidden /> : <Bell className="size-3.5" aria-hidden />}
      {label}
    </button>
  );
}
