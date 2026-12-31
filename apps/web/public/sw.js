const VERSION = "v2";
const SHELL = "upidown-shell-" + VERSION;
const ASSETS = "upidown-assets-" + VERSION;
const DATA = "upidown-data-" + VERSION;
const KNOWN = [SHELL, ASSETS, DATA];

async function trim(name, max) {
  try {
    const cache = await caches.open(name);
    const keys = await cache.keys();
    for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
  } catch {}
}

async function save(name, key, response, max) {
  try {
    if (!response || !response.ok || response.type === "opaque") return;
    const cache = await caches.open(name);
    // Refresh insertion order so frequently used entries survive trimming.
    await cache.delete(key);
    await cache.put(key, response);
    await trim(name, max);
  } catch {
    // A full or unavailable cache must not break the online page.
  }
}

function pageKey(input) {
  const url = new URL(typeof input === "string" ? input : input.url, self.location.origin);
  return new URL(url.pathname, self.location.origin).href;
}

async function cacheAsset(input) {
  const url = new URL(input, self.location.origin);
  if (url.origin !== self.location.origin) return;
  const cache = await caches.open(ASSETS);
  if (await cache.match(url.href)) return;
  try {
    const res = await fetch(url.href);
    if (res.ok) await cache.put(url.href, res);
  } catch {}
}

async function cachePage(input) {
  const key = pageKey(input);
  try {
    const res = await fetch(key, { cache: "no-cache" });
    if (!res.ok || !(res.headers.get("content-type") || "").includes("text/html")) return;
    const html = await res.clone().text();
    const shell = await caches.open(SHELL);
    await shell.put(key, res);
    const assets = new Set();
    const re = /(?:src|href)=["']([^"']+)["']/g;
    let m;
    while ((m = re.exec(html))) {
      const value = m[1].replace(/&amp;/g, "&");
      if (value.startsWith("/_next/static/") || value.startsWith("/icons/")) assets.add(value);
    }
    await Promise.all(Array.from(assets, cacheAsset));
    await trim(SHELL, 30);
  } catch {}
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      await cachePage("/");
      await Promise.all(["/icons/icon-192.png", "/icons/icon-512.png"].map(cacheAsset));
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith("upidown-") && !KNOWN.includes(k)).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || data.type !== "cache-current") return;
  event.waitUntil(
    (async () => {
      try {
        if (typeof data.page === "string") {
          const url = new URL(data.page, self.location.origin);
          if (url.origin === self.location.origin) {
            const shell = await caches.open(SHELL);
            if (!(await shell.match(pageKey(url.href)))) await cachePage(url.href);
          }
        }
        const assets = Array.isArray(data.assets) ? data.assets.slice(0, 200) : [];
        await Promise.all(
          assets
            .filter((a) => {
              try {
                const u = new URL(a, self.location.origin);
                return u.origin === self.location.origin && (u.pathname.startsWith("/_next/static/") || u.pathname.startsWith("/icons/"));
              } catch {
                return false;
              }
            })
            .map((a) => cacheAsset(a)),
        );
        await trim(ASSETS, 300);
      } catch {}
    })(),
  );
});

function offlineCopy(cached) {
  if (!cached) return new Response("", { status: 503, statusText: "Offline" });
  const headers = new Headers(cached.headers);
  headers.set("x-upidown-offline", "1");
  headers.delete("content-encoding");
  headers.delete("content-length");
  return new Response(cached.body, { status: 200, headers });
}

async function statusResponse(event) {
  const key = new URL(event.request.url);
  key.search = "";
  const cacheKey = key.href;
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = setTimeout(() => controller && controller.abort(), 10000);
  try {
    const res = await fetch(event.request.url, {
      cache: "no-store",
      credentials: "same-origin",
      mode: "cors",
      signal: controller ? controller.signal : undefined,
    });
    if (!res.ok) throw new Error("Status request failed");
    const text = await res.clone().text();
    try {
      const data = JSON.parse(text);
      if (data && Array.isArray(data.banks) && typeof data.updatedAt === "string") {
        event.waitUntil(save(DATA, cacheKey, new Response(text, { headers: { "content-type": "application/json" } }), 4));
      }
    } catch {}
    return res;
  } catch {
    try {
      const cache = await caches.open(DATA);
      return offlineCopy(await cache.match(cacheKey));
    } catch {
      return offlineCopy(null);
    }
  } finally {
    clearTimeout(timer);
  }
}

async function navigation(event) {
  const key = pageKey(event.request);
  const shell = await caches.open(SHELL);
  const network = fetch(event.request).then((res) => {
    if (res.ok && (res.headers.get("content-type") || "").includes("text/html")) {
      event.waitUntil(save(SHELL, key, res.clone(), 30));
    }
    return res;
  });
  // Don't leave this rejection unhandled if the slow-network fallback wins.
  network.catch(() => {});
  let timer;
  const slow = new Promise((resolve) => {
    timer = setTimeout(resolve, 6000, null);
  });
  try {
    const first = await Promise.race([network, slow]);
    if (first && first.status < 500) return first;
    const cached = await shell.match(key);
    if (cached) return cached;
    if (first) return first;
    const home = await shell.match(pageKey("/"));
    // Fall back only to a cached copy; otherwise keep waiting for the real page.
    if (home) return home;
    return await network;
  } catch {
    return (
      (await shell.match(key)) ||
      (await shell.match(pageKey("/"))) ||
      new Response("You're offline.", { status: 503, headers: { "content-type": "text/plain; charset=utf-8" } })
    );
  } finally {
    clearTimeout(timer);
  }
}

function isStatusUrl(url) {
  if (url.pathname !== "/api/status") return false;
  return (
    url.origin === self.location.origin ||
    url.origin === "https://upidown.page" ||
    ["localhost", "127.0.0.1"].includes(url.hostname)
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET") return;

  if (isStatusUrl(url)) {
    event.respondWith(statusResponse(event));
    return;
  }
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(ASSETS);
        const hit = await cache.match(request);
        if (hit) return hit;
        const res = await fetch(request);
        if (res.ok) event.waitUntil(save(ASSETS, request, res.clone(), 300));
        return res;
      })(),
    );
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(navigation(event));
  }
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const bankId = event.notification.data && event.notification.data.bankId;
  const target =
    typeof bankId === "string" && /^[a-z0-9-]+$/.test(bankId) ? "/" + bankId + "-upi-down/" : "/";
  event.waitUntil(
    (async () => {
      const list = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of list) {
        try {
          await client.focus();
          if ("navigate" in client) await client.navigate(target);
          return;
        } catch {}
      }
      await self.clients.openWindow(target);
    })(),
  );
});
