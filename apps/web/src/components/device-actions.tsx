"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { BANK_BY_ID } from "@upi-down/shared";
import { bankSlug } from "@/lib/config";
import { requestMyBanks } from "@/lib/home-actions";
import { useT } from "@/lib/i18n";
import { isNative } from "@/lib/native";
import { devicePlugin } from "@/lib/native-device";
import { BankPick } from "./bank-pick";

export function DeviceActions() {
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useT();
  const [reportOpen, setReportOpen] = useState(false);
  const [myBanks, setMyBanks] = useState(false);

  useEffect(() => {
    if (!isNative()) return;
    let cancelled = false;
    const cleanup: (() => void)[] = [];

    const handle = (action?: string) => {
      if (!action || cancelled) return;
      setReportOpen(false);
      if (action === "report") {
        setReportOpen(true);
      } else if (action === "my-banks") {
        requestMyBanks();
        setMyBanks(true);
        if (window.location.pathname !== "/" && window.location.pathname !== "/index.html") router.push("/");
      } else if (action === "home") {
        router.push("/");
      } else if (action.startsWith("bank:")) {
        const id = action.slice(5);
        if (Object.hasOwn(BANK_BY_ID, id)) router.push("/" + bankSlug(id) + "/");
      }
    };

    void devicePlugin().then(async (device) => {
      if (!device || cancelled) return;
      const take = () => {
        void device.takeAction().then((r) => handle(r.action)).catch(() => {});
      };
      const listener = await device.addListener("action", take);
      if (cancelled) {
        void listener.remove();
        return;
      }
      cleanup.push(() => void listener.remove());
      take();
    }).catch(() => {});

    void import("@capacitor/local-notifications")
      .then(async ({ LocalNotifications }) => {
        const listener = await LocalNotifications.addListener("localNotificationActionPerformed", (event) => {
          const action: unknown = event.notification?.extra?.action;
          if (typeof action === "string") handle(action);
        });
        if (cancelled) void listener.remove();
        else cleanup.push(() => void listener.remove());
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      cleanup.forEach((fn) => fn());
    };
  }, [router]);

  useEffect(() => {
    if (!myBanks || (pathname !== "/" && pathname !== "/index.html")) return;
    let tries = 0;
    const timer = window.setInterval(() => {
      tries++;
      const board = document.getElementById("board");
      if (board || tries > 30) {
        window.clearInterval(timer);
        setMyBanks(false);
        if (board) {
          board.scrollIntoView({ block: "start" });
          const fav = document.querySelector<HTMLElement>('[data-board-tab="fav"]');
          fav?.focus({ preventScroll: true });
        }
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [myBanks, pathname]);

  return (
    <BankPick
      open={reportOpen}
      onOpenChange={setReportOpen}
      title={t.reportPickTitle}
      description={t.reportPickHint}
      onPick={(id) => {
        setReportOpen(false);
        router.push("/" + bankSlug(id) + "/#report");
      }}
    />
  );
}
