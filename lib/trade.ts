/**
 * lib/trade.ts
 *
 * Selling and storing gear. The player marks a stack to Sell (blue) or to Store at camp (amber); the stack is
 * split off from the rest. When the Dungeon Master says the party can sell here, the sell window lists the blue
 * stacks at SRD default prices (half value, full for treasure), changed by how well the party knows the buyer.
 * A haggle roll is made by the game, never by the AI.
 */

import type { PlaySheet } from "@/lib/campaign";
import type { EquipmentItem } from "@/lib/srd-data";
import { sellsAtFull, unitValueGp } from "@/lib/item-value";

export type MarkKind = "sell" | "store" | "take";

/** Price multiplier for how well the buyer knows the party: -2 (bad blood) to +4 (a trusted partner). */
export function rapportMultiplier(rapport: number): number {
  const r = Math.max(-2, Math.min(4, Math.trunc(rapport)));
  return 1 + r * 0.05;
}

/** What one of this item sells for, in copper pieces, before rapport and haggling. */
export function unitSellCp(item: EquipmentItem): number {
  const value = unitValueGp(item) * (sellsAtFull(item.name) ? 1 : 0.5);
  return Math.max(0, Math.round(value * 100));
}

/** Splits `count` of a stack off and marks it. Marking the whole stack just flags it. */
export function markStack(equipment: EquipmentItem[], index: number, kind: MarkKind, count: number): EquipmentItem[] {
  const item = equipment[index];
  if (!item) return equipment;
  const n = Math.max(1, Math.min(item.quantity, Math.trunc(count)));
  const flag =
    kind === "sell"
      ? { forSale: true, forStore: false, forHoard: false, forTake: false }
      : kind === "take"
        ? { forTake: true, forSale: false, forStore: false, forHoard: false }
        : { forStore: true, forSale: false, forHoard: false, forTake: false };
  const marked: EquipmentItem = { ...item, ...flag, quantity: n, equipped: false };
  delete marked.markQty;
  if (n >= item.quantity) return equipment.map((e, i) => (i === index ? marked : e));
  const rest: EquipmentItem = { ...item, quantity: item.quantity - n };
  const out = [...equipment];
  out.splice(index, 1, rest, marked);
  return out;
}

function sameStack(a: EquipmentItem, b: EquipmentItem): boolean {
  const { quantity: _qa, ...ra } = a;
  const { quantity: _qb, ...rb } = b;
  void _qa;
  void _qb;
  return JSON.stringify(ra) === JSON.stringify(rb);
}

/** Clears a mark and folds the stack back into a matching unmarked one. */
export function unmarkStack(equipment: EquipmentItem[], index: number): EquipmentItem[] {
  const item = equipment[index];
  if (!item) return equipment;
  const clean: EquipmentItem = { ...item, forSale: false, forStore: false, forHoard: false, forTake: false };
  delete clean.markQty;
  const twin = equipment.findIndex((e, i) => i !== index && !e.forSale && !e.forStore && !e.forHoard && !e.forTake && sameStack(e, clean));
  if (twin < 0) return equipment.map((e, i) => (i === index ? clean : e));
  return equipment
    .map((e, i) => (i === twin ? { ...e, quantity: e.quantity + clean.quantity } : e))
    .filter((_, i) => i !== index);
}

export interface SaleLine {
  owner: string;
  name: string;
  quantity: number;
  cp: number;
}

/** Every stack marked to sell across the party, with its base price in copper. */
export function saleLines(sheet: PlaySheet, companions: { sheet: PlaySheet; inParty: boolean }[], rapport: number): SaleLine[] {
  const mult = rapportMultiplier(rapport);
  const out: SaleLine[] = [];
  const add = (owner: string, items: EquipmentItem[]) => {
    for (const e of items) {
      if (!e.forSale) continue;
      const cp = Math.round(unitSellCp(e) * Math.max(1, e.quantity) * mult);
      out.push({ owner, name: e.name, quantity: Math.max(1, e.quantity), cp });
    }
  };
  add(sheet.name, sheet.equipment);
  for (const c of companions) if (c.inParty) add(c.sheet.name, c.sheet.equipment);
  return out;
}

export interface HaggleOutcome {
  die: number;
  bonus: number;
  total: number;
  /** Change to the price, as a fraction (0.15 means 15% more). */
  change: number;
  text: string;
}

export const HAGGLE_DC = 12;

