"use client";

import { useEffect, useState } from "react";
import { Download, ImageIcon, Share2 } from "lucide-react";
import { toast } from "sonner";
import { BANK_BY_ID, istTime, shareLine, type Status } from "@upi-down/shared";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { bankUrl } from "@/lib/config";
import { featureCopy } from "@/lib/feature-copy";
import { useT } from "@/lib/i18n";
import { useLive } from "@/lib/live";
import { isNative } from "@/lib/native";
import { useIsNative } from "@/lib/use-native";
import { devicePlugin } from "@/lib/native-device";

type Card = {
  name: string;
  status: Status;
  statusLabel: string;
  reports: string;
  updated: string;
  disclaimer: string;
  rtl: boolean;
};

function blobOf(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Image unavailable"))), "image/png");
  });
}

async function renderCard(card: Card): Promise<Blob> {
  try {
    if (document.fonts?.ready) {
      await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 1000))]);
    }
  } catch {}
  const canvas = document.createElement("canvas");
  const width = 1080;
  const pad = 80;
  canvas.width = width;
  canvas.height = 1400;
  let ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  const family = getComputedStyle(document.body).fontFamily || "sans-serif";

  const lines = (text: string, font: string) => {
    const c = ctx!;
    c.font = font;
    const out: string[] = [];
    let line = "";
    for (const word of text.split(/\s+/)) {
      const next = line ? line + " " + word : word;
      if (c.measureText(next).width <= width - pad * 2) {
        line = next;
        continue;
      }
      if (line) out.push(line);
      line = "";
      for (const ch of Array.from(word)) {
        if (c.measureText(line + ch).width > width - pad * 2 && line) {
          out.push(line);
          line = ch;
        } else line += ch;
      }
    }
    if (line) out.push(line);
    return out;
  };

  const color =
    card.status === "down" ? "#a8321f" : card.status === "slow" ? "#805600" : card.status === "ok" ? "#276b35" : "#35372f";
  const blocks = [
    { text: "UPI Down?", size: 42, weight: 800, color: "#35372f", gap: 90 },
    { text: card.name, size: 68, weight: 800, color: "#171a14", gap: 55 },
    { text: card.statusLabel, size: 104, weight: 800, color, gap: 55 },
    { text: card.reports, size: 40, weight: 500, color: "#303329", gap: 30 },
    { text: card.updated, size: 32, weight: 400, color: "#4c4f43", gap: 75 },
    { text: card.disclaimer, size: 29, weight: 400, color: "#4c4f43", gap: 70 },
  ];
  const prepared = blocks.map((b) => {
    const font = b.weight + " " + b.size + "px " + family + ", sans-serif";
    return { ...b, font, lines: lines(b.text, font) };
  });
  const height = Math.max(
    850,
    pad * 2 +
      prepared.reduce((sum, b) => sum + b.lines.length * Math.round(b.size * 1.4) + b.gap, 0) +
      60,
  );
  canvas.height = height;
  ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.fillStyle = "#f7f4e9";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, width, 18);
  ctx.textBaseline = "top";
  ctx.textAlign = card.rtl ? "right" : "left";
  if ("direction" in ctx) ctx.direction = card.rtl ? "rtl" : "ltr";
  const x = card.rtl ? width - pad : pad;
  let y = pad;
  for (const b of prepared) {
    ctx.font = b.font;
    ctx.fillStyle = b.color;
    for (const line of b.lines) {
      ctx.fillText(line, x, y);
      y += Math.round(b.size * 1.4);
    }
    y += b.gap;
  }
  ctx.font = "600 36px " + family + ", sans-serif";
  ctx.fillStyle = "#171a14";
  ctx.fillText("upidown.page", x, height - pad - 45);
  return blobOf(canvas);
}

function dataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read image"));
    reader.readAsDataURL(blob);
  });
}

