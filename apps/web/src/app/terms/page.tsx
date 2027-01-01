import type { Metadata } from "next";
import Link from "next/link";
import { BackHome } from "@/components/back-home";
import { SITE_NAME, absoluteUrl, ogImages, twitterImages } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Terms of Service: using UPI Down?",
  description:
    "Terms for using the UPI Down? website and Android app, which show UPI status based on reports from users. Last updated 1 January 2027.",
  alternates: { canonical: "/terms/" },
  openGraph: {
    title: "Terms of Service · UPI Down?",
    description: "The rules for using UPI Down? on the web and in the Android app.",
    url: absoluteUrl("/terms/"),
    type: "website",
    siteName: SITE_NAME,
    images: ogImages("UPI Down? terms of service"),
  },
  twitter: {
    card: "summary_large_image",
    title: "Terms of Service · UPI Down?",
    description: "The rules for using UPI Down? on the web and in the Android app.",
    images: twitterImages(),
  },
  robots: { index: true, follow: true },
};

const UPDATED = "1 January 2027";

export default function Terms() {
  return (
    <article className="mx-auto max-w-2xl px-4 pt-10 leading-relaxed [&_h2]:mt-8 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-bold [&_li]:mt-1.5 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:ps-5">
      <BackHome />
      <h1 className="font-display text-4xl font-extrabold">Terms of Service</h1>
      <p className="board-label mt-2">Last updated: {UPDATED}</p>

      <p>
        The UPI Down? website and Android app are operated by Nishal K (NKcodex). These terms apply to both, and using
        either one means you agree to them.
      </p>

      <h2>What UPI Down? is</h2>
      <p>
        UPI Down? shows whether people are having trouble with UPI payments at a bank or in a UPI app. The status comes
        from anonymous reports sent by users about failed, pending or slow payments. We don't get status data from NPCI,
        any bank or any UPI app, and we aren't affiliated with any of them. The list of banks and apps is taken from
        NPCI's public member list.
      </p>
      <p>
        UPI Down? is free and doesn't need an account. It can't send money, check the status of your payment or settle a
        dispute. For a problem with a payment, contact your bank or UPI app.
      </p>

      <h2>Accuracy and availability</h2>
      <p>
        We don't guarantee that the status is accurate, complete or up to date. Users can send mistaken reports, and a
        bank with no reports can still be having problems. When you're offline, you may see a saved status from earlier.
        Alerts about banks you watch or save can be delayed or missed, for example because of your notification settings
        or your phone's battery saving.
      </p>
      <p>
        The website and app are provided as they are. They may be slow, unavailable or stopped, and we may change or
        remove features at any time. We don't guarantee any level of uptime.
      </p>
      <p>
        You use UPI Down? at your own risk. Don't rely on it to decide whether to make a payment or to retry one. Before
        retrying a payment, check with your bank or UPI app to see whether the first one went through.
      </p>

      <h2>Fair use</h2>
      <p>Report only payment problems you've actually had. You must not:</p>
      <ul>
        <li>Send spam, fake reports or repeated reports meant to distort the status of a bank or app.</li>
        <li>
          Use bots or other automated tools to send reports, or scrape the website or API in a way that slows it down or
          disrupts it for other people.
        </li>
        <li>
          Attack the website, app or server, try to get into parts of it that aren't public, or get around rate limits or
          spam checks.
        </li>
        <li>Use UPI Down? for anything illegal.</li>
      </ul>

      <h2>Limits on reports</h2>
      <p>
        A device can send one report per bank every 10 minutes, and we also limit how many reports and requests come
        from the same IP address. During heavy traffic, you may need to complete a Cloudflare Turnstile check before
        sending a report. We may reject or limit reports, change these limits, remove reports (including spam or false
        ones), and block requests from anyone who abuses the service.
      </p>

      <h2>Privacy and data on your device</h2>
      <p>
        A report includes the bank, the problem type, the UPI app if you chose one, and the time. It isn't stored with
        anything that identifies you. Your device saves your favourite and watched banks, settings, a random install ID
        and the last status. The saved status is shown when you're offline. The{" "}
        <Link href="/privacy/" className="underline">
          privacy page
        </Link>{" "}
        explains what we collect and how long we keep it.
      </p>

      <h2>Donations</h2>
      <p>
        The website offers optional support through Razorpay and PayPal. These payments are voluntary donations that help
        cover hosting and the domain. You don't get any service, extra feature or other benefit in return, and every
        feature stays free for everyone. Donations are non-refundable except where the law requires a refund.
      </p>

      <h2>Source code</h2>
      <p>
        The source code is on{" "}
        <a className="underline" href="https://github.com/nishal21/upi-Down">
          GitHub
        </a>{" "}
        under the{" "}
        <a className="underline" href="https://github.com/nishal21/upi-Down/blob/master/LICENSE.md">
          PolyForm Noncommercial License 1.0.0
        </a>
        . That license lets you use, change and share the code for noncommercial purposes, if you follow its conditions.
        Using the hosted website and app is covered by these terms.</p>

      <h2>Third-party services</h2>
      <ul>
        <li>Cloudflare sits in front of our server and provides the Turnstile spam check.</li>
        <li>Google Play distributes the Android app and handles updates and ratings.</li>
        <li>Razorpay and PayPal process donations made from the website.</li>
        <li>GitHub hosts the source code.</li>
        <li>When you share a status, you may do it through another app, such as WhatsApp.</li>
      </ul>
      <p>These services have their own terms and privacy policies, which apply when you use them.</p>

      <h2>Limitation of liability</h2>
      <p>
        As far as the law allows, Nishal K (NKcodex) is not liable for losses arising from using or being unable to use
        UPI Down?, including failed, duplicate or delayed payments, lost money, missed alerts, or problems with a
        third-party service. Nothing in these terms limits rights or liability that can't be limited under the law.
      </p>

      <h2>Changes to these terms</h2>
      <p>
        We may update these terms. We'll post the new version on this page and change the "Last updated" date at the top.
        If you keep using UPI Down? after a change, the updated terms apply.
      </p>

      <h2>Governing law</h2>
      <p>
        These terms are governed by the laws of India. The courts of Kerala have jurisdiction over disputes about these
        terms or UPI Down?, subject to any other rights you have under Indian law.
      </p>

      <h2>Contact</h2>
      <p>
        Questions: <a className="underline" href="mailto:nishal@nishal.dev">nishal@nishal.dev</a>
      </p>
    </article>
  );
}
