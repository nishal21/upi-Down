"use client";

import Link from "next/link";
import { Languages, Moon, Sun, WifiOff } from "lucide-react";
import { Toggle } from "@/components/ui/toggle";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { LANGS, useT, type Lang } from "@/lib/i18n";
import { en } from "@/lib/locales/en";
import { refreshLive, useLive } from "@/lib/live";
import { featureCopy } from "@/lib/feature-copy";
import { istTime } from "@upi-down/shared";
import { useTheme } from "@/lib/theme";
import { IstClock } from "./clock";
import { PwaInstallButton } from "./pwa-install";
import CopyrightYear from "./copyright-year";

function Mark() {
  const { snapshot } = useLive();
  const anyDown = snapshot?.banks.some((b) => b.status === "down");
  return (
    <span aria-hidden="true" className="relative grid h-[3.2em] min-w-[3.2em] shrink-0 place-items-center whitespace-nowrap rounded-[3px] bg-base-content font-mono text-[10px] font-extrabold text-base-100">
      UPI
      <span
        className={`absolute -top-1 -end-1 size-2.5 rounded-full ring-2 ring-base-100 ${anyDown ? "bg-down" : "bg-ok"}`}
        aria-hidden
      />
    </span>
  );
}

export function Header() {
  const { t, lang, setLang } = useT();
  const { theme, toggle } = useTheme();
  return (
    <header className="app-header sticky top-0 z-40 border-b border-base-300 bg-base-100/95 backdrop-blur-sm supports-[backdrop-filter]:bg-base-100/85">
      <div className="header-inner mx-auto flex min-h-14 max-w-6xl flex-wrap items-center gap-x-3 gap-y-1 px-4 py-1">
        <Link href="/" className="flex min-w-0 shrink items-center gap-2.5" aria-label="UPI Down? home">
          <Mark />
          <span className="hidden min-[400px]:inline truncate font-display text-lg font-extrabold tracking-tight">
            UPI Down<span className="text-down">?</span>
          </span>
        </Link>
        <IstClock className="tnum ms-auto max-w-full font-mono text-[10px] font-semibold tabular-nums sm:text-sm" />
        <div className="flex max-w-full flex-wrap items-center gap-1 sm:ms-1">
          <label className="relative flex h-9 items-center rounded-[3px] text-muted-foreground focus-within:text-base-content hover:text-base-content">
            <Languages className="pointer-events-none absolute start-2 size-4" aria-hidden />
            <span className="sr-only">{t.language}</span>
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value as Lang)}
              className="h-9 max-w-[7.5rem] cursor-pointer appearance-none truncate rounded-[3px] bg-transparent ps-8 pe-2 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-base-content/40"
            >
              {LANGS.map((l) => (
                <option key={l.code} value={l.code} lang={l.tag} className="bg-base-100 text-base-content">
                  {l.native}
                </option>
              ))}
            </select>
          </label>
          <Tooltip>
            <TooltipTrigger asChild>
              <span>
              <Toggle
                pressed={theme === "light"}
                onPressedChange={toggle}
                aria-label={t.theme}
                className="size-9 min-w-9 rounded-[3px] data-[state=on]:bg-transparent data-[state=on]:text-base-content"
              >
                {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
              </Toggle>
              </span>
            </TooltipTrigger>
            <TooltipContent>{t.theme}</TooltipContent>
          </Tooltip>
        </div>
      </div>
    </header>
  );
}

export function Banners() {
  const { t, lang } = useT();
  const { connection, stale, snapshot } = useLive();
  const f = featureCopy(lang);
  let text: string | null = null;
  let time = "";
  if (snapshot) {
    const date = new Date(snapshot.updatedAt);
    const day = new Intl.DateTimeFormat(lang === "en" ? "en-IN" : lang + "-IN", {
      day: "numeric",
      month: "short",
      timeZone: "Asia/Kolkata",
    }).format(date);
    time = day + ", " + istTime(date) + " IST";
  }
  if (connection === "offline") text = snapshot ? f("offline", { time }) : f("offlineNone");
  else if (snapshot?.degraded) text = t.degraded;
  else if (stale && snapshot && connection !== "connecting") text = f("stale", { time });
  if (!text) return null;
  return (
    <div role="status" className="border-b border-base-300 bg-base-200 text-base-content">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-3 px-4 py-1">
        <p className="flex min-w-0 flex-1 items-center gap-2 py-1 text-sm font-medium">
          {connection === "offline" && <WifiOff className="size-4 shrink-0" aria-hidden />}
          <span>{text}</span>
        </p>
        {(connection === "offline" || stale) && (
          <button
            type="button"
            onClick={refreshLive}
            className="min-h-[44px] rounded-[3px] px-2 text-sm font-semibold underline underline-offset-4"
          >
            {f("retry")}
          </button>
        )}
      </div>
    </div>
  );
}

export function Footer() {
  const { t } = useT();
  const year = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Kolkata", year: "numeric" }).format(new Date());
  return (
    <footer className="app-footer mt-16 border-t border-base-300">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-[60ch] space-y-1.5">
          <p className="font-medium text-base-content">{t.disclaimer}</p>
          <p className="web-seo">{t.notAffiliated}</p>
          <p className="web-seo pt-1 text-xs">
            © <CopyrightYear initialYear={year} /> Nishal K.{" "}
            <a
              href="https://github.com/nishal21/upi-Down"
              target="_blank"
              rel="noopener noreferrer"
              className="underline underline-offset-2 hover:text-base-content"
            >
              github.com/nishal21/upi-Down
            </a>
          </p>
        </div>
        <nav className="flex flex-wrap gap-4 font-mono text-xs uppercase tracking-[0.14em]">
          <Link href="/about/" className="hover:text-base-content">
            {t.about}
          </Link>
          <Link href="/privacy/" className="hover:text-base-content">
            {t.privacy}
          </Link>
          <Link href="/terms/" className="hover:text-base-content">
            {t.terms ?? en.terms}
          </Link>
          <Link href="/support/" className="web-seo hover:text-base-content">
            Support
          </Link>
          <PwaInstallButton />
          <a
            href="https://github.com/nishal21/upi-Down"
            target="_blank"
            rel="noopener noreferrer"
            className="web-seo hover:text-base-content"
          >
            GitHub
          </a>
          <a href="/llms.txt" className="web-seo hover:text-base-content">
            llms.txt
          </a>
        </nav>
      </div>
    </footer>
  );
}
