import type { Metadata } from "next";
import { BackHome } from "@/components/back-home";
import { SupportActions } from "@/components/support-card";
import { SITE_NAME, absoluteUrl, ogImages, twitterImages } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Support UPI Down?",
  description:
    "UPI Down? is free, ad-free, and run by one student. Optional support helps cover the server and domain.",
  alternates: { canonical: "/support/" },
  openGraph: {
    title: "Support UPI Down?",
    description: "Keep UPI Down? free and ad-free. Optional support covers the VPS and domain.",
    url: absoluteUrl("/support/"),
    type: "website",
    siteName: SITE_NAME,
    images: ogImages("Support UPI Down?"),
  },
  twitter: {
    card: "summary_large_image",
    title: "Support UPI Down?",
    description: "Keep UPI Down? free and ad-free. Optional support covers the VPS and domain.",
    images: twitterImages(),
  },
};

export default function SupportPage() {
  return (
    <article className="mx-auto max-w-2xl px-4 pb-16 pt-10 leading-relaxed">
      <BackHome />
      <h1 className="font-display text-4xl font-extrabold tracking-tight">Support UPI Down?</h1>
      <p className="mt-4 text-lg text-muted-foreground">
        UPI Down? is free to use, has no ads, needs no login, and is built and maintained by one student developer.
      </p>

      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        <div className="rounded-[4px] border border-base-300 bg-base-200/40 p-4">
          <p className="board-label">What support pays for</p>
          <p className="mt-2 text-sm text-base-content">
            Monthly VPS hosting for the live status API, Postgres and Redis, plus annual domain renewals for
            upidown.page.
          </p>
        </div>
        <div className="rounded-[4px] border border-base-300 bg-base-200/40 p-4">
          <p className="board-label">What stays the same</p>
          <p className="mt-2 text-sm text-base-content">
            No ads, no paywalled banks, no selling user data, and open-source code you can inspect on GitHub.
          </p>
        </div>
      </div>

      <SupportActions />
    </article>
  );
}
