"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, Share2, Star } from "lucide-react";
import { toast } from "sonner";
import {
  BANK_BY_ID,
  REPORT_KINDS,
  UPI_APP_BY_ID,
  istTime,
  searchApps,
  shareLine,
  type EntityStatus,
  type ReportKind,
  type Status,
  type Verdict,
} from "@upi-down/shared";
import { bankUrl } from "@/lib/config";
import { bankCopy } from "@/lib/bank-copy";
import { deviceId } from "@/lib/device";
import { useFavorites } from "@/lib/favorites";
import { useT } from "@/lib/i18n";
import { sendReport, useLive } from "@/lib/live";
import { haptic, share } from "@/lib/native";
import { useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { HourChart } from "./hour-chart";
import { STATUS_ICON } from "./status";
import { Turnstile } from "./turnstile";
import { WatchBank } from "./watch-bank";
import { AppHints } from "./app-hints";
import { ShareStatusImage } from "./share-status-image";

const chip =
  "inline-flex min-h-[44px] items-center gap-1.5 rounded-[3px] border border-base-300 px-3.5 text-sm font-medium transition-colors hover:border-base-content/60 aria-pressed:border-base-content aria-pressed:bg-base-content aria-pressed:text-base-100";

const empty = (id: string): EntityStatus => ({
  id,
  status: "unknown",
  total: 0,
  counts: { failed: 0, pending: 0, slow: 0 },
  spark: Array(24).fill(0),
});

const TONE: Record<Status, string> = {
  down: "text-down-ink",
  slow: "text-slow",
  ok: "text-ok",
  unknown: "text-base-content",
};

const PLATE: Record<Status, string> = {
  down: "border-down bg-down text-error-content",
  slow: "border-slow/70 bg-slow/10 text-slow",
  ok: "border-ok/50 bg-ok/10 text-ok",
  unknown: "border-base-300 bg-base-200 text-base-content",
};

export function BankPanel({ bankId, onPickBank }: { bankId: string; onPickBank?: (id: string) => void }) {
  const { t, lang } = useT();
  const c = bankCopy(lang);
  const { theme } = useTheme();
  const { snapshot } = useLive();
  const { isFav, toggle } = useFavorites();
  const bank = BANK_BY_ID[bankId];

  useEffect(() => {
    if (window.location.hash !== "#report") return;
    const timer = window.setTimeout(() => {
      const el = document.getElementById("report");
      el?.scrollIntoView({ block: "start" });
      el?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
    }, 150);
    return () => window.clearTimeout(timer);
  }, [bankId]);

  const [kind, setKind] = useState<ReportKind>("failed");
  const [appId, setAppId] = useState<string | undefined>();
  const [sending, setSending] = useState(false);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [needCaptcha, setNeedCaptcha] = useState(false);
  const [token, setToken] = useState<string | undefined>();
  const [captchaReset, setCaptchaReset] = useState(0);
  const onToken = useCallback((tk: string | undefined) => setToken(tk), []);

  const [appQuery, setAppQuery] = useState("");
  const [fresh, setFresh] = useState<EntityStatus | null>(null);
  const pendingSend = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (pendingSend.current) clearTimeout(pendingSend.current);
    };
  }, []);

  if (!bank) return null;

  const picked = appId && !searchApps(appQuery).some((a) => a.id === appId) ? [UPI_APP_BY_ID[appId]] : [];
  const appChoices = [...picked, ...searchApps(appQuery)].filter((a) => a.id !== "bank-app" || bank.psp);

  const fromSnapshot = snapshot?.banks.find((b) => b.id === bankId) ?? empty(bankId);
  const live = fresh && fresh.total > fromSnapshot.total ? { ...fresh, spark: fromSnapshot.spark } : fromSnapshot;
  const status: Status = STATUS_ICON[live.status] ? live.status : "unknown";
  const Icon = STATUS_ICON[status];
  const alternatives = (snapshot?.banks ?? [])
    .filter((b) => b.id !== bankId && b.status === "ok" && BANK_BY_ID[b.id]?.tier === 1)
    .slice(0, 4);
  const pinned = isFav(bankId);

  async function flushReport() {
    const res = await sendReport({ bankId, kind, appId, deviceId: deviceId(), turnstileToken: token });
    setSending(false);
    if (token) {
      setToken(undefined);
      setCaptchaReset((n) => n + 1);
    }
    if (res.ok) {
      setVerdict(res.verdict);
      setFresh(res.bank);
      setNeedCaptcha(false);
      void haptic("success");
      toast.success(t.reported);
      return;
    }
    void haptic("warn");
    if (res.error === "rate_limited") toast.message(t.rateLimited(Math.ceil((res.retryAfter ?? 600) / 60)));
    else if (res.error === "captcha") {
      setNeedCaptcha(true);
      toast.message(t.captcha);
    } else toast.error(t.failed);
  }

  function submit() {
    if (sending || pendingSend.current) return;
    if (needCaptcha && !token) return;
    void haptic("tap");
    setSending(true);
    toast.message(t.reportedToast, {
      duration: 4500,
      action: {
        label: t.undo,
        onClick: () => {
          if (pendingSend.current) clearTimeout(pendingSend.current);
          pendingSend.current = null;
          setSending(false);
        },
      },
    });
    pendingSend.current = setTimeout(() => {
      pendingSend.current = null;
      void flushReport();
    }, 4000);
  }

  const doShare = () => share(shareLine(bank.short, live.status), bankUrl(bankId));

  const title =
    status === "unknown"
      ? c.noReportsTitle
      : status === "ok"
        ? t.status.ok
        : status === "slow"
          ? t.status.slow
          : t.status.down;
  const body =
    status === "unknown" ? c.noReportsBody : status === "ok" ? c.workingBody : status === "slow" ? c.slowBody : c.downBody;
  const updated = snapshot?.updatedAt ? c.updatedAt(istTime(new Date(snapshot.updatedAt))) : null;
  const meta = [bank.psp ? c.ownApp : null, bank.ppi ? c.wallet : null, c.npci].filter(Boolean).join(" · ");

  const cta = kind === "pending" ? c.reportStuck(bank.short) : kind === "slow" ? c.reportSlow(bank.short) : c.reportProblem(bank.short);

  return (
    <div className="flex flex-col gap-6">
      <section aria-live="polite" className="flex flex-col gap-4">
        <div className="flex items-start gap-3.5">
          <span
            aria-hidden
            className={cn(
              "grid h-12 min-w-12 shrink-0 place-items-center rounded-[3px] border px-1.5 font-mono text-sm font-extrabold tracking-tight",
              PLATE[status],
            )}
          >
            {bank.short}
          </span>
          <div className="min-w-0 flex-1">
            <p className="board-label truncate">{bank.name}</p>
            <p
              className={cn(
                "mt-1 flex items-start gap-2 font-display font-extrabold leading-tight",
                status === "unknown" ? "text-xl sm:text-2xl" : "text-3xl sm:text-4xl",
                TONE[status],
              )}
            >
              {status !== "unknown" && (
                <Icon className="mt-1 size-7 shrink-0" strokeWidth={2.4} aria-hidden />
              )}
              <span className="text-balance">{title}</span>
            </p>
          </div>
        </div>

        <div className="space-y-1">
          {status !== "unknown" && (
            <p className="tnum text-[15px] font-medium text-base-content">{t.reportsIn15(live.total)}</p>
          )}
          <p className="max-w-[58ch] text-[15px] leading-relaxed text-muted-foreground">{body}</p>
          <p className="tnum font-mono text-xs text-muted-foreground">
            {updated && <span>{updated}</span>}
            {updated && meta && <span aria-hidden> · </span>}
            {meta && <span>{meta}</span>}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex">
          <WatchBank bankId={bankId} className="w-full sm:w-auto" />
          <button
            type="button"
            onClick={() => toggle(bankId)}
            aria-pressed={pinned}
            aria-label={`${pinned ? c.pinned : c.pin}: ${pinned ? t.favRemove : t.favAdd}`}
            className={cn(
              "inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[3px] border px-3.5 text-sm font-semibold transition-colors sm:w-auto",
              pinned ? "border-base-content bg-base-content text-base-100" : "border-base-300 text-base-content hover:border-base-content",
            )}
          >
            <Star className={cn("size-4", pinned && "fill-current")} aria-hidden />
            {pinned ? c.pinned : c.pin}
          </button>
        </div>
      </section>

      {live.total > 0 && (
        <dl className="grid grid-cols-3 divide-x divide-base-300 rounded-[4px] border border-base-300">
          {REPORT_KINDS.map((k) => (
            <div key={k} className="px-3 py-2.5">
              <dt className="text-xs text-muted-foreground">{t.kind[k]}</dt>
              <dd className="tnum mt-0.5 font-mono text-xl font-semibold">{live.counts[k]}</dd>
            </div>
          ))}
        </dl>
      )}

      <AppHints bankId={bankId} status={status} />

      <HourChart hours={live.spark} copy={c} last24Label={t.last24} />

      <div id="report" className="scroll-mt-24 border-t border-base-300 pt-5">
        {verdict ? (
          <div className="flex flex-col gap-4" role="status">
            <div className="flex gap-3 rounded-[4px] border border-base-300 bg-base-200 p-4">
              <Check className="mt-0.5 size-5 shrink-0 text-ok" aria-hidden />
              <div>
                <p className="font-display text-lg font-bold">{c.reportSent}</p>
                <p className="mt-2 font-display text-base font-bold">{t.verdictTitle}</p>
                <p className="mt-1 text-[15px] leading-relaxed">{t.verdict[verdict]}</p>
              </div>
            </div>
            {alternatives.length > 0 && (
              <div>
                <p className="board-label mb-2">{t.tryInstead}</p>
                <div className="flex flex-wrap gap-2">
                  {alternatives.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => onPickBank?.(a.id)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[3px] border border-ok/50 bg-ok/10 px-3 font-mono text-xs font-semibold text-ok"
                    >
                      <span className="status status-success" aria-hidden />
                      {BANK_BY_ID[a.id].short}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <button
              type="button"
              onClick={() => setVerdict(null)}
              className="inline-flex min-h-[44px] items-center self-start text-sm font-medium underline underline-offset-4 hover:text-base-content"
            >
              {c.reportAnother}
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            <h2 className="font-display text-xl font-bold">{c.trouble(bank.short)}</h2>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-base-content">{t.whatHappened}</legend>
              <div className="flex flex-wrap gap-2">
                {REPORT_KINDS.map((k) => (
                  <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)} className={chip}>
                    {kind === k && <Check className="size-4" aria-hidden />}
                    {t.kind[k]}
                  </button>
                ))}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-base-content">{t.whichApp}</legend>
              <div className="flex flex-wrap gap-2">
                {appChoices.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    aria-pressed={appId === a.id}
                    onClick={() => setAppId(appId === a.id ? undefined : a.id)}
                    className={cn(chip, "px-3 text-[13px]")}
                  >
                    {appId === a.id && <Check className="size-4" aria-hidden />}
                    {a.name}
                  </button>
                ))}
                {appChoices.length === 0 && <p className="text-sm text-muted-foreground">{t.noApp}</p>}
              </div>
              <input
                type="search"
                value={appQuery}
                onChange={(e) => setAppQuery(e.target.value)}
                placeholder={t.appSearch}
                aria-label={t.appSearch}
                className="mt-2 min-h-[44px] w-full rounded-[3px] border border-base-300 bg-transparent px-3 text-sm outline-none placeholder:text-muted-foreground focus:border-base-content"
              />
            </fieldset>
            {needCaptcha && <Turnstile onToken={onToken} theme={theme} lang={lang === "hi" ? "hi" : "auto"} resetKey={captchaReset} />}
            <button
              type="button"
              onClick={submit}
              disabled={sending || (needCaptcha && !token)}
              className="inline-flex min-h-[52px] w-full items-center justify-center whitespace-nowrap rounded-[4px] bg-down px-4 font-display text-base font-bold text-error-content transition-opacity hover:opacity-90 disabled:opacity-60 sm:text-lg"
            >
              {sending ? t.reporting : cta}
            </button>
          </div>
        )}
      </div>

      <button
        type="button"
        onClick={doShare}
        className="flex min-h-[48px] items-center justify-center gap-2 rounded-[4px] border border-base-300 font-medium hover:bg-base-200"
      >
        <Share2 className="size-4" aria-hidden /> {t.shareWa}
      </button>
      <ShareStatusImage bankId={bankId} status={status} />

      <p className="text-xs leading-relaxed text-muted-foreground">{t.disclaimer}</p>
    </div>
  );
}
