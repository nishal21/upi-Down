"use client";

import { useEffect } from "react";
import { bindBackButton, detectNative, ensureNativeSafeArea, syncStatusBar } from "@/lib/native";
import { bindSystemTheme } from "@/lib/theme";

export function SwRegister() {
  useEffect(() => {
    const offTheme = bindSystemTheme();
    let offBack: (() => void) | undefined;
    let cancelled = false;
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
      navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {});
    }
    return () => {
      cancelled = true;
      offTheme();
      offBack?.();
      window.removeEventListener("orientationchange", onOrientation);
    };
  }, []);
  return null;
}
