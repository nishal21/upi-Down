"use client";

import { useRouter } from "next/navigation";
import { bankSlug } from "@/lib/config";
import { useLive } from "@/lib/live";
import { BankEmbed } from "./bank-embed";
import { BankHistory } from "./bank-history";
import { BankPanel } from "./bank-panel";
import { WatchBank } from "./watch-bank";

const EMPTY_SPARK = Array<number>(24).fill(0);

export function BankPage({ bankId }: { bankId: string }) {
  const router = useRouter();
  const { snapshot } = useLive();
  const spark = snapshot?.banks.find((b) => b.id === bankId)?.spark ?? EMPTY_SPARK;

  return (
    <>
      <div className="mb-4 flex justify-end">
        <WatchBank bankId={bankId} />
      </div>
      <BankPanel bankId={bankId} onPickBank={(id) => router.push(`/${bankSlug(id)}/`)} />
      <BankHistory bankId={bankId} spark={spark} />
      <BankEmbed bankId={bankId} />
    </>
  );
}
