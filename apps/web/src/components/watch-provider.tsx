"use client";

import { useEffect, type ReactNode } from "react";
import { toast } from "sonner";
import { BANK_BY_ID, type Status, type StatusSnapshot } from "@upi-down/shared";
import { alertText, checkPinned, pinnedAlerts, pullNativeAlerts, readBaseline, sendSystemNotification, type Alert } from "@/lib/alerts";
import { API_URL } from "@/lib/config";
import { readFavorites, useFavorites } from "@/lib/favorites";
import { featureCopy } from "@/lib/feature-copy";
import { useT, type Dict, type Lang } from "@/lib/i18n";
import { fetchWithTimeout, isSnapshot, useLive } from "@/lib/live";
import { isNative } from "@/lib/native";
import { devicePlugin } from "@/lib/native-device";
import { checkWatches, readWatches, refreshWatches, subscribeWatches, WATCH_KEY } from "@/lib/watches";

let queue: Promise<void> = Promise.resolve();
let latest: StatusSnapshot | null = null;
let display: { lang: Lang; t: Dict } | null = null;
let lastSync = "";

function enqueue(fn: () => Promise<void>) {
  queue = queue.then(fn).catch(() => {});
  return queue;
}

function show(alert: Alert, system: boolean) {
  const bank = BANK_BY_ID[alert.bankId];
  if (!bank) return;
  const { title, body } = alertText(alert.bankId, alert.kind, display?.lang);
  toast(title, { description: body });
  if (system) void sendSystemNotification(alert.bankId, title, body);
}

async function syncNative(force = false) {
  const device = await devicePlugin();
  if (!device) return;
  const lang = display?.lang ?? "en";
  const f = featureCopy(lang);
  const watches = readWatches();
  const pinned = readFavorites();
  const banks: Record<string, { short: string }> = {};
  for (const id of ["sbi", "hdfc", "icici", "axis", ...pinned, ...Object.keys(watches)]) {
    if (BANK_BY_ID[id]) banks[id] = { short: BANK_BY_ID[id].short };
  }
  const status: Record<Status, string> = display?.t.status ?? { down: "Down", slow: "Slow", ok: "Working", unknown: "No reports" };
  const state = JSON.stringify({
    api: API_URL,
    watched: watches,
    pinned,
    pinnedAlerts: pinnedAlerts.read(),
    pinnedBaseline: readBaseline(),
    banks,
    labels: {
      ...status,
      upTitle: f("upTitle"),
      downTitle: f("downTitle"),
      upBody: f("upBody"),
      downBody: f("downBody"),
      channel: f("pinnedAlerts"),
      noData: f("offlineNone"),
      updated: display?.t.updated ?? "updated",
    },
  });
  const snapshot = latest
    ? JSON.stringify({
        updatedAt: latest.updatedAt,
        statuses: Object.fromEntries(latest.banks.map((b) => [b.id, b.status])),
      })
    : undefined;
  const key = state + "|" + (snapshot ?? "");
  if (!force && key === lastSync) return;
  try {
    await device.sync(snapshot ? { state, snapshot } : { state });
    lastSync = key;
  } catch {
    lastSync = "";
  }
}

async function restoreNative() {
  const delivered = await pullNativeAlerts();
  for (const a of delivered) show(a, false);
}

function processSnapshot(snapshot: StatusSnapshot) {
  return enqueue(async () => {
    if (isNative() && document.visibilityState !== "visible") return;
    await restoreNative();
    latest = snapshot;
    const merged = new Map<string, Alert>();
    for (const a of [...checkWatches(snapshot), ...checkPinned(snapshot)]) merged.set(a.bankId, a);
    for (const a of merged.values()) show(a, true);
    await syncNative();
  });
}

function hasAlerts() {
  return Object.keys(readWatches()).length > 0 || (pinnedAlerts.read() && readFavorites().length > 0);
}

function Watcher() {
  const { snapshot, stale } = useLive();
  const { lang, t } = useT();

  useEffect(() => {
    display = { lang, t };
    if (isNative()) {
      void enqueue(async () => {
        await restoreNative();
        await syncNative();
      });
    }
  }, [lang, t]);

  useEffect(() => {
    if (snapshot && !stale) void processSnapshot(snapshot);
  }, [snapshot, stale]);

  // The shared live connection closes in background tabs. Keep checking watched banks there.
  useEffect(() => {
    let stopped = false;
    let busy = false;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible" || busy || isNative()) return;
      if (!hasAlerts()) return;
      busy = true;
      void fetchWithTimeout(API_URL + "/api/status", { cache: "no-store" })
        .then(async (r) => {
          if (!r.ok || r.headers.get("x-upidown-offline") === "1") return null;
          return (await r.json()) as unknown;
        })
        .then((s) => {
          if (!stopped && isSnapshot(s)) void processSnapshot(s);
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

  useEffect(() => {
    if (!isNative()) return;
    let timer: number | undefined;
    const scheduleSync = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void enqueue(async () => {
          await restoreNative();
          await syncNative();
        });
      }, 100);
    };
    const offWatches = subscribeWatches(scheduleSync);
    window.addEventListener("upidown-alerts", scheduleSync);
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        void enqueue(async () => {
          await restoreNative();
          await syncNative(true);
        });
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(timer);
      offWatches();
      window.removeEventListener("upidown-alerts", scheduleSync);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return null;
}

export function WatchProvider({ children }: { children: ReactNode }) {
  const { favorites } = useFavorites();
  const enabled = pinnedAlerts.use();

  useEffect(() => {
    if (isNative()) window.dispatchEvent(new Event("upidown-alerts"));
  }, [favorites, enabled]);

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
      <Watcher />
      {children}
    </>
  );
}
