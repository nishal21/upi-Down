"use client";

import Link from "next/link";
import { ExternalLink, Heart, Star } from "lucide-react";
import { GITHUB_REPO_URL, PLAY_STORE_URL, SUPPORT_PAYPAL_URL, SUPPORT_RAZORPAY_URL } from "@/lib/config";
import { useIsNative } from "@/lib/use-native";

export function SupportActions() {
  const native = useIsNative();

  if (native) {
    return (
      <div className="mt-8 space-y-4">
        <p className="text-sm text-muted-foreground">
          The Android app is free and has no ads. If it helped you when a payment got stuck, a quick rating on Google
          Play or a star on GitHub helps others find it.
        </p>
        <div className="flex flex-wrap gap-3">
          <a
            href={PLAY_STORE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center gap-2 rounded-[3px] bg-base-content px-4 text-sm font-semibold text-base-100 transition-opacity hover:opacity-90"
          >
            <Star className="size-4" aria-hidden />
            Rate on Google Play
            <ExternalLink className="size-3.5 opacity-70" aria-hidden />
          </a>
          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center gap-2 rounded-[3px] border border-base-300 px-4 text-sm font-semibold text-base-content transition-colors hover:border-base-content"
          >
            Star on GitHub
            <ExternalLink className="size-3.5 opacity-70" aria-hidden />
          </a>
        </div>
      </div>
    );
  }

  return (
    <div className="mt-8 space-y-5">
      <div className="flex flex-wrap gap-3">
        {SUPPORT_RAZORPAY_URL ? (
          <a
            href={SUPPORT_RAZORPAY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center gap-2 rounded-[3px] bg-base-content px-4 text-sm font-semibold text-base-100 transition-opacity hover:opacity-90"
          >
            <Heart className="size-4" aria-hidden />
            Support via Razorpay (UPI / Cards)
            <ExternalLink className="size-3.5 opacity-70" aria-hidden />
          </a>
        ) : null}
        <a
          href={SUPPORT_PAYPAL_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-11 items-center gap-2 rounded-[3px] border border-base-300 px-4 text-sm font-semibold text-base-content transition-colors hover:border-base-content"
        >
          Support via PayPal
          <ExternalLink className="size-3.5 opacity-70" aria-hidden />
        </a>
        <a
          href={GITHUB_REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-11 items-center gap-2 rounded-[3px] border border-base-300 px-4 text-sm font-semibold text-base-content transition-colors hover:border-base-content"
        >
          <Star className="size-4" aria-hidden />
          Star on GitHub
          <ExternalLink className="size-3.5 opacity-70" aria-hidden />
        </a>
      </div>
      <p className="text-xs text-muted-foreground">
        Completely optional. Every feature on UPI Down stays free whether you donate or not.
      </p>
    </div>
  );
}

export function SupportInlineNote() {
  const native = useIsNative();

  if (native) {
    return (
      <section className="mt-10 rounded-[4px] border border-base-300 bg-base-200/40 p-5" aria-labelledby="support-note">
        <h2 id="support-note" className="font-display text-lg font-bold">
          Free and ad-free
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          UPI Down is built and kept running by one student developer. If it saved you a failed payment, rating the app
          or starring the repo helps a lot.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <a
            href={PLAY_STORE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-[3px] border border-base-300 bg-base-100 px-3 text-xs font-semibold hover:border-base-content"
          >
            <Star className="size-3.5" aria-hidden />
            Rate on Google Play
          </a>
          <a
            href={GITHUB_REPO_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-[3px] border border-base-300 bg-base-100 px-3 text-xs font-semibold hover:border-base-content"
          >
            Star on GitHub
          </a>
        </div>
      </section>
    );
  }

  return (
    <section className="mt-10 rounded-[4px] border border-base-300 bg-base-200/40 p-5" aria-labelledby="support-note">
      <h2 id="support-note" className="font-display text-lg font-bold">
        Keep UPI Down free
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        UPI Down has no ads, no paywalls, and no trackers. It is run by one student, and optional support helps pay for
        the server and domain.
      </p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Link
          href="/support/"
          className="inline-flex h-9 items-center gap-1.5 rounded-[3px] border border-base-300 bg-base-100 px-3 text-xs font-semibold hover:border-base-content"
        >
          <Heart className="size-3.5" aria-hidden />
          Support UPI Down
        </Link>
        <a
          href={GITHUB_REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9 items-center gap-1.5 rounded-[3px] border border-base-300 bg-base-100 px-3 text-xs font-semibold hover:border-base-content"
        >
          <Star className="size-3.5" aria-hidden />
          Star on GitHub
        </a>
      </div>
    </section>
  );
}
