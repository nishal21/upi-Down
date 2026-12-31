"use client";

import { useEffect } from "react";
import { bindBackButton, detectNative, ensureNativeSafeArea, syncStatusBar } from "@/lib/native";
import { bindSystemTheme } from "@/lib/theme";

export function SwRegister() {
  useEffect(() => {
    const offTheme = bindSystemTheme();
    let offBack: (() => void) | undefined;
    let cancelled = false;
    let timer: number | undefined;
    let controllerChanged: (() => void) | undefined;
    const onOrientation = () => {
      try {
        ensureNativeSafeArea();
      } catch {}
    };

    if (detectNative()) {
      onOrientation();
      const dark = document.documentElement.dataset.theme !== "upidown-light";
      void syncStatusBar(dark ? "dark" : "light");
      void bindBackButton()
        .then((off) => {
          if (cancelled) off?.();
          else offBack = off;
        })
        .catch(() => {});
      window.addEventListener("orientationchange", onOrientation);
    } else if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      const send = () => {
        if (cancelled) return;
        try {
          const worker = navigator.serviceWorker.controller;
          if (!worker) return;
          const assets = performance
            .getEntriesByType("resource")
            .map((e) => e.name)
            .filter((n) => n.includes("/_next/static/") || n.includes("/icons/"));
          worker.postMessage({ type: "cache-current", page: location.pathname, assets: assets.slice(-200) });
        } catch {}
      };
      timer = window.setTimeout(send, 3000);
      controllerChanged = send;
      navigator.serviceWorker.addEventListener("controllerchange", send);
      navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .then(() => navigator.serviceWorker.ready)
        .then(() => {
          window.clearTimeout(timer);
          if (!cancelled) timer = window.setTimeout(send, 1500);
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
      offTheme();
      offBack?.();
      window.removeEventListener("orientationchange", onOrientation);
      window.clearTimeout(timer);
      if (controllerChanged) navigator.serviceWorker.removeEventListener("controllerchange", controllerChanged);
    };
  }, []);
  return null;
}