export function ShareStatusImage({ bankId, status }: { bankId: string; status: Status }) {
  const { t, lang, dir } = useT();
  const f = featureCopy(lang);
  const { snapshot } = useLive();
  const [open, setOpen] = useState(false);
  const [image, setImage] = useState<{ blob: Blob; url: string } | null>(null);
  const [failed, setFailed] = useState(false);
  const bank = BANK_BY_ID[bankId];
  const entity = snapshot?.banks.find((b) => b.id === bankId);
  const date = snapshot ? new Date(snapshot.updatedAt) : null;
  const dateLabel = date
    ? new Intl.DateTimeFormat(lang === "en" ? "en-IN" : lang + "-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Kolkata",
      }).format(date)
    : "";
  const card: Card = {
    name: bank?.name ?? bankId,
    status,
    statusLabel: t.status[status],
    reports: entity && entity.total > 0 ? t.reportsIn15(entity.total) : snapshot ? t.noReports15 : t.noReportsShort,
    updated: date ? t.updated + " " + dateLabel + ", " + istTime(date) + " IST" : "",
    disclaimer: t.disclaimer,
    rtl: dir === "rtl",
  };
  const serialized = JSON.stringify(card);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let url: string | null = null;
    setImage(null);
    setFailed(false);
    void renderCard(JSON.parse(serialized) as Card)
      .then((blob) => {
        if (cancelled) return;
        url = URL.createObjectURL(blob);
        setImage({ blob, url });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [open, serialized]);

  if (!bank) return null;
  const filename = bankId + "-upi-status.png";
  const native = useIsNative();

  function download() {
    if (!image) return;
    const a = document.createElement("a");
    a.href = image.url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function shareImage() {
    if (!image || !bank) return;
    const text = bank.short + ": " + t.status[status];
    const url = bankUrl(bankId);
    try {
      if (isNative()) {
        const device = await devicePlugin();
        if (!device) throw new Error("Sharing unavailable");
        const data = (await dataUrl(image.blob)).split(",")[1];
        const saved = await device.saveShareImage({ data });
        const { Share } = await import("@capacitor/share");
        await Share.share({ title: f("imageTitle"), text: text + "\n" + url, files: [saved.uri], dialogTitle: f("shareImage") });
        return;
      }
      const file = new File([image.blob], filename, { type: "image/png" });
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: f("imageTitle"), text: text + "\n" + url });
        return;
      }
      download();
    } catch (e) {
      const message = String((e as Error)?.message ?? e);
      if ((e as Error)?.name === "AbortError" || /cancel/i.test(message)) return;
      toast.error(f("imageError"));
    }
  }

  const button =
    "inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[4px] border border-base-300 px-3 py-2 text-center font-medium hover:bg-base-200 disabled:opacity-60";

  return (
    <>
      <button type="button" className={button} onClick={() => setOpen(true)} disabled={!snapshot}>
        <ImageIcon className="size-4 shrink-0" aria-hidden />
        {f("shareImage")}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          showCloseButton={false}
          dir={dir}
          className="max-h-[90dvh] overflow-y-auto border-base-300 bg-base-100 p-4 text-base-content"
        >
          <DialogTitle>{f("imageTitle")}</DialogTitle>
          <DialogDescription className="sr-only">{shareLine(bank.short, status)}</DialogDescription>
          {failed ? (
            <p role="alert" className="py-6 text-sm">{f("imageError")}</p>
          ) : image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={image.url}
              alt={bank.name + ": " + t.status[status] + ". " + card.reports + ". " + card.updated}
              className="mx-auto h-auto max-h-[55dvh] w-full object-contain"
            />
          ) : (
            <div className="h-64 bg-base-200" aria-busy="true" />
          )}
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              disabled={!image}
              onClick={() => void shareImage()}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-[4px] bg-base-content px-3 py-2 font-semibold text-base-100 disabled:opacity-60"
            >
              <Share2 className="size-4 shrink-0" aria-hidden />
              {t.share}
            </button>
            {!native && (
              <button type="button" disabled={!image} onClick={download} className={button}>
                <Download className="size-4 shrink-0" aria-hidden />
                {f("download")}
              </button>
            )}
          </div>
          <button type="button" onClick={() => setOpen(false)} className={button}>
            {f("close")}
          </button>
        </DialogContent>
      </Dialog>
    </>
  );
}
