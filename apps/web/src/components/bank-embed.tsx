"use client";

import { useState } from "react";
import { Check, Code2, Copy } from "lucide-react";
import { BANK_BY_ID } from "@upi-down/shared";
import { API_URL, bankUrl } from "@/lib/config";

export function BankEmbed({ bankId }: { bankId: string }) {
  const bank = BANK_BY_ID[bankId];
  const [copied, setCopied] = useState<"md" | "html" | null>(null);
  if (!bank) return null;

  const badgeSrc = `${API_URL}/api/badge/${bankId}.svg`;
  const pageHref = bankUrl(bankId);
  const mdSnippet = `[![${bank.short} UPI status](${badgeSrc})](${pageHref})`;
  const htmlSnippet = `<a href="${pageHref}"><img src="${badgeSrc}" alt="${bank.short} UPI status" /></a>`;

  async function copy(kind: "md" | "html", text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      setTimeout(() => setCopied(null), 1800);
    } catch {}
  }

  return (
    <details className="mt-6 rounded-[4px] border border-base-300 bg-base-200/25 p-4">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-semibold text-muted-foreground hover:text-base-content">
        <span className="inline-flex items-center gap-2 font-mono uppercase tracking-[0.14em]">
          <Code2 className="size-3.5" aria-hidden />
          Embed live status badge
        </span>
        <span className="font-mono text-[11px]">SVG</span>
      </summary>
      <div className="mt-4 space-y-3">
        <p className="text-xs text-muted-foreground">
          Add a live {bank.short} UPI status badge to a README, status page, or checkout help doc. Updates every 30
          seconds from live reports.
        </p>
        <div className="flex items-center gap-3 rounded-[3px] border border-base-300 bg-base-100 px-3 py-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={badgeSrc} alt={`${bank.short} UPI status badge`} height={22} className="h-[22px] w-auto" />
          <span className="truncate font-mono text-[11px] text-muted-foreground">{badgeSrc}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void copy("md", mdSnippet)}
            className="inline-flex h-8 items-center gap-1.5 rounded-[3px] border border-base-300 px-2.5 font-mono text-[11px] font-semibold hover:border-base-content"
          >
            {copied === "md" ? <Check className="size-3.5 text-ok" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
            {copied === "md" ? "Copied Markdown" : "Copy Markdown"}
          </button>
          <button
            type="button"
            onClick={() => void copy("html", htmlSnippet)}
            className="inline-flex h-8 items-center gap-1.5 rounded-[3px] border border-base-300 px-2.5 font-mono text-[11px] font-semibold hover:border-base-content"
          >
            {copied === "html" ? <Check className="size-3.5 text-ok" aria-hidden /> : <Copy className="size-3.5" aria-hidden />}
            {copied === "html" ? "Copied HTML" : "Copy HTML"}
          </button>
        </div>
      </div>
    </details>
  );
}
