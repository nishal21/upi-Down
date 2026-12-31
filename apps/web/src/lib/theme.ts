"use client";

import { createStored } from "./store";

export type Theme = "dark" | "light";

function systemTheme(): Theme {
  try {
    return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  } catch {
    return "dark";
  }
}

const stored = createStored<Theme>("upidown-theme", "dark", systemTheme);

function applyTheme(t: Theme) {
  document.documentElement.dataset.theme = "upidown-" + t;
  document.documentElement.style.colorScheme = t;
  const meta = document.querySelector('meta[name="theme-color"]');
  meta?.setAttribute("content", t === "light" ? "#f4efe3" : "#0f110e");
  import("./native")
    .then((n) => n.syncStatusBar(t))
    .catch(() => {});
}

export const THEME_SCRIPT = `try{var d=document.documentElement,t=null;try{t=JSON.parse(localStorage.getItem("upidown-theme")||"null")}catch(e){}if(t!=="dark"&&t!=="light"){t=window.matchMedia&&window.matchMedia("(prefers-color-scheme: light)").matches?"light":"dark"}d.dataset.theme="upidown-"+t;d.style.colorScheme=t;var l=null;try{l=JSON.parse(localStorage.getItem("upidown-lang")||"null")}catch(e){}if(typeof l==="string"&&/^[a-z]{2}$/.test(l)){d.lang=l+"-IN";d.dir=l==="ur"?"rtl":"ltr"}var host="";try{host=location.hostname||""}catch(e){}var cap=window.Capacitor;var native=(cap&&typeof cap.isNativePlatform==="function"&&cap.isNativePlatform())||(host==="app.upidown.page"||host==="app.upidown.nishal.dev");if(native){d.classList.add("native");var ob=localStorage.getItem("upidown-onboarded");if(ob!=="true")d.classList.add("needs-onboard");var seen="";try{seen=sessionStorage.getItem("upidown-splash-seen")||""}catch(e){}if(seen!=="1"){d.classList.add("needs-splash");var cover=document.createElement("div");cover.id="upidown-boot-cover";cover.setAttribute("aria-hidden","true");cover.style.cssText="position:fixed;inset:0;z-index:2147483646;background:#0f110e";(document.body||d).appendChild(cover)}if(!d.style.getPropertyValue("--safe-area-inset-top")){d.style.setProperty("--safe-area-inset-top","32px");d.style.setProperty("--safe-area-inset-bottom","20px")}}}catch(e){}`;

export function useTheme() {
  const saved = stored.use();
  const theme: Theme = saved === "light" ? "light" : "dark";
  const setTheme = (t: Theme) => {
    stored.set(t);
    applyTheme(t);
  };
  return { theme, setTheme, toggle: () => setTheme(theme === "dark" ? "light" : "dark") };
}

/** Follow the system theme until the user picks one with the toggle. */
export function bindSystemTheme(): () => void {
  if (typeof window.matchMedia !== "function") return () => {};
  const media = window.matchMedia("(prefers-color-scheme: light)");
  const change = () => {
    let explicit = false;
    try {
      const raw = localStorage.getItem("upidown-theme");
      explicit = raw === '"dark"' || raw === '"light"';
    } catch {}
    const t = explicit ? stored.read() : systemTheme();
    const next: Theme = t === "light" ? "light" : "dark";
    if (!explicit) stored.setTransient(next);
    applyTheme(next);
  };
  if (typeof media.addEventListener === "function") {
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }
  media.addListener(change);
  return () => media.removeListener(change);
}
