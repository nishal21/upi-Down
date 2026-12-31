"use client";

import { useSyncExternalStore } from "react";
import type { ApiError, ReportBody, ReportResult, StatusSnapshot } from "@upi-down/shared";
import { API_URL } from "./config";

export type Connection = "connecting" | "live" | "polling" | "offline";

interface LiveState {
  snapshot: StatusSnapshot | null;
  connection: Connection;
  /** Snapshot came from the on-device cache, or the latest request failed. */
  stale: boolean;
}

const CACHE_KEY = "upidown-last-status";
const REQUEST_TIMEOUT = 12_000;
const listeners = new Set<() => void>();

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function isEntity(v: unknown): boolean {
  if (!isObject(v) || typeof v.id !== "string" || typeof v.total !== "number" || !Number.isFinite(v.total)) return false;
  if (!["down", "slow", "ok", "unknown"].includes(String(v.status))) return false;
  if (!Array.isArray(v.spark) || !v.spark.every((n) => typeof n === "number" && Number.isFinite(n))) return false;
  const c = v.counts;
  return isObject(c) && ["failed", "pending", "slow"].every((k) => typeof c[k] === "number" && Number.isFinite(c[k]));
}

export function isSnapshot(v: unknown): v is StatusSnapshot {
  if (!isObject(v)) return false;
  return (
    typeof v.updatedAt === "string" &&
    Number.isFinite(Date.parse(v.updatedAt)) &&
    Array.isArray(v.banks) &&
    v.banks.every(isEntity) &&
    Array.isArray(v.apps) &&
    v.apps.every(isEntity) &&
    Array.isArray(v.recent)
  );
}

function parseSnapshot(raw: string): StatusSnapshot {
  const value: unknown = JSON.parse(raw);
  if (!isSnapshot(value)) throw new Error("Invalid status data");
  return value;
}

function readCache(): StatusSnapshot | null {
  try {
    const cached = localStorage.getItem(CACHE_KEY);
    if (!cached) return null;
    return parseSnapshot(cached);
  } catch {
    return null;
  }
}

let state: LiveState =
  typeof window !== "undefined"
    ? (() => {
        const snap = readCache();
        return { snapshot: snap, connection: "connecting" as Connection, stale: !!snap };
      })()
    : { snapshot: null, connection: "connecting", stale: false };

let started = false;
let source: EventSource | null = null;
let pollTimer: ReturnType<typeof setTimeout> | null = null;
let inflight: Promise<void> | null = null;
let controller: AbortController | null = null;
let failures = 0;
let sseFailures = 0;
let nextSseAttempt = 0;
let queueRefresh = false;

const visible = () => typeof document === "undefined" || document.visibilityState === "visible";
const backoff = (n: number, base: number, max: number) =>
  Math.min(max, base * Math.pow(2, Math.min(n, 6))) * (0.85 + Math.random() * 0.3);

function emit(patch: Partial<LiveState>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function accept(snapshot: StatusSnapshot) {
  // A slow poll must not replace a newer snapshot already received over SSE.
  if (state.snapshot && !state.stale && Date.parse(snapshot.updatedAt) < Date.parse(state.snapshot.updatedAt)) {
    emit({ stale: false });
    return;
  }
  failures = 0;
  emit({ snapshot, stale: false });
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot));
  } catch {
    try {
      localStorage.removeItem(CACHE_KEY);
      localStorage.setItem(
        CACHE_KEY,
        JSON.stringify({
          ...snapshot,
          recent: [],
          banks: snapshot.banks.map((b) => ({ ...b, spark: [] })),
        }),
      );
    } catch {
      try {
        localStorage.removeItem(CACHE_KEY);
      } catch {}
    }
  }
}

/** Fetch with a timeout that also works on older Android WebViews. */
export async function fetchWithTimeout(url: string, init: RequestInit = {}, timeout = REQUEST_TIMEOUT): Promise<Response> {
  const c = typeof AbortController !== "undefined" ? new AbortController() : null;
  const outer = init.signal;
  const abort = () => c?.abort();
  if (outer) {
    if (outer.aborted) abort();
    else outer.addEventListener("abort", abort);
  }
  const timer = setTimeout(abort, timeout);
  try {
    const res = await fetch(url, c ? { ...init, signal: c.signal } : init);
    // Read the body before clearing the timer so a stalled response body also times out.
    const body = await res.text();
    return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
  } finally {
    clearTimeout(timer);
    if (outer) outer.removeEventListener("abort", abort);
  }
}

function clearPollTimer() {
  if (pollTimer) clearTimeout(pollTimer);
  pollTimer = null;
}

function schedule(ms: number) {
  clearPollTimer();
  if (visible()) pollTimer = setTimeout(tick, ms);
}

function closeSource() {
  if (source) {
    source.onerror = null;
    source.close();
    source = null;
  }
}

function wantsStream() {
  return typeof EventSource !== "undefined" && !state.snapshot?.degraded && Date.now() >= nextSseAttempt;
}

