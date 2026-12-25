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
/** Once a night, at midnight: an unguarded base has a 3% chance that thieves get in. */
const UNGUARDED_THEFT_PER_100 = 3;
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
    const copy: EquipmentItem = { ...source, quantity: amount, equipped: false };
    delete copy.storedIn;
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
    }))
    .filter((i) => i.name)
    .slice(0, MAX_STORED_KINDS);
  return {
    name,
    guarded: raw.guarded === true,
    ...(txt(raw.guardNote, 200) ? { guardNote: txt(raw.guardNote, 200) } : {}),
    playerHere: raw.playerHere === true,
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
): { base: BaseStash | undefined; sheet: PlaySheet } {
  const next: PlaySheet = structuredClone(sheet);
  let base = normalizeBase(previous);
  if (base) delete base.pendingTheft; // the DM was told about it last turn

  if (isRec(change)) {
    if (!base && isRec(change.establish)) {
      const name = txt(change.establish.name, 60);
      if (name) {
        base = {
          name,
          guarded: change.establish.guarded === true,
          ...(txt(change.establish.guard_note, 200) ? { guardNote: txt(change.establish.guard_note, 200) } : {}),
          playerHere: true,
          items: [],
          coins: emptyCoins(),
        };
      }
    }

    if (base) {
      if (typeof change.guarded === "boolean") base.guarded = change.guarded;
      if (typeof change.guard_note === "string") {
        const note = txt(change.guard_note, 200);
        if (note) base.guardNote = note;
        else delete base.guardNote;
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

  // Stacks the player marked "Store at camp" go into storage whenever the party is at the base.
  if (base && base.playerHere && !sheet.dragon) {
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

  // Thieves: one roll each night, at midnight, only with the party away and something worth taking.
  // Unguarded: a 3% chance the thieves get in and take things. Guarded: only a 1% chance anyone tries, and the guards
  // and traps then decide how it goes (the thieves may be caught or killed, turned back, or one of them slips through).
  if (base && !base.playerHere && (base.items.length > 0 || hasCoins(base.coins))) {
    const steps = Math.max(0, Math.min(MAX_THEFT_PERIODS, Math.trunc(periods)));
    let tried = false;
    let idx = TIMES.indexOf(startTime);
    for (let s = 0; s < steps && !tried; s++) {
      idx = (idx + 1) % TIMES.length;
      if (TIMES[idx] !== "midnight") continue;
      if (rand(100) < (base.guarded ? GUARDED_ATTEMPT_PER_100 : UNGUARDED_THEFT_PER_100)) tried = true;
    }
    if (tried) {
      const takeSome = (kinds: number, coinShare: number): string[] => {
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
        return taken;
      };
      if (!base.guarded) {
        const taken = takeSome(1 + rand(3), 0.5);
        base.pendingTheft = (
          taken.length > 0
            ? `Thieves broke into the unguarded ${base.name} while the party was away and took: ${taken.join(", ")}.`
            : `Thieves broke into the unguarded ${base.name} while the party was away, but found nothing worth taking.`
        ).slice(0, 400);
      } else {
        const roll = rand(100) + 1;
        const guards = base.guardNote ? ` (its guards and traps: ${base.guardNote})` : "";
        if (roll <= 15) {
          base.pendingTheft = `Thieves tried the guarded ${base.name}${guards} while the party was away. The guards and traps killed the thief or thieves. Tell the player, naturally, when they return: bodies, blood and what was found on them are for you to describe.`.slice(0, 400);
        } else if (roll <= 35) {
          base.pendingTheft = `Thieves tried the guarded ${base.name}${guards} while the party was away. The guards caught the thief or thieves alive and hold them. Tell the player when they return; who sent them and what they know is for you to decide.`.slice(0, 400);
        } else if (roll <= 70) {
          base.pendingTheft = `Thieves tried the guarded ${base.name}${guards} while the party was away, but the guards and traps turned them back and nothing was taken.`.slice(0, 400);
        } else {
          const taken = takeSome(1, 0.05);
          base.pendingTheft = (
            taken.length > 0
              ? `A thief slipped past the guards at ${base.name}${guards} while the party was away and got out with: ${taken.join(", ")}. The guards raised the alarm too late.`
              : `A thief slipped past the guards at ${base.name}${guards} but found nothing worth carrying.`
          ).slice(0, 400);
        }
      }
    }
  }

  return { base, sheet: next };
}

/** What the AI is told about the base each turn. */
export function basePromptLines(base: BaseStash | undefined): string[] {
  if (!base) {
    return ["BASE: the player has no home or base yet. If they gain one in the story, report it with base_changes.establish."];
  }
  const where = base.playerHere ? "the party is here now" : "the party is away";
  const guard = base.guarded ? `GUARDED${base.guardNote ? ` (${base.guardNote})` : ""}` : "UNGUARDED";
  const stored = base.items.map((i) => (i.quantity > 1 ? `${i.name} x${i.quantity}` : i.name));
  const coins = COIN_KEYS.filter((k) => base.coins[k] > 0).map((k) => `${base.coins[k]} ${k}`);
  const lines = [
    `BASE: ${base.name}, ${guard}; ${where}. Stored there: ${stored.length > 0 ? stored.join(", ") : "nothing"}${coins.length > 0 ? `; coins: ${coins.join(", ")}` : ""}.`,
  ];
  if (base.pendingTheft) {
    lines.push(
      `THEFT (rolled by the game; it already happened): ${base.pendingTheft} Work this into the story naturally, when the party returns or hears of it. Do not undo it, and do not invent theft of your own.`,
    );
  }
  return lines;
}
