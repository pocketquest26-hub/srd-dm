/**
 * lib/base.ts
 *
 * A home, camp, or other base the party works out of, with a Storage section for gear and coins the
 * party is not carrying. While the party is away, once a night at midnight there is a small chance that thieves
 * try it: 3% if nobody guards it, 1% if guarded (then the guards and traps decide how it goes). The game rolls
 * that chance, never the AI.
 */

import type { BaseStash, PlaySheet } from "@/lib/campaign";
import type { EquipmentItem } from "@/lib/srd-data";
import { TIMES, type TimeOfDay } from "@/lib/world-clock";

const COIN_KEYS = ["cp", "sp", "ep", "gp", "pp"] as const;
const MAX_STORED_KINDS = 200;
const MAX_CARRIED_KINDS = 80;
/** Once a night, at midnight: an unguarded base has a 3% chance that thieves try it. */
const UNGUARDED_ATTEMPT_PER_100 = 3;
/** Once a night, at midnight: a guarded base has a 1% chance that anyone tries it. */
const GUARDED_ATTEMPT_PER_100 = 1;
const MAX_THEFT_PERIODS = 180;

type Rec = Record<string, unknown>;

function isRec(v: unknown): v is Rec {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function txt(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function whole(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : null;
}

function asList(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

function indexOfName(items: EquipmentItem[], name: string): number {
  return items.findIndex((i) => i.name.toLowerCase() === name.toLowerCase());
}

/** Moves part of one stack from one list to another. Returns false if it could not (the other list is full). */
function moveStack(from: EquipmentItem[], to: EquipmentItem[], index: number, qty: number, toLimit: number): boolean {
  const source = from[index];
  const amount = Math.min(source.quantity, Math.max(1, qty));
  const existing = indexOfName(to, source.name);
  if (existing < 0 && to.length >= toLimit) return false;
  if (existing >= 0) {
    to[existing].quantity += amount;
  } else {
    const copy: EquipmentItem = { ...source, quantity: amount, equipped: false, forSale: false, forStore: false, forHoard: false, forTake: false };
    delete copy.storedIn;
    delete copy.markQty;
    to.push(copy);
  }
  source.quantity -= amount;
  if (source.quantity <= 0) from.splice(index, 1);
  return true;
}

function hasCoins(coins: BaseStash["coins"]): boolean {
  return COIN_KEYS.some((k) => coins[k] > 0);
}

function emptyCoins(): BaseStash["coins"] {
  return { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 };
}


const SIZES = ["Pinch", "Small", "Moderate", "Large"] as const;
/** How many kinds of items, and what share of each coin type, a theft of each size takes. */
const SIZE_TAKES: Record<(typeof SIZES)[number], { kinds: number; coinShare: number }> = {
  Pinch: { kinds: 1, coinShare: 0.01 },
  Small: { kinds: 1, coinShare: 0.04 },
  Moderate: { kinds: 2, coinShare: 0.1 },
  Large: { kinds: 3, coinShare: 0.2 },
};

/** The defenses the DM reported, or a plain default when it said only that the base is (or is not) guarded. */
function defenseOf(base: BaseStash): { guards: number; captain: boolean; traps: number; wards: number } {
  const d = base.defense;
  return {
    guards: base.guarded ? Math.max(1, d?.guards ?? 2) : 0,
    captain: base.guarded && d?.captain === true,
    traps: Math.max(0, d?.traps ?? 0),
    wards: Math.max(0, d?.wards ?? 0),
  };
}

/** One attempt on the base: a d20 heist roll against the defenses, with the chance that thieves are caught or killed. */
function runHeist(base: BaseStash, rand: (maxExclusive: number) => number): string {
  const def = defenseOf(base);
  const defended = def.guards > 0 || def.traps > 0 || def.wards > 0;
  const dc = Math.min(30, 12 + def.guards * 2 + (def.captain ? 3 : 0) + def.traps * 2 + def.wards * 3);
  const skillRoll = rand(100);
  const skill = skillRoll < 50 ? 2 : skillRoll < 80 ? 5 : skillRoll < 95 ? 8 : 12;
  const d20 = rand(20) + 1;
  const total = d20 + skill;
  const where = base.guarded ? `the guarded ${base.name}` : `the unguarded ${base.name}`;
  const what = base.guardNote ? ` (${base.guardNote})` : "";
  const away = "while the party was away";

  if (d20 === 1) {
    if (!defended) return `Thieves went for ${where} ${away}, but one stumbled and made a racket. They fled empty-handed.`;
    return rand(100) < 60
      ? `Thieves went for ${where}${what} ${away}, but the defenders were waiting and ambushed them. One or more thieves were caught alive and are held. Tell the player when they return; who sent them and what they know is for you to decide.`
      : `Thieves went for ${where}${what} ${away}, but the defenders were waiting and ambushed them. One or more thieves were killed. Tell the player when they return; describe the bodies and what was found on them.`;
  }
  if (d20 === 20 || total >= dc) {
    const baseSize = rand(100) < 40 ? 0 : rand(100) < 67 ? 1 : 2;
    const size = SIZES[Math.min(SIZES.length - 1, baseSize + (d20 === 20 || total >= dc + 5 ? 1 : 0))];
    const { kinds, coinShare } = SIZE_TAKES[size];
    const taken: string[] = [];
    for (let k = 0; k < kinds && base.items.length > 0; k++) {
      const i = rand(base.items.length);
      const stolen = base.items[i];
      taken.push(stolen.quantity > 1 ? `${stolen.name} x${stolen.quantity}` : stolen.name);
      base.items.splice(i, 1);
    }
    for (const key of COIN_KEYS) {
      const part = Math.floor(base.coins[key] * coinShare);
      if (part > 0) {
        base.coins[key] -= part;
        taken.push(`${part} ${key}`);
      }
    }
    return (
      taken.length > 0
        ? `Thieves got into ${where}${what} ${away} (a ${size.toLowerCase()} theft) and took: ${taken.join(", ")}.`
        : `Thieves got into ${where}${what} ${away} but found nothing worth taking.`
    ).slice(0, 400);
  }
  // The thieves failed. Bigger misses raise the alarm, and the defenders may catch or kill one or more of them.
  const bigMiss = total <= dc - 5;
  const caught = rand(100);
  if (defended) {
    if (bigMiss) {
      if (caught < 35) return `Thieves tried ${where}${what} ${away} and set off the alarm. One or more were caught alive and are held. Tell the player when they return; who sent them is for you to decide.`;
      if (caught < 55) return `Thieves tried ${where}${what} ${away} and set off the alarm. One or more were killed by the defenders. Tell the player when they return; describe the bodies and what was found on them.`;
      return `Thieves tried ${where}${what} ${away} and set off the alarm. They fled into the night and nothing was taken.`;
    }
    return caught < 15
      ? `Thieves tried ${where}${what} ${away}, but the defenders caught one of them alive. Tell the player when they return; who sent the thief is for you to decide. Nothing was taken.`
      : `Thieves tried ${where}${what} ${away}, but the defenders turned them back and nothing was taken.`;
  }
  return bigMiss && caught < 15
    ? `Thieves tried ${where} ${away}, but neighbors or passersby raised a shout and caught one of them. Tell the player when they return. Nothing was taken.`
    : `Thieves tried ${where} ${away}, but gave up and fled. Nothing was taken.`;
}

export function normalizeBase(raw: unknown): BaseStash | undefined {
  if (!isRec(raw)) return undefined;
  const name = txt(raw.name, 60);
  if (!name) return undefined;
  const coins = emptyCoins();
  if (isRec(raw.coins)) for (const k of COIN_KEYS) coins[k] = Math.max(0, whole(raw.coins[k]) ?? 0);
  const items: EquipmentItem[] = asList(raw.items)
    .filter(isRec)
    .map((i) => ({
      name: txt(i.name, 80),
      quantity: Math.max(1, whole(i.quantity) ?? 1),
      equipped: false,
      ...(txt(i.notes, 120) ? { notes: txt(i.notes, 120) } : {}),
      ...(typeof i.weight === "number" && Number.isFinite(i.weight) ? { weight: i.weight } : {}),
      // The Inventory columns (kind, rarity, what the item does) and the Sell / Take marks stay with the item.
      ...(txt(i.category, 40) ? { category: txt(i.category, 40) } : {}),
      ...(txt(i.rarity, 30) ? { rarity: txt(i.rarity, 30) } : {}),
      ...(txt(i.details, 400) ? { details: txt(i.details, 400) } : {}),
      ...(txt(i.tiedAt, 80) ? { tiedAt: txt(i.tiedAt, 80) } : {}),
      ...(i.forSale === true ? { forSale: true } : {}),
      ...(i.forTake === true ? { forTake: true } : {}),
    }))
    .filter((i) => i.name)
    .slice(0, MAX_STORED_KINDS);
  return {
    name,
    guarded: raw.guarded === true,
    ...(txt(raw.guardNote, 200) ? { guardNote: txt(raw.guardNote, 200) } : {}),
    ...(txt(raw.layout, 450) ? { layout: txt(raw.layout, 450) } : {}),
    playerHere: raw.playerHere === true,
    ...(isRec(raw.defense)
      ? {
          defense: {
            guards: Math.max(0, Math.min(50, whole(raw.defense.guards) ?? 0)),
            captain: raw.defense.captain === true,
            traps: Math.max(0, Math.min(20, whole(raw.defense.traps) ?? 0)),
            wards: Math.max(0, Math.min(20, whole(raw.defense.wards) ?? 0)),
          },
        }
      : {}),
    items,
    coins,
    ...(txt(raw.pendingTheft, 400) ? { pendingTheft: txt(raw.pendingTheft, 400) } : {}),
  };
}

/** Applies this turn's base changes, moves gear and coins between the character and storage, and rolls for thieves. */
export function applyBase(
  previous: BaseStash | undefined,
  change: unknown,
  sheet: PlaySheet,
  periods: number,
  startTime: TimeOfDay,
  rand: (maxExclusive: number) => number,
): { base: BaseStash | undefined; sheet: PlaySheet; atBase: boolean } {
  const next: PlaySheet = structuredClone(sheet);
  let base = normalizeBase(previous);
  // Marked "Store at camp" gear moves only on a turn the party is really at the base: the Dungeon Master reports
  // arriving or being there (player_here true), or leaving (player_here false, so the gear goes in on the way out).
  // A base that was left marked "here" by mistake never pulls gear in from far away.
  const reportedHere = isRec(change) && typeof change.player_here === "boolean" ? change.player_here : null;
  let atBase = reportedHere === true || (reportedHere === false && Boolean(base?.playerHere));
  if (base) delete base.pendingTheft; // the DM was told about it last turn

  if (isRec(change)) {
    if (!base && isRec(change.establish)) {
      const name = txt(change.establish.name, 60);
      if (name) {
        base = {
          name,
          guarded: change.establish.guarded === true,
          ...(txt(change.establish.guard_note, 200) ? { guardNote: txt(change.establish.guard_note, 200) } : {}),
          ...(txt(change.establish.layout, 450) ? { layout: txt(change.establish.layout, 450) } : {}),
          playerHere: true,
          items: [],
          coins: emptyCoins(),
        };
        atBase = true;
      }
    }

    if (base) {
      if (typeof change.guarded === "boolean") base.guarded = change.guarded;
      if (typeof change.guard_note === "string") {
        const note = txt(change.guard_note, 200);
        if (note) base.guardNote = note;
        else delete base.guardNote;
      }
      if (typeof change.layout === "string") {
        const layout = txt(change.layout, 450);
        if (layout) base.layout = layout;
        else delete base.layout;
      }
      if (isRec(change.defense)) {
        const d = change.defense;
        base.defense = {
          guards: Math.max(0, Math.min(50, whole(d.guards) ?? base.defense?.guards ?? 0)),
          captain: typeof d.captain === "boolean" ? d.captain : (base.defense?.captain ?? false),
          traps: Math.max(0, Math.min(20, whole(d.traps) ?? base.defense?.traps ?? 0)),
          wards: Math.max(0, Math.min(20, whole(d.wards) ?? base.defense?.wards ?? 0)),
        };
      }
      if (typeof change.player_here === "boolean") base.playerHere = change.player_here;

      for (const raw of asList(change.store).slice(0, 20)) {
        if (!isRec(raw)) continue;
        const name = txt(raw.name, 80);
        const i = name ? indexOfName(next.equipment, name) : -1;
        if (i < 0) continue;
        const qty = whole(raw.quantity) ?? next.equipment[i].quantity;
        moveStack(next.equipment, base.items, i, qty, MAX_STORED_KINDS);
      }

      for (const raw of asList(change.take_out).slice(0, 20)) {
        if (!isRec(raw)) continue;
        const name = txt(raw.name, 80);
        const i = name ? indexOfName(base.items, name) : -1;
        if (i < 0) continue;
        const qty = whole(raw.quantity) ?? base.items[i].quantity;
        moveStack(base.items, next.equipment, i, qty, MAX_CARRIED_KINDS);
      }

      if (isRec(change.coins_to_storage)) {
        for (const k of COIN_KEYS) {
          const d = whole(change.coins_to_storage[k]);
          if (d === null || d === 0) continue;
          if (d > 0) {
            const moved = Math.min(d, next.coins[k]);
            next.coins[k] -= moved;
            base.coins[k] += moved;
          } else {
            const moved = Math.min(-d, base.coins[k]);
            base.coins[k] -= moved;
            next.coins[k] += moved;
          }
        }
      }

      // A base lost for good: nothing is deleted, the contents come back to the party.
      if (change.abandon === true) {
        while (base.items.length > 0) {
          if (!moveStack(base.items, next.equipment, 0, base.items[0].quantity, MAX_CARRIED_KINDS)) break;
        }
        for (const k of COIN_KEYS) {
          next.coins[k] += base.coins[k];
          base.coins[k] = 0;
        }
        base = undefined;
      }
    }
  }

  // Stacks the player marked "Store at camp" go into storage only when entering, being at, or leaving the base this turn.
  if (base && atBase && !sheet.dragon) {
    const keep: EquipmentItem[] = [];
    for (const e of next.equipment) {
      if (!e.forStore) {
        keep.push(e);
        continue;
      }
      const slot: EquipmentItem[] = [{ ...e, forStore: false }];
      if (!moveStack(slot, base.items, 0, e.quantity, MAX_STORED_KINDS)) keep.push(e);
    }
    next.equipment = keep;
  }

  // Stacks the player marked "Take" (or "Sell") in the camp storage come back into the pack on the same turns: entering,
  // being at, or leaving the base. A stack marked "Sell" comes along still marked, ready for the next buyer.
  if (base && atBase && !sheet.dragon) {
    for (let i = base.items.length - 1; i >= 0; i--) {
      const it = base.items[i];
      if (!it.forTake && !it.forSale) continue;
      const sell = Boolean(it.forSale);
      const copy: EquipmentItem = { ...it, forTake: false, forStore: false, equipped: false, forSale: sell };
      delete copy.storedIn;
      delete copy.markQty;
      const twin = sell ? -1 : next.equipment.findIndex((e) => e.name.toLowerCase() === it.name.toLowerCase() && !e.forSale && !e.forStore && !e.forHoard && !e.forTake);
      if (twin >= 0) {
        next.equipment[twin] = { ...next.equipment[twin], quantity: next.equipment[twin].quantity + it.quantity };
      } else if (next.equipment.length < MAX_CARRIED_KINDS) {
        next.equipment.push(copy);
      } else {
        continue;
      }
      base.items.splice(i, 1);
    }
  }

  // Thieves: one roll each night, at midnight, only with the party away and something worth taking.
  // An attempt is a 3% chance if nobody guards the base, 1% if it is guarded. The attempt then runs like a hoard heist:
  // the thieves roll against the defenses, and the guards and traps may catch or kill one or more of them.
  if (base && !base.playerHere && (base.items.length > 0 || hasCoins(base.coins))) {
    const steps = Math.max(0, Math.min(MAX_THEFT_PERIODS, Math.trunc(periods)));
    let tried = false;
    let idx = TIMES.indexOf(startTime);
    for (let s = 0; s < steps && !tried; s++) {
      idx = (idx + 1) % TIMES.length;
      if (TIMES[idx] !== "midnight") continue;
      if (rand(100) < (base.guarded ? GUARDED_ATTEMPT_PER_100 : UNGUARDED_ATTEMPT_PER_100)) tried = true;
    }
    if (tried) base.pendingTheft = runHeist(base, rand);
  }

  return { base, sheet: next, atBase: Boolean(base) && atBase };
}

/** What the AI is told about the base each turn. */
export function basePromptLines(base: BaseStash | undefined): string[] {
  if (!base) {
    return ["BASE: the player has no home or base yet. If they gain one in the story, report it with base_changes.establish."];
  }
  const where = base.playerHere
    ? "the party is here now (if they are NOT, report base_changes.player_here false this turn)"
    : "the party is away (report base_changes.player_here true on the turn they arrive)";
  const guard = base.guarded ? `GUARDED${base.guardNote ? ` (${base.guardNote})` : ""}` : "UNGUARDED";
  const stored = base.items.map((i) => (i.quantity > 1 ? `${i.name} x${i.quantity}` : i.name));
  const coins = COIN_KEYS.filter((k) => base.coins[k] > 0).map((k) => `${base.coins[k]} ${k}`);
  const lines = [
    `BASE: ${base.name}, ${guard}; ${where}. Stored there: ${stored.length > 0 ? stored.join(", ") : "nothing"}${coins.length > 0 ? `; coins: ${coins.join(", ")}` : ""}.`,
  ];
  if (base.layout) {
    lines.push(`BASE LAYOUT (keep it consistent in every scene here; when something is built, changed or damaged, report the new full text in base_changes.layout): ${base.layout}`);
  }
  if (base.pendingTheft) {
    lines.push(
      `THEFT (rolled by the game; it already happened): ${base.pendingTheft} Work this into the story naturally, when the party returns or hears of it. Do not undo it, and do not invent theft of your own.`,
    );
  }
  return lines;
}
