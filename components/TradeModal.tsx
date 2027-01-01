"use client";

import { useState } from "react";
import type { Campaign } from "@/lib/campaign";
import { HAGGLE_DC, cpText, saleLines } from "@/lib/trade";
import { errText } from "@/lib/error-text";

/** The sell window: what is marked to sell, at what price, and a haggle roll for a better one. */
export default function TradeModal({
  campaign,
  onChange,
  onClose,
}: {
  campaign: Campaign;
  onChange: (c: Campaign) => void;
  onClose: () => void;
}) {
  const trade = campaign.notes.trade;
  const companions = (campaign.notes.companions ?? []).filter((c) => c.inParty);
  const party = [
    { name: campaign.character_sheet.name, mod: campaign.character_sheet.skills.persuasion?.bonus ?? campaign.character_sheet.abilities.cha.modifier },
    ...companions.map((c) => ({ name: c.sheet.name, mod: c.sheet.skills.persuasion?.bonus ?? c.sheet.abilities.cha.modifier })),
  ];
  const [haggling, setHaggling] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<{ text: string; total: string } | null>(null);
  if (!trade) return null;

  const lines = saleLines(campaign.character_sheet, companions, trade.rapport);
  const total = lines.reduce((t, l) => t + l.cp, 0);
  const rapportText =
    trade.rapport > 0 ? `They know you well: prices +${trade.rapport * 5}%.` : trade.rapport < 0 ? `They distrust you: prices ${trade.rapport * 5}%.` : "A stranger to them: standard prices.";

  async function sell(withHaggle: boolean) {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/trade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId: campaign.id, haggleWith: withHaggle ? picked : [] }),
      });
      const j = (await res.json()) as {
        error?: string;
        campaign?: Campaign;
        finalCp?: number;
        outcome?: { die: number; bonus: number; total: number; text: string } | null;
        who?: string[];
      };
      if (!res.ok || !j.campaign) throw new Error(j.error ?? "The sale failed.");
      onChange(j.campaign);
      setResult({
        total: cpText(j.finalCp ?? 0),
        text: j.outcome ? `${(j.who ?? []).join(" and ")} rolled ${j.outcome.die} + ${j.outcome.bonus} = ${j.outcome.total}. ${j.outcome.text}` : "Sold at the standard price.",
      });
    } catch (e) {
      setErr(errText(e, "The sale failed."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
      <div className="max-h-[90vh] w-full max-w-sm overflow-y-auto rounded-xl border border-sky-400/40 bg-neutral-900 p-4">
        {result ? (
          <>
            <h3 className="mb-2 text-sm font-bold text-sky-200">Sold for {result.total}</h3>
            <p className="mb-4 text-sm text-neutral-300">{result.text}</p>
            <button type="button" onClick={onClose} className="w-full rounded-lg bg-amber-400 py-2 text-sm font-bold text-neutral-950">
              Done
            </button>
          </>
        ) : (
          <>
            <h3 className="text-sm font-bold text-sky-200">Sell to {trade.merchant}</h3>
            {trade.place && <p className="text-xs text-neutral-400">{trade.place}</p>}
            <p className="mb-3 mt-1 text-xs text-neutral-400">{rapportText}</p>
            {lines.length === 0 ? (
              <p className="mb-4 text-sm text-neutral-400">Nothing is marked to sell. Tick items in your Inventory (blue Sell), then come back.</p>
            ) : (
              <ul className="mb-3 space-y-1 text-sm text-neutral-200">
                {lines.map((l, i) => (
                  <li key={`${l.owner}-${l.name}-${i}`} className="flex justify-between gap-3">
                    <span>
                      {l.name}
                      {l.quantity > 1 ? ` x${l.quantity}` : ""}
                      {party.length > 1 ? <span className="text-neutral-500"> ({l.owner})</span> : null}
                    </span>
                    <span className="shrink-0 text-sky-200">{cpText(l.cp)}</span>
                  </li>
                ))}
                <li className="flex justify-between gap-3 border-t border-neutral-700 pt-1 font-semibold">
                  <span>Total offer</span>
                  <span className="text-sky-200">{cpText(total)}</span>
                </li>
              </ul>
            )}
            {haggling && lines.length > 0 && (
              <div className="mb-3 rounded-lg border border-neutral-700 p-2">
                <p className="mb-1 text-xs text-neutral-400">
                  Who haggles? It is a Persuasion check. The best Persuasion leads, and each helper adds +1 (up to +3). The roll is a d20 plus Persuasion against DC {HAGGLE_DC}: a high roll earns more coin, a low roll costs you.
                </p>
                {party.map((p) => (
                  <label key={p.name} className="flex items-center justify-between py-1 text-sm text-neutral-200">
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-sky-500"
                        checked={picked.includes(p.name)}
                        onChange={() => setPicked((cur) => (cur.includes(p.name) ? cur.filter((n) => n !== p.name) : [...cur, p.name]))}
                      />
                      {p.name}
                    </span>
                    <span className="text-xs text-neutral-400">Persuasion {p.mod >= 0 ? `+${p.mod}` : p.mod}</span>
                  </label>
                ))}
              </div>
            )}
            {err && <p className="mb-2 text-xs text-red-300">{err}</p>}
            <div className="flex flex-col gap-2">
              {lines.length > 0 && !haggling && (
                <button type="button" disabled={busy} onClick={() => setHaggling(true)} className="rounded-lg border border-sky-400 py-2 text-sm font-semibold text-sky-200">
                  Haggle
                </button>
              )}
              {lines.length > 0 && haggling && (
                <button type="button" disabled={busy || picked.length === 0} onClick={() => void sell(true)} className="rounded-lg bg-sky-500 py-2 text-sm font-bold text-neutral-950 disabled:opacity-40">
                  Roll the haggle and sell
                </button>
              )}
              {lines.length > 0 && (
                <button type="button" disabled={busy} onClick={() => void sell(false)} className="rounded-lg bg-amber-400 py-2 text-sm font-bold text-neutral-950 disabled:opacity-40">
                  Sell at {cpText(total)}
                </button>
              )}
              <button type="button" disabled={busy} onClick={onClose} className="rounded-lg border border-neutral-700 py-2 text-sm text-neutral-300">
                Not now
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
