"use client";

import { useSyncExternalStore } from "react";
import type { Status, StatusSnapshot } from "@upi-down/shared";

export const WATCH_KEY = "upidown-watched-banks";

export interface SavedWatch {
  /** Status when the user started watching. Null until the first status arrives. */
  startStatus: Status | null;
  since: number;
  notifications: boolean;
}

type Watches = Record<string, SavedWatch>;

const EMPTY: Watches = {};
const listeners = new Set<() => void>();
let cache: Watches = EMPTY;
let lastRaw: string | null | undefined;
let memoryOnly = false;

const isStatus = (v: unknown): v is Status => v === "down" || v === "slow" || v === "ok" || v === "unknown";

function parse(raw: string | null): Watches {
  if (raw === null) return EMPTY;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return EMPTY;
    const out: Watches = {};
    for (const [id, entry] of Object.entries(value)) {
      if (!entry || typeof entry !== "object") continue;
      const e = entry as Partial<SavedWatch>;
      out[id] = {
        startStatus: isStatus(e.startStatus) ? e.startStatus : null,
        since: typeof e.since === "number" ? e.since : 0,
        notifications: e.notifications === true,
      };
    }
    return out;
  } catch {
    return EMPTY;
  }
}

/** Always compare with localStorage so other tabs and remounts see the saved value. */
export function readWatches(): Watches {
  if (typeof window === "undefined") return EMPTY;
  if (memoryOnly) return cache;
  try {
    const raw = localStorage.getItem(WATCH_KEY);
    if (raw !== lastRaw) {
      lastRaw = raw;
      cache = parse(raw);
    }
  } catch {
    // Storage can be unavailable in private or restricted web views.
  }
  return cache;
}

function write(next: Watches) {
  cache = next;
  try {
    const raw = JSON.stringify(next);
    localStorage.setItem(WATCH_KEY, raw);
    lastRaw = raw;
    memoryOnly = false;
  } catch {
    memoryOnly = true;
  }
  listeners.forEach((l) => l());
}

export function refreshWatches() {
  readWatches();
  listeners.forEach((l) => l());
}

export function subscribeWatches(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === WATCH_KEY || e.key === null) refreshWatches();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

export function getWatch(bankId: string): SavedWatch | undefined {
  const watches = readWatches();
  return Object.hasOwn(watches, bankId) ? watches[bankId] : undefined;
}

function remove(watches: Watches, bankId: string): Watches {
  const next = { ...watches };
  delete next[bankId];
  return next;
}

export function startWatching(bankId: string, status: Status | null) {
  const permission = typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted";
  write({
    ...readWatches(),
    [bankId]: { startStatus: status, since: Date.now(), notifications: permission },
  });
}

export function stopWatching(bankId: string) {
  if (!getWatch(bankId)) return;
  write(remove(readWatches(), bankId));
}

export function setWatchNotifications(bankId: string, notifications: boolean) {
  const current = getWatch(bankId);
  if (!current || current.notifications === notifications) return;
  write({ ...readWatches(), [bankId]: { ...current, notifications } });
}

export interface WatchAlert {
  bankId: string;
  kind: "recovered" | "down";
  notifications: boolean;
}

/** Consume alerts once, removing the watch before notifying so remounts cannot repeat it. */
export function checkWatches(snapshot: StatusSnapshot): WatchAlert[] {
  const watches = readWatches();
  const byId = new Map(snapshot.banks.map((b) => [b.id, b.status]));
  let next = watches;
  const alerts: WatchAlert[] = [];

  for (const [bankId, watch] of Object.entries(watches)) {
    const current: Status = byId.get(bankId) ?? "unknown";
    const prev = watch.startStatus;
    if (prev === null) {
      next = { ...next, [bankId]: { ...watch, startStatus: current } };
      continue;
    }
    const recovered = (prev === "down" || prev === "slow") && current === "ok";
    const wentDown = prev !== "down" && current === "down";
    if (recovered || wentDown) {
      next = remove(next, bankId);
      alerts.push({ bankId, kind: recovered ? "recovered" : "down", notifications: watch.notifications });
    }
  }
  if (next !== watches) write(next);
  return alerts;
}

export function useWatches(): Watches {
  return useSyncExternalStore(subscribeWatches, readWatches, () => EMPTY);
}