function poll(): Promise<void> {
  clearPollTimer();
  if (inflight) return inflight;
  const c = typeof AbortController !== "undefined" ? new AbortController() : null;
  controller = c;
  const task = (async () => {
    let fromOfflineCopy = false;
    try {
      const res = await fetchWithTimeout(API_URL + "/api/status", { cache: "no-store", signal: c?.signal });
      if (!res.ok) throw new Error(String(res.status));
      const snap = parseSnapshot(await res.text());
      if (c?.signal.aborted) return;
      if (res.headers.get("x-upidown-offline") === "1") {
        fromOfflineCopy = true;
        if (!state.snapshot) emit({ snapshot: snap, stale: true, connection: "offline" });
        else emit({ stale: true, connection: "offline" });
        throw new Error("Offline copy");
      }
      accept(snap);
      failures = 0;
      if (!source) emit({ connection: "polling" });
      if (!source || state.connection !== "live") schedule(snap.degraded ? 60_000 : 30_000);
    } catch {
      if (c?.signal.aborted) return;
      const offline = typeof navigator !== "undefined" && navigator.onLine === false;
      emit({
        connection: offline || failures >= 1 || fromOfflineCopy ? "offline" : "polling",
        stale: true,
      });
      schedule(backoff(failures, 5_000, 60_000));
      failures += 1;
    } finally {
      inflight = null;
      controller = null;
      if (queueRefresh) {
        queueRefresh = false;
        if (visible()) void poll();
      }
    }
  })();
  inflight = task;
  return task;
}

function streamFailed(es: EventSource) {
  if (source !== es) return;
  closeSource();
  sseFailures += 1;
  // After repeated failures, poll for a while and then try the live stream again.
  if (sseFailures >= 2) nextSseAttempt = Date.now() + backoff(sseFailures - 2, 30_000, 300_000);
  void poll();
}

function connect() {
  if (!visible() || source) return;
  let es: EventSource;
  try {
    es = new EventSource(API_URL + "/api/status/stream");
  } catch {
    nextSseAttempt = Date.now() + 60_000;
    if (!inflight) schedule(30_000);
    return;
  }
  source = es;
  es.addEventListener("status", (e) => {
    if (source !== es) return;
    try {
      const snap = parseSnapshot((e as MessageEvent).data as string);
      accept(snap);
      failures = 0;
      sseFailures = 0;
      nextSseAttempt = 0;
      clearPollTimer();
      emit({ connection: "live" });
    } catch {
      streamFailed(es);
    }
  });
  es.onerror = () => streamFailed(es);
}

function tick() {
  if (!visible()) return;
  void poll().then(() => {
    if (visible() && !source && failures === 0 && wantsStream()) connect();
  });
}

function disconnect() {
  closeSource();
  clearPollTimer();
  controller?.abort();
}

function reconnect() {
  if (!visible()) return;
  sseFailures = 0;
  nextSseAttempt = 0;
  if (inflight) {
    const current = inflight;
    void current.then(() => {
      if (visible() && !source) tick();
    });
  } else tick();
}

function start() {
  if (started) return;
  started = true;
  if (!state.snapshot) {
    const cached = readCache();
    if (cached) emit({ snapshot: cached, stale: true });
  }
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    emit({ connection: "offline", stale: true });
  }
  tick();

  // Close the stream when the app is in the background: saves battery and VPS connections.
  document.addEventListener("visibilitychange", () => {
    if (visible()) reconnect();
    else disconnect();
  });
  window.addEventListener("pageshow", () => {
    if (visible() && (!source || state.stale)) reconnect();
  });
  window.addEventListener("online", reconnect);
  window.addEventListener("offline", () => {
    disconnect();
    emit({ connection: "offline", stale: true });
    schedule(15_000);
  });
}

/** Kick off status polling before Home mounts (e.g. during onboarding). */
export function warmLive() {
  start();
}

export function refreshLive() {
  if (!started) {
    start();
    return;
  }
  reconnect();
}

function subscribe(l: () => void) {
  listeners.add(l);
  start();
  return () => listeners.delete(l);
}

const SERVER_STATE: LiveState = { snapshot: null, connection: "connecting", stale: false };

export function useLive(): LiveState {
  return useSyncExternalStore(subscribe, () => state, () => SERVER_STATE);
}

export async function sendReport(body: ReportBody): Promise<ReportResult | ApiError> {
  try {
    const res = await fetchWithTimeout(
      API_URL + "/api/report",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      },
      20_000,
    );
    const data = (await res.json()) as ReportResult | ApiError;
    if (!isObject(data) || typeof data.ok !== "boolean") return { ok: false, error: "server" };
    if (data.ok) {
      if (!isEntity(data.bank)) return { ok: false, error: "server" };
      if (inflight) queueRefresh = true;
      else void poll();
    }
    return data;
  } catch {
    return { ok: false, error: "server" };
  }
}
