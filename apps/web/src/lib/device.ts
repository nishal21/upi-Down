const KEY = "upidown-device";
let memoryId: string | null = null;

function newId(): string {
  try {
    if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  } catch {}
  try {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2) + "-" + Math.random().toString(36).slice(2);
  }
}

/** Random per-install id. Never tied to a person; the server only sees a daily-salted hash. */
export function deviceId(): string {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved && saved.length >= 8 && saved.length <= 64) {
      memoryId = saved;
      return saved;
    }
  } catch {}
  memoryId ??= newId();
  try {
    localStorage.setItem(KEY, memoryId);
  } catch {
    // Keep the same id for this session if storage is blocked or full.
  }
  return memoryId;
}
