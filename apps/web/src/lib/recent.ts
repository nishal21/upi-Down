"use client";

const KEY = "upidown-recent-banks";
const MAX = 4;

export function getRecentBanks(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string").slice(0, MAX) : [];
  } catch {
    return [];
  }
}

export function recordRecentBank(id: string) {
  if (typeof window === "undefined" || !id) return;
  try {
    const next = [id, ...getRecentBanks().filter((x) => x !== id)].slice(0, MAX);
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
}
