"use client";

import { useEffect, type ReactNode } from "react";
import { toast } from "sonner";
import { BANK_BY_ID, type StatusSnapshot } from "@upi-down/shared";
import { API_URL } from "@/lib/config";
import { useLive } from "@/lib/live";
import { checkWatches, readWatches, refreshWatches, useWatches, WATCH_KEY } from "@/lib/watches";

function sendSystemNotification(bankId: string, title: string, body: string) {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const options = { body, icon: "/icons/icon-192.png", tag: "upidown-watch-" + bankId };
  try {
    new Notification(title, options);
  } catch {
    // Mobile Chrome only allows notifications from a service worker.
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker
        .getRegistration()
        .then((reg) => reg?.showNotification(title, options))
        .catch(() => {});
    }
  }
}

function processSnapshot(snapshot: StatusSnapshot) {
  for (const alert of checkWatches(snapshot)) {
    const bank = BANK_BY_ID[alert.bankId];
    if (!bank) continue;
    const recovered = alert.kind === "recovered";
    const title = recovered ? bank.short + " UPI looks back up" : bank.short + " UPI looks down";
    const body = recovered
      ? "Failed payment reports for " + bank.name + " have dropped back to normal."
      : "People are reporting failed UPI payments on " + bank.name + " right now.";
    toast(title, { description: body });
    sendSystemNotification(alert.bankId, title, body);
  }
}

function Watcher() {
  const { snapshot, stale } = useLive();

  useEffect(() => {
    if (snapshot && !stale) processSnapshot(snapshot);
  }, [snapshot, stale]);

  // The shared live connection closes in background tabs. Keep checking watched banks there.
  useEffect(() => {
    let stopped = false;
    let busy = false;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible" || busy) return;
      if (Object.keys(readWatches()).length === 0) return;
      busy = true;
      void fetch(API_URL + "/api/status", { cache: "no-store" })
        .then((r) => (r.ok ? (r.json() as Promise<StatusSnapshot>) : null))
        .then((s) => {
          if (!stopped && s && Array.isArray(s.banks)) processSnapshot(s);
        })
        .catch(() => {})
        .finally(() => {
          busy = false;
        });
    }, 60_000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, []);

  return null;
}

export function WatchProvider({ children }: { children: ReactNode }) {
  const watches = useWatches();

  useEffect(() => {
    refreshWatches();
    const onPageShow = () => {
      refreshWatches();
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === WATCH_KEY || e.key === null) refreshWatches();
    };
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  return (
    <>
      {Object.keys(watches).length > 0 && <Watcher />}
      {children}
    </>
  );
}
