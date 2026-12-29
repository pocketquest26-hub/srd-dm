"use client";

import type { BaseStash, Campaign } from "@/lib/campaign";
import { partyLoad, type ItemLine } from "@/lib/encumbrance";
import { rarityRank, rarityTextClass } from "@/lib/item-info";
import { useState } from "react";
import { AGES, COIN_KINDS, COIN_NAME, coinText, stashOf, type CoinKind, attunedCount, attunementSlots, hoardBonus, hoardReach, isRobbed, merchantChancePct, stolenValue, type HoardItem } from "@/lib/dragon";
import { createClient } from "@/lib/supabase/client";
import { markStack, unmarkStack, type MarkKind } from "@/lib/trade";
import { MASTERY_TEXT, masteryWeapon, type MasteryProperty } from "@/lib/weapon-mastery";

interface Props {
  campaign: Campaign;
  onClose: () => void;
  /** Called with the saved adventure after the player marks an item to sell. */
  onChange: (campaign: Campaign) => void;
  /** Puts text into the prompt box (and closes the Inventory). */
  onPickText: (text: string) => void;
}

const lb = (n: number) => `${Number.isInteger(n) ? n : n.toFixed(1)} lb`;

type SortKey = "name" | "category" | "rarity" | "weight";
interface SortState {
  key: SortKey;
  desc: boolean;
}

const HEADERS: { key: SortKey; label: string }[] = [
  { key: "name", label: "Item" },
  { key: "category", label: "Cat." },
  { key: "rarity", label: "Rarity" },
  { key: "weight", label: "WT." },
];

function sortLines(lines: ItemLine[], sort: SortState): ItemLine[] {
  const dir = sort.desc ? -1 : 1;
  const compare = (a: ItemLine, b: ItemLine): number => {
    switch (sort.key) {
      case "category":
        return dir * a.category.localeCompare(b.category) || a.name.localeCompare(b.name);
      case "rarity":
        return dir * (rarityRank(a.rarity) - rarityRank(b.rarity)) || a.name.localeCompare(b.name);
      case "weight":
        return dir * (a.total - b.total) || a.name.localeCompare(b.name);
      default:
        return dir * a.name.localeCompare(b.name);
    }
  };
  // Equipped items always stay at the top, then everything else in the chosen order
  return [...lines.filter((l) => l.equipped).sort(compare), ...lines.filter((l) => !l.equipped).sort(compare)];
}

/** Weight as "2 lb each / 10 lb" for stacks and "10 lb" for a single item. */
function weightText(l: ItemLine): string {
  if (l.unknown) return "not set";
  if (l.quantity > 1) return `${lb(l.each)} each / ${lb(l.total)}`;
  return lb(l.total);
}

const MASTERY_ORDER: MasteryProperty[] = ["Cleave", "Graze", "Nick", "Push", "Sap", "Slow", "Topple", "Vex"];

/** Item stats text, with "Mastery: Sap" shown as an underlined link to that property in the Weapon Masteries list. */
function StatsText({ text, onMastery }: { text: string; onMastery: (p: MasteryProperty) => void }) {
  const m = text.match(/^([\s\S]*Mastery: )(Cleave|Graze|Nick|Push|Sap|Slow|Topple|Vex)([\s\S]*)$/);
  if (!m) return <>{text}</>;
  const prop = m[2] as MasteryProperty;
  return (
    <>
      {m[1]}
      <button
        type="button"
        onClick={() => onMastery(prop)}
        className="font-semibold text-amber-200 underline underline-offset-2"
        title={`See what ${prop} does`}
      >
        {prop}
      </button>
      {m[3]}
    </>
  );
}

