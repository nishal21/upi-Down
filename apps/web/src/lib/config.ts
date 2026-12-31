export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://upidown.page").replace(/\/$/, "");
/** Always absolute in production / Capacitor: relative /api hits the WebView host, not the API. */
export const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  "https://upidown.page"
).replace(/\/$/, "");
export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

const rawRazorpay = process.env.NEXT_PUBLIC_SUPPORT_RAZORPAY_URL;
export const SUPPORT_RAZORPAY_URL =
  rawRazorpay === undefined
    ? "https://razorpay.me/@NKcodex"
    : rawRazorpay.trim().toLowerCase() === "none" || rawRazorpay.trim() === ""
      ? ""
      : rawRazorpay.trim();

export const SUPPORT_PAYPAL_URL = "https://paypal.me/nishal21";
export const GITHUB_REPO_URL = "https://github.com/nishal21/upi-Down";
export const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=dev.nishal.upidown";

export const bankSlug = (id: string) => `${id}-upi-down`;
export const bankUrl = (id: string) => `${SITE_URL}/${bankSlug(id)}/`;
