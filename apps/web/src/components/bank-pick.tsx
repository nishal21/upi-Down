"use client";

import { useMemo, useState } from "react";
import { BOARD_BANKS, BANK_BY_ID, searchBanks, type Status } from "@upi-down/shared";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { useFavorites } from "@/lib/favorites";
import { getRecentBanks, recordRecentBank } from "@/lib/recent";
import { useT } from "@/lib/i18n";
import { useLive } from "@/lib/live";
import { useIsNative } from "@/lib/use-native";
import { SignalPlate, StatusChip } from "./status";
import { WatchingIndicator } from "./watch-bank";

const MAJOR = BOARD_BANKS.filter((b) => b.tier <= 2).slice(0, 16);
const QUICK_BANKS = ["sbi", "hdfc", "icici", "axis", "kotak", "pnb"].filter((id) => BANK_BY_ID[id]);

function BankList({ query, onPick }: { query: string; onPick: (id: string) => void }) {
  const { t } = useT();
  const { favorites } = useFavorites();
  const { snapshot } = useLive();

  const statusById = useMemo(
    () => new Map(snapshot?.banks.map((b) => [b.id, b]) ?? []),
    [snapshot],
  );

  const pinned = useMemo(
    () => (!query.trim() ? favorites.map((id) => BANK_BY_ID[id]).filter(Boolean) : []),
    [favorites, query],
  );

  const recent = useMemo(() => {
    if (query.trim()) return [];
    const pinnedIds = new Set(pinned.map((b) => b.id));
    return getRecentBanks()
      .filter((id) => !pinnedIds.has(id) && BANK_BY_ID[id])
      .map((id) => BANK_BY_ID[id]);
  }, [query, pinned]);

  const list = useMemo(() => {
    const q = query.trim();
    if (!q) {
      const skip = new Set([...pinned.map((b) => b.id), ...recent.map((b) => b.id)]);
      return MAJOR.filter((b) => !skip.has(b.id));
    }
    return searchBanks(q, 14);
  }, [query, pinned, recent]);

  const renderRow = (b: (typeof MAJOR)[number]) => {
    const live = statusById.get(b.id);
    const status: Status = live?.status ?? "unknown";
    return (
      <li key={b.id}>
        <button
          type="button"
          onClick={() => onPick(b.id)}
          className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-[4px] border border-transparent px-2 py-2 text-start transition-colors hover:border-base-300 hover:bg-base-200"
        >
          <span className="flex min-w-0 items-center gap-3">
            <SignalPlate label={b.short} status={status} />
            <span className="min-w-0">
              <span className="block truncate font-display text-[15px] font-semibold">{b.name}</span>
              <WatchingIndicator bankId={b.id} />
              <span className="tnum font-mono text-[11px] text-muted-foreground">
                {b.short}
                {live && live.total > 0 ? ` · ${live.total} in 15m` : ""}
              </span>
            </span>
          </span>
          {live ? <StatusChip status={status} className="shrink-0" /> : null}
        </button>
      </li>
    );
  };

  if (list.length === 0 && pinned.length === 0) {
    return <p className="px-1 py-8 text-center text-sm text-muted-foreground">{t.noMatch}</p>;
  }

  return (
    <div className="max-h-[52dvh] space-y-3 overflow-y-auto pe-0.5">
      {!query.trim() && (
        <div>
          <p className="board-label mb-1.5 px-1">Quick pick</p>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_BANKS.map((id) => {
              const bank = BANK_BY_ID[id];
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onPick(id)}
                  className="inline-flex min-h-[44px] items-center rounded-[4px] border border-base-300 bg-base-200/70 px-3 font-mono text-xs font-bold transition-colors hover:border-base-content"
                >
                  {bank.short}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {pinned.length > 0 && (
        <div>
          <p className="board-label mb-1 px-1">{t.tabFav}</p>
          <ul className="flex flex-col gap-1">{pinned.map(renderRow)}</ul>
        </div>
      )}

      {recent.length > 0 && (
        <div>
          <p className="board-label mb-1 px-1">Recent</p>
          <ul className="flex flex-col gap-1">{recent.map(renderRow)}</ul>
        </div>
      )}

      {list.length > 0 && (
        <div>
          {!query.trim() && <p className="board-label mb-1 px-1">Popular banks</p>}
          <ul className="flex flex-col gap-1">{list.map(renderRow)}</ul>
        </div>
      )}
    </div>
  );
}

/** Shared bank search sheet for Ctrl+K and "My payment failed". */
export function BankPick({
  open,
  onOpenChange,
  title,
  description,
  onPick,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description: string;
  onPick: (id: string) => void;
}) {
  const native = useIsNative();
  const [query, setQuery] = useState("");
  const isDesktop = typeof window !== "undefined" && window.matchMedia("(min-width: 768px)").matches;

  const pick = (id: string) => {
    if (!BANK_BY_ID[id]) return;
    recordRecentBank(id);
    onOpenChange(false);
    setQuery("");
    onPick(id);
  };

  const body = (
    <>
      <input
        type="search"
        inputMode="search"
        autoComplete="off"
        spellCheck={false}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={title + "..."}
        aria-label={title}
        className="mb-3 min-h-[44px] w-full rounded-[4px] border border-base-300 bg-base-200 px-3 text-base outline-none focus:border-base-content"
        autoFocus={!native && isDesktop}
      />
      <BankList query={query} onPick={pick} />
    </>
  );

  if (native) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange}>
        <DrawerContent className="border-base-300 bg-base-100 px-4 pb-[max(1rem,var(--safe-area-inset-bottom,0px))]">
          <DrawerHeader className="px-0 text-start">
            <DrawerTitle className="font-display text-xl font-extrabold">{title}</DrawerTitle>
            <DrawerDescription>{description}</DrawerDescription>
          </DrawerHeader>
          {body}
        </DrawerContent>
      </Drawer>
    );
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border-base-300 bg-base-100 sm:max-w-md">
        <DialogHeader className="text-start">
          <DialogTitle className="font-display text-xl font-extrabold">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
}
