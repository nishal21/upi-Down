"use client";

import { BANK_BY_ID, type Status, type StatusSnapshot } from "@upi-down/shared";
import { readFavorites } from "./favorites";
import { featureCopy } from "./feature-copy";
import { LANGS, type Lang } from "./i18n";
import { isNative } from "./native";
import { devicePlugin, hashId } from "./native-device";
import { createStored } from "./store";
import { getWatch, stopWatching, type SavedWatch } from "./watches";

type Baseline = Record<string, Status>;
export interface Alert {
  bankId: string;
  kind: "recovered" | "down";
  notifications: boolean;
}

export const pinnedAlerts = createStored<boolean>("upidown-pinned-alerts", false);
const BASELINE_KEY = "upidown-pinned-baseline";
let baselineMemory: Baseline = {};

const isStatus = (s: unknown): s is Status => s === "down" || s === "slow" || s === "ok" || s === "unknown";

function parseObject(raw: string | null): Record<string, unknown> {
  try {
    const v: unknown = raw ? JSON.parse(raw) : null;
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function cleanBaseline(v: Record<string, unknown>): Baseline {
  const out: Baseline = {};
  for (const [id, s] of Object.entries(v)) if (isStatus(s)) out[id] = s;
  return out;
}

export function readBaseline(): Baseline {
  try {
    const raw = localStorage.getItem(BASELINE_KEY);
    if (raw !== null) return cleanBaseline(parseObject(raw));
  } catch {}
  return baselineMemory;
}

export function saveBaseline(b: Baseline) {
  baselineMemory = b;
  try {
    localStorage.setItem(BASELINE_KEY, JSON.stringify(b));
  } catch {}
}

export function currentLang(): Lang {
  try {
    const raw = localStorage.getItem("upidown-lang");
    const value: unknown = raw ? JSON.parse(raw) : null;
    if (LANGS.some((l) => l.code === value)) return value as Lang;
  } catch {}
  return "en";
}

export function checkPinned(snapshot: StatusSnapshot): Alert[] {
  const prev = readBaseline();
  const next: Baseline = {};
  const alerts: Alert[] = [];
  if (!pinnedAlerts.read()) {
    if (Object.keys(prev).length) saveBaseline({});
    return alerts;
  }
  const byId = new Map(snapshot.banks.map((b) => [b.id, b.status]));
  for (const id of readFavorites()) {
    const now = byId.get(id) ?? "unknown";
    const before = Object.hasOwn(prev, id) ? prev[id] : undefined;
    if (before !== undefined) {
      const recovered = (before === "down" || before === "slow") && now === "ok";
      const wentDown = before !== "down" && now === "down";
      if (recovered || wentDown) alerts.push({ bankId: id, kind: recovered ? "recovered" : "down", notifications: true });
    }
    next[id] = (before === "down" || before === "slow") && now === "unknown" ? before : now;
  }
  if (JSON.stringify(prev) !== JSON.stringify(next)) saveBaseline(next);
  return alerts;
}

export function setPinnedAlerts(enabled: boolean, snapshot: StatusSnapshot | null) {
  const base: Baseline = {};
  if (enabled && snapshot) {
    for (const id of readFavorites()) {
      base[id] = snapshot.banks.find((b) => b.id === id)?.status ?? "unknown";
    }
  }
  saveBaseline(base);
  pinnedAlerts.set(enabled);
}

export async function notificationPermission(request: boolean): Promise<"granted" | "denied" | "default" | "unsupported"> {
  try {
    if (isNative()) {
      const { LocalNotifications } = await import("@capacitor/local-notifications");
      let p = await LocalNotifications.checkPermissions();
      if (request && (p.display === "prompt" || p.display === "prompt-with-rationale")) {
        p = await LocalNotifications.requestPermissions();
      }
      return p.display === "granted" ? "granted" : p.display === "denied" ? "denied" : "default";
    }
    if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
    if (request && Notification.permission === "default") return await Notification.requestPermission();
    return Notification.permission;
  } catch {
    return "unsupported";
  }
}

export function alertText(bankId: string, kind: Alert["kind"], lang: Lang = currentLang()) {
  const f = featureCopy(lang);
  const bank = BANK_BY_ID[bankId]?.short ?? bankId;
  return {
    title: f(kind === "recovered" ? "upTitle" : "downTitle", { bank }),
    body: f(kind === "recovered" ? "upBody" : "downBody", { bank }),
  };
}

export async function sendSystemNotification(bankId: string, title: string, body: string) {
  try {
    if ((await notificationPermission(false)) !== "granted") return;
    if (isNative()) {
      const { LocalNotifications } = await import("@capacitor/local-notifications");
      await LocalNotifications.createChannel({
        id: "bank-alerts",
        name: featureCopy(currentLang())("pinnedAlerts"),
        importance: 3,
      });
      await LocalNotifications.schedule({
        notifications: [
          {
            id: hashId(bankId),
            title,
            body,
            channelId: "bank-alerts",
            smallIcon: "ic_notification",
            autoCancel: true,
            isExactNotification: false,
            extra: { action: "bank:" + bankId },
          },
        ],
      });
      return;
    }
    const options = { body, icon: "/icons/icon-192.png", tag: "upidown-watch-" + bankId, data: { bankId } };
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration().catch(() => undefined);
      if (reg?.active) {
        await reg.showNotification(title, options);
        return;
      }
    }
    const n = new Notification(title, options);
    n.onclick = () => {
      window.focus();
      window.location.assign("/" + bankId + "-upi-down/");
      n.close();
    };
  } catch {
    // The in-app message still shows if the system cannot deliver a notification.
  }
}

/** Apply alerts already delivered by Android while the app was closed. */
export async function pullNativeAlerts(): Promise<Alert[]> {
  const device = await devicePlugin();
  if (!device) return [];
  const out: Alert[] = [];
  try {
    const pulled = await device.pull();
    const pending = parseObject(pulled.pending);
    for (const [id, value] of Object.entries(pending)) {
      const e = value as { kind?: unknown; since?: unknown } | null;
      const watch: SavedWatch | undefined = getWatch(id);
      if (e && watch && (e.kind === "down" || e.kind === "recovered") && watch.since === e.since) {
        stopWatching(id);
        out.push({ bankId: id, kind: e.kind, notifications: false });
      }
    }
    if (pulled.backgroundChanged && pinnedAlerts.read()) {
      saveBaseline(cleanBaseline(parseObject(pulled.pinnedBaseline)));
    }
    if (pulled.backgroundChanged || Object.keys(pending).length > 0) {
      await device.acknowledge({ pending: pulled.pending });
    }
  } catch {}
  return out;
}
