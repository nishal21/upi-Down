"use client";

import { BANK_BY_ID, BOARD_APPS, type Status } from "@upi-down/shared";
import { featureCopy } from "@/lib/feature-copy";
import { useT } from "@/lib/i18n";
import { useLive } from "@/lib/live";
import { StatusChip } from "./status";

export function AppHints({ bankId, status }: { bankId: string; status: Status }) {
  const { lang } = useT();
  const { snapshot } = useLive();
  const bank = BANK_BY_ID[bankId];
  if (!bank || !snapshot || (status !== "down" && status !== "slow")) return null;
  const f = featureCopy(lang);
  const counts =
    snapshot.bankApps && typeof snapshot.bankApps === "object" && Object.hasOwn(snapshot.bankApps, bankId)
      ? snapshot.bankApps[bankId]
      : {};
  const rank: Record<Status, number> = { ok: 0, unknown: 0, slow: 1, down: 2 };
  const apps = BOARD_APPS.map((app, index) => {
    const entity = snapshot.apps.find((a) => a.id === app.id);
    const raw = counts && typeof counts === "object" && Object.hasOwn(counts, app.id) ? counts[app.id] : 0;
    const count = typeof raw === "number" && Number.isFinite(raw) && raw > 0 ? raw : 0;
    return { app, index, count, status: entity?.status ?? ("unknown" as Status), total: entity?.total ?? 0 };
  })
    .sort(
      (a, b) =>
        rank[a.status] - rank[b.status] ||
        a.count - b.count ||
        Number(b.status === "ok") - Number(a.status === "ok") ||
        a.total - b.total ||
        a.index - b.index,
    )
    .slice(0, 4);

  return (
    <section aria-labelledby={"app-hints-" + bankId} className="rounded-[4px] border border-base-300 p-4">
      <h2 id={"app-hints-" + bankId} className="font-display text-lg font-bold">{f("appsTitle")}</h2>
      <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{f("appsHint", { bank: bank.short })}</p>
      <ol className="mt-3 divide-y divide-base-300">
        {apps.map(({ app, count, status: appStatus }) => (
          <li key={app.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
            <div className="min-w-0">
              <p className="text-sm font-semibold">{app.name}</p>
              <p className="text-xs text-muted-foreground">{f("bankReports", { count })}</p>
            </div>
            <StatusChip status={appStatus} className="max-w-full [&_span]:whitespace-normal" />
          </li>
        ))}
      </ol>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{f("appsAdvice")}</p>
    </section>
  );
}
