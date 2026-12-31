"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Activity, AlertTriangle, Info } from "lucide-react";
import { useState } from "react";
import { bankSlug } from "@/lib/config";
import { useT } from "@/lib/i18n";
import { haptic } from "@/lib/native";
import { useIsNative } from "@/lib/use-native";
import { cn } from "@/lib/utils";
import { BankPick } from "./bank-pick";

export function NativeBar() {
  const native = useIsNative();
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useT();
  const [reportOpen, setReportOpen] = useState(false);

  if (!native) return null;

  const isHome = pathname === "/" || pathname === "";
  const isAbout = pathname?.startsWith("/about");

  return (
    <>
      <nav
        aria-label="App navigation"
        className="native-nav fixed inset-x-0 bottom-0 z-40 border-t border-base-300 bg-base-100/95 backdrop-blur-sm pb-[max(0.5rem,var(--safe-area-inset-bottom,env(safe-area-inset-bottom,0px)))] pt-1.5"
      >
        <div className="mx-auto grid max-w-md grid-cols-3 gap-1 px-3">
          <Link
            href="/"
            className={cn(
              "flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-[4px] font-mono text-[11px] font-semibold uppercase tracking-wider transition-colors",
              isHome ? "text-base-content" : "text-muted-foreground hover:text-base-content",
            )}
          >
            <Activity className="size-4" aria-hidden />
            Status
          </Link>
          <button
            type="button"
            onClick={() => {
              void haptic("warn");
              setReportOpen(true);
            }}
            className="flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-[4px] bg-down font-mono text-[11px] font-bold uppercase tracking-wider text-error-content transition-opacity active:opacity-85"
          >
            <AlertTriangle className="size-4" aria-hidden />
            Report
          </button>
          <Link
            href="/about/"
            className={cn(
              "flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-[4px] font-mono text-[11px] font-semibold uppercase tracking-wider transition-colors",
              isAbout ? "text-base-content" : "text-muted-foreground hover:text-base-content",
            )}
          >
            <Info className="size-4" aria-hidden />
            About
          </Link>
        </div>
      </nav>
      <BankPick
        open={reportOpen}
        onOpenChange={setReportOpen}
        title={t.reportPickTitle}
        description={t.reportPickHint}
        onPick={(id) => router.push(`/${bankSlug(id)}/`)}
      />
    </>
  );
}