function ItemTable({
  lines,
  sort,
  onSort,
  onToggleSale,
  onPick,
  onMastery,
  hoardMode,
  campMode,
}: {
  hoardMode?: boolean;
  /** The camp's storage: the last column marks stacks to sell or to take back into the pack. */
  campMode?: boolean;
  lines: ItemLine[];
  sort: SortState;
  onSort: (key: SortKey) => void;
  onToggleSale: (line: ItemLine) => void;
  onPick: (name: string) => void;
  onMastery: (p: MasteryProperty) => void;
}) {
  if (lines.length === 0) return <p className="text-sm text-neutral-500">{campMode ? "Nothing stored here yet." : "Nothing carried."}</p>;
  const rows = sortLines(lines, sort);
  const grid = "grid grid-cols-[minmax(0,3.2fr)_minmax(0,0.9fr)_minmax(0,0.75fr)_minmax(0,1.2fr)_2.25rem] gap-x-2";
  return (
    <div className="text-sm text-neutral-300">
      <div className={`${grid} border-b border-neutral-700 pb-1 text-xs font-semibold uppercase tracking-wide text-amber-200`}>
        {HEADERS.map((h) => (
          <button
            key={h.key}
            type="button"
            onClick={() => onSort(h.key)}
            className={`text-left uppercase ${h.key === "weight" ? "text-right" : ""}`}
            aria-label={`Sort by ${h.label}`}
          >
            {h.label}
            {sort.key === h.key ? (sort.desc ? " \u25BC" : " \u25B2") : ""}
          </button>
        ))}
        <span className="text-center text-[9px] leading-tight tracking-normal" title={campMode ? "Mark items to sell (blue) or to take back into your pack (amber) when you are at camp" : hoardMode ? "Mark items to sell (blue) or to put in your hoard (amber) when you enter your lair" : "Mark items to sell (blue) or to store at camp (amber)"}>
          Sell/
          <br />
          {campMode ? "Take" : hoardMode ? "Hoard" : "Store"}
        </span>
      </div>
      <ul>
        {rows.map((l, i) => (
          <li
            key={`${l.name}-${i}`}
            className={`${grid} items-start border-b border-neutral-800 py-1.5 ${l.equipped ? "bg-amber-400/10" : ""}`}
          >
            <span className="min-w-0 break-words">
              <button
                type="button"
                onClick={() => onPick(l.name)}
                className={`text-left underline decoration-neutral-600 decoration-dotted underline-offset-2 ${rarityTextClass(l.rarity)}`}
                title="Tap to put this item's name in your prompt"
              >
                {l.name}
                {l.quantity > 1 ? ` x${l.quantity}` : ""}
              </button>
              {l.forSale && <span className="ml-2 rounded-full bg-sky-500/20 px-2 py-0.5 text-[10px] font-semibold text-sky-200">To sell</span>}
              {(l.forStore || (hoardMode && l.forHoard)) && <span className="ml-2 rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-semibold text-amber-200">{hoardMode ? "To hoard" : "To camp"}</span>}
              {l.forTake && <span className="ml-2 rounded-full bg-amber-400/20 px-2 py-0.5 text-[10px] font-semibold text-amber-200">To take</span>}
              {l.equipped && (
                <span className="ml-2 inline-block rounded-full bg-amber-400 px-2 py-0.5 align-middle text-[10px] font-bold uppercase text-neutral-950">
                  Equipped
                </span>
              )}
              {l.storedIn ? <span className="text-neutral-500"> (in {l.storedIn})</span> : null}
              {l.stats && (
                <span className="mt-0.5 block text-xs text-neutral-300">
                  <StatsText text={l.stats} onMastery={onMastery} />
                </span>
              )}
              {l.details && <span className="mt-0.5 block text-xs text-neutral-400">{l.details}</span>}
            </span>
            <span className="text-xs text-neutral-400">{l.category}</span>
            <span className={`text-xs ${rarityTextClass(l.rarity) || "text-neutral-300"}`}>{l.rarity}</span>
            <span className="text-right text-xs text-neutral-400">{weightText(l)}</span>
            <input
              type="checkbox"
              checked={l.forSale || Boolean(l.forStore) || Boolean(l.forTake) || (hoardMode && l.forHoard)}
              onChange={() => onToggleSale(l)}
              aria-label={campMode ? `Sell ${l.name} or take it back into your pack` : hoardMode ? `Sell ${l.name} or put it in the hoard` : `Sell or store ${l.name}`}
              className={`mx-auto mt-0.5 h-5 w-5 ${l.forStore || l.forTake || (hoardMode && l.forHoard) ? "accent-amber-500" : "accent-sky-500"}`}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

function StorageSection({
  base,
  lines,
  sort,
  onSort,
  onToggleSale,
  onPick,
  onMastery,
}: {
  base: BaseStash;
  lines: ItemLine[];
  sort: SortState;
  onSort: (key: SortKey) => void;
  onToggleSale: (line: ItemLine) => void;
  onPick: (name: string) => void;
  onMastery: (p: MasteryProperty) => void;
}) {
  const coins = (["pp", "gp", "ep", "sp", "cp"] as const).filter((k) => base.coins[k] > 0);
  const empty = base.items.length === 0 && coins.length === 0;
  return (
    <section className="mb-4 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-amber-200">Storage at {base.name}</h3>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${
            base.guarded ? "bg-emerald-900/50 text-emerald-300" : "bg-amber-900/40 text-amber-300"
          }`}
        >
          {base.guarded ? "Guarded" : "Unguarded"}
        </span>
      </div>
      {base.guarded && base.guardNote && <p className="mb-2 text-sm text-neutral-400">{base.guardNote}</p>}
      {base.layout && <p className="mb-2 text-sm text-neutral-300">{base.layout}</p>}
      {!base.guarded && (
        <p className="mb-2 text-sm text-neutral-400">
          No one is watching it. If you are away after dark, thieves may try it, though it is rare, and they do not always succeed. Sleeping here or paying someone to guard it keeps it safe.
        </p>
      )}
      {empty ? (
        <p className="text-sm text-neutral-500">Nothing stored here yet.</p>
      ) : (
        <>
          {base.items.length > 0 && (
            <ItemTable lines={lines} sort={sort} onSort={onSort} onToggleSale={onToggleSale} onPick={onPick} onMastery={onMastery} campMode />
          )}
          {coins.length > 0 && <p className="mt-2 text-sm text-neutral-300">Coins: {coins.map((k) => `${base.coins[k]} ${k}`).join(", ")}</p>}
        </>
      )}
      <p className="mt-2 text-xs text-neutral-500">Stored gear is not carried, so it does not count toward the party weight. Tick Sell/Take on a stack: it comes back into your pack the next time you are at the camp, and a Sell stack goes to the next buyer.</p>
    </section>
  );
}

/** The party's gear: total weight against how much the whole party can carry. */
export default function InventoryModal({ campaign, onClose, onChange, onPickText }: Props) {
  const [sort, setSort] = useState<SortState>({ key: "name", desc: false });
  const onSort = (key: SortKey) => setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: false }));
  const [saveError, setSaveError] = useState<string | null>(null);
  const [flash, setFlash] = useState<MasteryProperty | null>(null);

  /** Scrolls down to a mastery property in the Weapon Masteries list and highlights it. */
  function goMastery(p: MasteryProperty) {
    setFlash(p);
    document.getElementById(`mastery-${p}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  const mine = new Map<MasteryProperty, string[]>();
  for (const n of campaign.character_sheet.weaponMasteries ?? []) {
    const wp = masteryWeapon(n);
    if (wp) mine.set(wp.mastery, [...(mine.get(wp.mastery) ?? []), wp.name]);
  }
  const companions = (campaign.notes.companions ?? []).filter((c) => c.inParty);
  const party = [
    { name: campaign.character_sheet.name, sheet: campaign.character_sheet },
    ...companions.map((c) => ({ name: c.sheet.name, sheet: c.sheet })),
  ];

  const dragon = campaign.character_sheet.dragon;
  const isDragon = Boolean(dragon);
  const [tab, setTab] = useState<"pack" | "hoard" | "camp">("pack");
  const [coinInput, setCoinInput] = useState("");
  const [coinKind, setCoinKind] = useState<CoinKind>("gp");
  const [picker, setPicker] = useState<{ line: ItemLine; count: number; kind: MarkKind; camp?: boolean } | null>(null);
  const [takePicker, setTakePicker] = useState<{ id: string; name: string; max: number; count: number } | null>(null);

  /** Saves a change to the dragon's hoard record. */
  async function saveDragon(next: NonNullable<typeof dragon>) {
    setSaveError(null);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("campaigns")
        .update({ character_sheet: { ...campaign.character_sheet, dragon: next }, updated_at: new Date().toISOString() })
        .eq("id", campaign.id)
        .select("*")
        .single();
      if (error || !data) throw new Error(error?.message ?? "Could not save.");
      onChange(data as Campaign);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not save that change.");
    }
  }
  function flipHoard(id: string, key: "forSale" | "take") {
    if (!dragon) return;
    void saveDragon({ ...dragon, ledger: dragon.ledger.map((i) => (i.id === id ? { ...i, [key]: !i[key] } : i)) });
  }
  /** Marks a hoard item to come out when leaving the lair (qty = how many), or clears the mark (qty = null). */
  function setTake(id: string, qty: number | null) {
    if (!dragon) return;
    void saveDragon({
      ...dragon,
      ledger: dragon.ledger.map((i) => (i.id === id ? { ...i, take: qty !== null, takeQty: qty !== null && qty < Math.max(1, i.quantity ?? 1) ? qty : undefined } : i)),
    });
  }
  function setCoins() {
    if (!dragon) return;
    const n = Math.max(0, Math.min(campaign.character_sheet.coins[coinKind], Math.trunc(Number(coinInput) || 0)));
    const stash = { ...stashOf(dragon), [coinKind]: n };
    const any = COIN_KINDS.some((k) => stash[k] > 0);
    void saveDragon({ ...dragon, coinsToStash: undefined, stashCoins: any ? stash : undefined });
    setCoinInput("");
  }
  /** Tapping the box: unmark it, or for a stack ask how many to set aside first. */
  function requestToggle(line: ItemLine) {
    if (line.forSale || line.forStore || line.forHoard) {
      void editEquipment(line.owner, (eq) => unmarkStack(eq, line.itemIndex));
      return;
    }
    setPicker({ line, count: line.quantity, kind: "sell" });
  }

  /** The camp's stored items as table lines, with the same columns as the pack. */
  const baseLines: ItemLine[] = campaign.notes.base
    ? partyLoad([{ name: campaign.notes.base.name, sheet: { ...campaign.character_sheet, equipment: campaign.notes.base.items, attunedItems: [] } }]).members[0].lines
    : [];

  /** Tapping the box on a camp stack: unmark it, or for a stack ask how many to sell or take first. */
  function requestCampToggle(line: ItemLine) {
    if (line.forSale || line.forTake) {
      void editBase((items) => unmarkStack(items, line.itemIndex));
      return;
    }
    setPicker({ line, count: line.quantity, kind: "sell", camp: true });
  }

  /** Changes the camp's stored items and saves it. */
  async function editBase(change: (items: typeof campaign.character_sheet.equipment) => typeof campaign.character_sheet.equipment) {
    const base = campaign.notes.base;
    if (!base) return;
    setSaveError(null);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("campaigns")
        .update({ notes: { ...campaign.notes, base: { ...base, items: change(base.items) } }, updated_at: new Date().toISOString() })
        .eq("id", campaign.id)
        .select("*")
        .single();
      if (error || !data) throw new Error(error?.message ?? "Could not save.");
      onChange(data as Campaign);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not save that change.");
    }
  }

  /** Changes one person's gear list and saves it. */
  async function editEquipment(owner: number, change: (eq: typeof campaign.character_sheet.equipment) => typeof campaign.character_sheet.equipment) {
    setSaveError(null);
    try {
      const supabase = createClient();
      const patch =
        owner === 0
          ? { character_sheet: { ...campaign.character_sheet, equipment: change(campaign.character_sheet.equipment) } }
          : {
              notes: {
                ...campaign.notes,
                companions: (campaign.notes.companions ?? []).map((c) =>
                  c.id === companions[owner - 1]?.id ? { ...c, sheet: { ...c.sheet, equipment: change(c.sheet.equipment) } } : c,
                ),
              },
            };
      const { data, error } = await supabase
        .from("campaigns")
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq("id", campaign.id)
        .select("*")
        .single();
      if (error || !data) throw new Error(error?.message ?? "Could not save.");
      onChange(data as Campaign);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not save that change.");
    }
  }
  const load = partyLoad(party);
  const pct = load.capacity > 0 ? Math.min(100, Math.round((load.carried / load.capacity) * 100)) : 0;

  return (
    <div className="fixed inset-0 z-30 overflow-y-auto bg-neutral-950">
      {takePicker && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-xl border border-amber-400/40 bg-neutral-900 p-4">
            <h3 className="mb-1 text-sm font-bold text-amber-100">How many to take out of the hoard?</h3>
            <p className="mb-3 text-xs text-neutral-400">{takePicker.name}, the hoard holds {takePicker.max}.</p>
            <input
              type="range"
              min={1}
              max={takePicker.max}
              value={takePicker.count}
              onChange={(e) => setTakePicker({ ...takePicker, count: Number(e.target.value) })}
              className="w-full accent-amber-400"
              aria-label="How many to take"
            />
            <div className="mt-2 flex justify-between text-sm">
              <span className="text-neutral-200">Leave: {takePicker.max - takePicker.count}</span>
              <span className="font-semibold text-amber-200">Take: {takePicker.count}</span>
            </div>
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => setTakePicker(null)} className="flex-1 rounded-lg border border-neutral-700 py-2 text-sm text-neutral-300">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const t = takePicker;
                  setTakePicker(null);
                  setTake(t.id, t.count);
                }}
                className="flex-1 rounded-lg bg-amber-400 py-2 text-sm font-bold text-neutral-950"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
      {picker && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-xl border border-amber-400/40 bg-neutral-900 p-4">
            <h3 className="mb-1 text-sm font-bold text-amber-100">
              {picker.kind === "sell" ? "How many to sell?" : picker.kind === "take" ? "How many to take?" : isDragon ? "How many for the hoard?" : "How many to store at camp?"}
            </h3>
            {(
              <div className="mb-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => setPicker({ ...picker, kind: "sell" })}
                  className={`flex-1 rounded-lg border py-1.5 text-sm font-semibold ${picker.kind === "sell" ? "border-sky-400 bg-sky-500/20 text-sky-200" : "border-neutral-700 text-neutral-400"}`}
                >
                  Sell
                </button>
                <button
                  type="button"
                  onClick={() => setPicker({ ...picker, kind: picker.camp ? "take" : "store" })}
                  className={`flex-1 rounded-lg border py-1.5 text-sm font-semibold ${picker.kind !== "sell" ? "border-amber-400 bg-amber-400/20 text-amber-200" : "border-neutral-700 text-neutral-400"}`}
                >
                  {picker.camp ? "Take" : isDragon ? "Add to hoard" : "Store at camp"}
                </button>
              </div>
            )}
            <p className="mb-3 text-xs text-neutral-400">{picker.line.name}, {picker.camp ? `the camp holds ${picker.line.quantity}` : `you have ${picker.line.quantity}`}.</p>
            <input
              type="range"
              min={picker.line.quantity === 1 ? 0 : 1}
              max={picker.line.quantity}
              disabled={picker.line.quantity === 1}
              value={picker.count}
              onChange={(e) => setPicker({ ...picker, count: Number(e.target.value) })}
              className="w-full accent-amber-400"
              aria-label="How many to set aside"
            />
            <div className="mt-2 flex justify-between text-sm">
              <span className="text-neutral-200">{picker.camp ? "Leave" : "Keep"}: {picker.line.quantity - picker.count}</span>
              <span className={`font-semibold ${picker.kind === "sell" ? "text-sky-300" : "text-amber-200"}`}>{picker.kind === "sell" ? "To sell" : picker.kind === "take" ? "To take" : isDragon ? "To hoard" : "To camp"}: {picker.count}</span>
            </div>
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => setPicker(null)} className="flex-1 rounded-lg border border-neutral-700 py-2 text-sm text-neutral-300">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const p = picker;
                  setPicker(null);
                  if (p.camp) void editBase((items) => markStack(items, p.line.itemIndex, p.kind, p.count));
                  else void editEquipment(p.line.owner, (eq) => markStack(eq, p.line.itemIndex, p.kind, p.count));
                }}
                className="flex-1 rounded-lg bg-amber-400 py-2 text-sm font-bold text-neutral-950"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
      <div className="mx-auto max-w-xl px-4 pb-12 pt-4">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-amber-100">Party Inventory</h2>
          <button type="button" onClick={onClose} className="rounded-lg border border-neutral-600 px-3 py-1 text-sm">
            Close
          </button>
        </div>

        {(isDragon || campaign.notes.base) && (
          <div className="mb-4 flex gap-2">
            {(["pack", ...(isDragon ? ["hoard"] : []), ...(campaign.notes.base ? ["camp"] : [])] as ("pack" | "hoard" | "camp")[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTab(t)}
                className={`flex-1 rounded-lg border px-3 py-2 text-sm font-semibold ${
                  tab === t ? "border-amber-400 bg-amber-400/10 text-amber-100" : "border-neutral-700 text-neutral-300"
                }`}
              >
                {t === "pack" ? "Inventory" : t === "hoard" ? "Hoard" : "Camp"}
              </button>
            ))}
          </div>
        )}

        {tab === "camp" && campaign.notes.base ? (
          <>
            <StorageSection
              base={campaign.notes.base}
              lines={baseLines}
              sort={sort}
              onSort={onSort}
              onToggleSale={requestCampToggle}
              onPick={onPickText}
              onMastery={goMastery}
            />
            {saveError && <p className="mb-3 rounded-xl border border-red-500/50 bg-red-500/10 p-3 text-sm text-red-200">{saveError}</p>}
          </>
        ) : isDragon && tab === "hoard" && dragon ? (
          <HoardTab
            dragon={dragon}
            chance={merchantChancePct(campaign.character_sheet)}
            coins={campaign.character_sheet.coins}
            coinKind={coinKind}
            setCoinKind={setCoinKind}
            coinInput={coinInput}
            setCoinInput={setCoinInput}
            onSetCoins={setCoins}
            onFlip={flipHoard}
            onTake={(i) => {
              const have = Math.max(1, i.quantity ?? 1);
              if (i.take) setTake(i.id, null);
              else if (have > 1 && !i.coins) setTakePicker({ id: i.id, name: i.name, max: have, count: have });
              else setTake(i.id, have);
            }}
            saveError={saveError}
          />
        ) : (
        <>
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
            {load.hiddenInBags > 0 && <li>{lb(load.hiddenInBags)} is kept in magic bags and does not count.</li>}
            {load.extras.map((e) => (
              <li key={e.name}>
                {e.name}: +{lb(e.amount)} carrying capacity
              </li>
            ))}
            {load.members.flatMap((m) => m.notes.map((n) => <li key={m.name + n}>{m.name}: {n}</li>))}
          </ul>
        </section>

        {(campaign.character_sheet.loadouts?.length ?? 0) > 0 && (
          <section className="mb-4 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200">Gear sets</h3>
            <ul className="space-y-2 text-sm text-neutral-300">
              {(campaign.character_sheet.loadouts ?? []).map((set) => {
                const active = campaign.character_sheet.activeLoadout?.toLowerCase() === set.name.toLowerCase();
                return (
                  <li key={set.name} className="flex items-start justify-between gap-3">
                    <span className="min-w-0">
                      <span className="font-semibold text-amber-100">{set.name}</span>
                      {active && (
                        <span className="ml-2 inline-block rounded-full bg-amber-400 px-2 py-0.5 align-middle text-[10px] font-bold uppercase text-neutral-950">
                          In use
                        </span>
                      )}
                      <span className="block text-xs text-neutral-400">{set.items.join(", ") || "Empty"}</span>
                    </span>
                    {!active && (
                      <button
                        type="button"
                        onClick={() => onPickText(`I switch to my ${set.name} set.`)}
                        className="shrink-0 rounded-lg border border-amber-400/60 px-3 py-1 text-xs font-semibold text-amber-100"
                      >
                        Switch
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}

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
              <p className="mb-2 text-sm text-red-300">Over its limit: an overloaded magic bag can burst.</p>
            )}
            <ItemTable lines={c.contents} sort={sort} onSort={onSort} onToggleSale={requestToggle} onPick={onPickText} onMastery={goMastery} hoardMode={isDragon} />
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
            <ItemTable lines={m.lines.filter((l) => !l.storedIn || l.total > 0)} sort={sort} onSort={onSort} onToggleSale={requestToggle} onPick={onPickText} onMastery={goMastery} hoardMode={isDragon} />
            {m.coinsWeight > 0 && (
              <p className="mt-2 flex justify-between text-sm text-neutral-300">
                <span>Coins</span>
                <span className="text-neutral-400">{lb(m.coinsWeight)}</span>
              </p>
            )}
          </section>
        ))}
        <section className="mb-4 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200">Weapon Masteries</h3>
          <ul className="space-y-1.5 text-sm text-neutral-300">
            {MASTERY_ORDER.map((p) => (
              <li
                key={p}
                id={`mastery-${p}`}
                className={`rounded-lg p-2 ${flash === p ? "bg-amber-400/20 ring-1 ring-amber-400" : ""}`}
              >
                <span className="font-semibold text-amber-100">{p}</span>
                {mine.has(p) && <span className="ml-2 text-xs text-emerald-300">Yours: {mine.get(p)!.join(", ")}</span>}
                <span className="block text-xs text-neutral-400">{MASTERY_TEXT[p]}</span>
              </li>
            ))}
          </ul>
        </section>
        {saveError && <p className="mb-3 text-sm text-red-300">{saveError}</p>}
        <p className="mb-2 text-xs text-neutral-500">
          {isDragon
            ? "Tick Hoard on anything you want to keep in your hoard. It moves in when you enter your lair."
            : "Tick Sell on anything you want to sell. The Dungeon Master will offer to buy those items when you meet a merchant."}
        </p>
        <p className="text-xs text-neutral-500">
          Weights come from the SRD equipment tables. Items the game does not know are given a weight by the Dungeon Master
          when they are found.
        </p>
        </>
        )}
      </div>
    </div>
  );
}

/** The dragon's hoard: what is in it, what to sell to a visiting merchant, and what to carry out. */
function HoardTab({
  dragon,
  chance,
  coins,
  coinKind,
  setCoinKind,
  coinInput,
  setCoinInput,
  onSetCoins,
  onFlip,
  onTake,
  saveError,
}: {
  dragon: NonNullable<Campaign["character_sheet"]["dragon"]>;
  chance: number;
  coins: Record<CoinKind, number>;
  coinKind: CoinKind;
  setCoinKind: (k: CoinKind) => void;
  coinInput: string;
  setCoinInput: (v: string) => void;
  onSetCoins: () => void;
  onFlip: (id: string, key: "forSale" | "take") => void;
  onTake: (i: HoardItem) => void;
  saveError: string | null;
}) {
  const total = dragon.ledger.filter((i) => i.status !== "stolen").reduce((n, i) => n + i.value, 0);
  const gp = (n: number) => `${Math.round(n).toLocaleString("en-US")} gp`;
  const nameOf = (i: HoardItem) => `${i.name}${(i.quantity ?? 1) > 1 ? ` x${i.quantity}` : ""}${i.take && i.takeQty ? ` (taking ${i.takeQty})` : ""}`;
  return (
    <div>
      <section className="mb-4 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
        <div className="flex items-baseline justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-amber-200">Your hoard</span>
          <span className="text-lg font-bold text-amber-100">{gp(total)}</span>
        </div>
        {dragon.layout && <p className="mt-1 text-sm text-neutral-300">{dragon.layout}</p>}
        <p className="mt-1 text-sm text-neutral-300">
          {dragon.atLair ? "You are in your lair now." : "You are away from your lair."} Items you tick Hoard on in the Inventory move in when you
          enter the lair, and items you tick Take come out when you leave.
        </p>
        <p className="mt-1 text-sm text-neutral-200">
          Hoard Bonus +{hoardBonus(dragon)}. Hoard Reach {hoardReach(dragon)} miles. Lair radius {AGES[dragon.age].lair}.
        </p>
        <p className="text-sm text-neutral-300">
          Attunement slots used: {attunedCount(dragon)} of {attunementSlots(dragon)}.
          {stolenValue(dragon) > 0 ? ` Stolen: ${gp(stolenValue(dragon))}.` : ""}
          {isRobbed(dragon) ? " ROBBED: a quarter or more is gone." : ""}
        </p>
        <div className="mt-3 flex items-center gap-2">
          <select
            value={coinKind}
            onChange={(e) => setCoinKind(e.target.value as CoinKind)}
            aria-label="Kind of coin to set aside"
            className="shrink-0 rounded-lg border border-neutral-700 bg-neutral-950 px-2 py-2 text-sm"
          >
            {COIN_KINDS.map((k) => (
              <option key={k} value={k}>
                {COIN_NAME[k]} ({k})
              </option>
            ))}
          </select>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={coins[coinKind]}
            value={coinInput}
            onChange={(e) => setCoinInput(e.target.value)}
            placeholder={`how many (you have ${coins[coinKind].toLocaleString("en-US")})`}
            className="min-w-0 flex-1 rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm"
          />
          <button type="button" onClick={onSetCoins} className="shrink-0 rounded-lg border border-amber-400/60 px-3 py-2 text-xs font-semibold text-amber-100">
            Set aside
          </button>
        </div>
        {coinText(stashOf(dragon)) && (
          <p className="mt-2 text-xs text-emerald-300">{coinText(stashOf(dragon))} will go into the hoard when you enter your lair. Set a kind to 0 to take it back.</p>
        )}
      </section>

      <section className="mb-4 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
        {dragon.ledger.length === 0 ? (
          <p className="text-sm text-neutral-500">Nothing in the hoard yet.</p>
        ) : (
          <>
            <div className="grid grid-cols-[minmax(0,1fr)_2.75rem_2.75rem] gap-x-2 border-b border-neutral-700 pb-1 text-xs font-semibold uppercase tracking-wide text-amber-200">
              <span>Item</span>
              <span className="text-center">Take</span>
              <span className="text-center">Sell</span>
            </div>
            <ul>
              {[...dragon.ledger].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" })).map((i) => (
                <li key={i.id} className="grid grid-cols-[minmax(0,1fr)_2.75rem_2.75rem] items-start gap-x-2 border-b border-neutral-800 py-1.5 text-sm text-neutral-300">
                  <span className="min-w-0 break-words">
                    {nameOf(i)}
                    <span className="block text-xs text-neutral-500">
                      {gp(i.value)} · {i.where}, {i.status}
                    </span>
                  </span>
                  <input
                    type="checkbox"
                    checked={Boolean(i.take)}
                    onChange={() => onTake(i)}
                    aria-label={`Take ${i.name} out when leaving the lair`}
                    className="mx-auto mt-0.5 h-5 w-5 accent-amber-400"
                  />
                  <input
                    type="checkbox"
                    checked={Boolean(i.forSale)}
                    disabled={Boolean(i.coins)}
                    onChange={() => onFlip(i.id, "forSale")}
                    aria-label={`Sell ${i.name} to a visiting merchant`}
                    className="mx-auto mt-0.5 h-5 w-5 accent-amber-400 disabled:opacity-30"
                  />
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="mt-3 text-xs text-neutral-500">
          {chance === 0
            ? "No merchant will ever dare climb to your lair again."
            : `Each day in your lair there is about a ${Math.round(chance * 100) / 100} in 100 chance a merchant finds the nerve to visit (it drops every time you kill one). The game rolls the dice. Merchants carry limited gold and pay half value (full for gems and art).`}
        </p>
      </section>
      {saveError && <p className="mb-3 text-sm text-red-300">{saveError}</p>}
    </div>
  );
}
