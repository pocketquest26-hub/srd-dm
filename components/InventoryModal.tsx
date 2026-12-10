"use client";

import type { Campaign } from "@/lib/campaign";
import { partyLoad, type ItemLine } from "@/lib/encumbrance";

interface Props {
  campaign: Campaign;
  onClose: () => void;
}

const lb = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)} lb`;

function Lines({ lines }: { lines: ItemLine[] }) {
  if (lines.length === 0) return <p className="text-sm text-neutral-500">Nothing carried.</p>;
  return (
    <ul className="space-y-1 text-sm text-neutral-300">
      {lines.map((l, i) => (
        <li key={`${l.name}-${i}`} className="flex justify-between gap-3">
          <span>
            {l.name}
            {l.quantity > 1 ? ` x${l.quantity}` : ""}
            {l.storedIn ? <span className="text-neutral-500"> (in {l.storedIn})</span> : null}
          </span>
          <span className="shrink-0 text-neutral-400">{l.unknown ? "weight not set" : lb(l.total)}</span>
        </li>
      ))}
    </ul>
  );
}

/** The party's gear: total weight against how much the whole party can carry. */
export default function InventoryModal({ campaign, onClose }: Props) {
  const party = [
    { name: campaign.character_sheet.name, sheet: campaign.character_sheet },
    ...(campaign.notes.companions ?? []).filter((c) => c.inParty).map((c) => ({ name: c.sheet.name, sheet: c.sheet })),
  ];
  const load = partyLoad(party);
  const pct = load.capacity > 0 ? Math.min(100, Math.round((load.carried / load.capacity) * 100)) : 0;

  return (
    <div className="fixed inset-0 z-30 overflow-y-auto bg-neutral-950">
      <div className="mx-auto max-w-xl px-4 pb-12 pt-4">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-amber-100">Party Inventory</h2>
          <button type="button" onClick={onClose} className="rounded-lg border border-neutral-600 px-3 py-1 text-sm">
            Close
          </button>
        </div>

        <section className="mb-4 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
          <div className="flex items-baseline justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-amber-200">Party weight</span>
            <span className={`text-lg font-bold ${load.over ? "text-red-400" : "text-amber-100"}`}>
              {lb(load.carried)} / {lb(load.capacity)}
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-neutral-800">
            <div className={`h-full ${load.over ? "bg-red-500" : "bg-amber-500"}`} style={{ width: `${pct}%` }} />
          </div>
          {load.over && (
            <p className="mt-2 text-sm text-red-300">The party is carrying more than it can. Travel will be slowed until some gear is dropped.</p>
          )}
          <ul className="mt-3 space-y-1 text-xs text-neutral-400">
            <li>Each person can carry Strength x 15 pounds. Coins weigh 1 pound per 50.</li>
            {load.hiddenInBags > 0 && <li>{lb(load.hiddenInBags)} is kept in bags of holding and does not count.</li>}
            {load.extras.map((e) => (
              <li key={e.name}>
                {e.name}: +{lb(e.amount)} carrying capacity
              </li>
            ))}
            {load.members.flatMap((m) => m.notes.map((n) => <li key={m.name + n}>{m.name}: {n}</li>))}
          </ul>
        </section>

        {load.containers.map((c, i) => (
          <section key={`${c.name}-${i}`} className="mb-4 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
            <div className="mb-2 flex items-baseline justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-amber-200">
                {c.name} ({c.holder})
              </h3>
              <span className={`text-sm ${c.stored > c.holds ? "text-red-400" : "text-neutral-300"}`}>
                {lb(c.stored)} / {lb(c.holds)} inside · bag weighs {lb(c.weight)}
              </span>
            </div>
            {c.stored > c.holds && (
              <p className="mb-2 text-sm text-red-300">Over its limit: a Bag of Holding that is overloaded can burst.</p>
            )}
            <Lines lines={c.contents} />
          </section>
        ))}

        {load.members.map((m) => (
          <section key={m.name} className="mb-4 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
            <div className="mb-2 flex items-baseline justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-amber-200">{m.name}</h3>
              <span className="text-sm text-neutral-300">
                {lb(m.carried)} / {lb(m.capacity)} (STR {m.strength})
              </span>
            </div>
            <Lines lines={m.lines.filter((l) => !l.storedIn || l.total > 0)} />
            {m.coinsWeight > 0 && (
              <p className="mt-2 flex justify-between text-sm text-neutral-300">
                <span>Coins</span>
                <span className="text-neutral-400">{lb(m.coinsWeight)}</span>
              </p>
            )}
          </section>
        ))}
        <p className="text-xs text-neutral-500">
          Weights come from the SRD equipment tables. Items the game does not know are given a weight by the Dungeon Master
          when they are found.
        </p>
      </div>
    </div>
  );
}