/** The game's haggle, a Persuasion check: a d20 plus the best Persuasion bonus at the table, +1 for each helper (up to +3). */
export function haggle(chaMods: number[], die: number): HaggleOutcome {
  const sorted = [...chaMods].sort((a, b) => b - a);
  const lead = sorted[0] ?? 0;
  const help = Math.min(3, Math.max(0, sorted.length - 1));
  const bonus = lead + help;
  const total = die + bonus;
  let change = 0;
  let text = "The buyer holds firm on the first offer.";
  if (die === 1) {
    change = -0.2;
    text = "A fumbled pitch: the buyer is offended and cuts the offer.";
  } else if (total >= 25 || die === 20) {
    change = 0.25;
    text = "A masterful haggle: the buyer pays well over the odds.";
  } else if (total >= 20) {
    change = 0.15;
    text = "A strong haggle: the buyer raises the offer.";
  } else if (total >= HAGGLE_DC) {
    change = 0.05;
    text = "A fair haggle: the buyer adds a little.";
  } else if (total >= 8) {
    change = 0;
    text = "The buyer holds firm on the first offer.";
  } else {
    change = -0.1;
    text = "The haggle goes badly: the buyer trims the offer.";
  }
  return { die, bonus, total, change, text };
}

export function cpToCoins(cp: number): { gp: number; sp: number; cp: number } {
  const n = Math.max(0, Math.round(cp));
  return { gp: Math.floor(n / 100), sp: Math.floor((n % 100) / 10), cp: n % 10 };
}

export function cpText(cp: number): string {
  const c = cpToCoins(cp);
  const bits = [c.gp ? `${c.gp} gp` : "", c.sp ? `${c.sp} sp` : "", c.cp ? `${c.cp} cp` : ""].filter(Boolean);
  return bits.length > 0 ? bits.join(" ") : "0 gp";
}

/**
 * Sells every stack marked to sell, right inside a Dungeon Master turn (there is no sell button): at the game's prices,
 * with a haggle when the player asked for one. Returns null when nothing is marked.
 */
export function autoSale(
  sheet: PlaySheet,
  companions: { sheet: PlaySheet; inParty: boolean }[],
  trade: { merchant: string; rapport: number },
  wantsHaggle: boolean,
  rand: (maxExclusive: number) => number,
): { sheet: PlaySheet; companions: typeof companions; line: string } | null {
  const lines = saleLines(sheet, companions, trade.rapport);
  if (lines.length === 0) return null;
  const baseCp = lines.reduce((t, l) => t + l.cp, 0);
  let outcome: HaggleOutcome | null = null;
  let who: string[] = [];
  if (wantsHaggle) {
    const party = [
      { name: sheet.name, mod: sheet.skills.persuasion?.bonus ?? sheet.abilities.cha.modifier },
      ...companions.filter((c) => c.inParty).map((c) => ({ name: c.sheet.name, mod: c.sheet.skills.persuasion?.bonus ?? c.sheet.abilities.cha.modifier })),
    ];
    who = party.map((p) => p.name).slice(0, 4);
    outcome = haggle(party.slice(0, 4).map((p) => p.mod), rand(20) + 1);
  }
  const finalCp = Math.max(0, Math.round(baseCp * (1 + (outcome?.change ?? 0))));
  const coins = cpToCoins(finalCp);
  const keep = (items: EquipmentItem[]) => items.filter((e) => !e.forSale);
  const nextSheet: PlaySheet = {
    ...sheet,
    equipment: keep(sheet.equipment),
    coins: { ...sheet.coins, gp: sheet.coins.gp + coins.gp, sp: sheet.coins.sp + coins.sp, cp: sheet.coins.cp + coins.cp },
  };
  const nextCompanions = companions.map((c) => (c.inParty ? { ...c, sheet: { ...c.sheet, equipment: keep(c.sheet.equipment) } } : c));
  const soldText = lines.map((l) => (l.quantity > 1 ? `${l.name} x${l.quantity}` : l.name)).join(", ");
  const haggleText = outcome ? ` after haggling (${who.join(" and ")}: d20 ${outcome.die} + ${outcome.bonus} = ${outcome.total}; ${outcome.text})` : "";
  return { sheet: nextSheet, companions: nextCompanions, line: `Sold to ${trade.merchant}: ${soldText} for ${cpText(finalCp)}${haggleText}.` };
}
