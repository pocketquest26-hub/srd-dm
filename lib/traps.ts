/**
 * lib/traps.ts
 *
 * The player's traplines: snares and iron hunting traps they have set out. They leave the pack when set and
 * live here, in the Groups part of the Notes. The game rolls for catches (never the AI), a trap holds at most
 * one catch, and catches come back as food when the player checks the traps.
 */

import type { PlaySheet } from "@/lib/campaign";
import type { EquipmentItem } from "@/lib/srd-data";
import { absMinutes } from "@/lib/domain";
import type { WorldClock } from "@/lib/world-clock";

export type TrapKind = "snare" | "iron" | "fish";

export interface SetTrap {
  id: string;
  kind: TrapKind;
  where: string;
  /** What it is holding right now, if anything. */
  catch?: string;
  /** Fish traps hold several fish at once (up to FISH_TRAP_MAX). */
  haul?: string[];
}

export interface TrapLine {
  traps: SetTrap[];
  /** Story time, in minutes since day 1, of the last daily roll. */
  lastRoll: number;
  nextId: number;
}

export const MAX_TRAPS = 24;
const MAX_CATCHUP_DAYS = 14;
const FISH_TRAP_MAX = 4;
const DAY = 1440;
/** Chance out of 100, per trap per day, that something is caught. */
const CHANCE: Record<TrapKind, number> = { snare: 40, iron: 30, fish: 40 };

const SMALL_GAME: { name: string; weight: number }[] = [
  { name: "Hare", weight: 4 },
  { name: "Rabbit", weight: 3 },
  { name: "Grouse", weight: 2 },
  { name: "Pheasant", weight: 2 },
  { name: "Quail", weight: 1 },
  { name: "Squirrel", weight: 1 },
];
const MEDIUM_GAME: { name: string; weight: number }[] = [
  { name: "Fox", weight: 14 },
  { name: "Badger", weight: 20 },
  { name: "Wild Turkey", weight: 10 },
  { name: "Young Wild Boar", weight: 50 },
  { name: "Beaver", weight: 35 },
  { name: "Mountain Goat Kid", weight: 25 },
];

const FISH: { name: string; weight: number }[] = [
  { name: "Trout", weight: 2 },
  { name: "Perch", weight: 1 },
  { name: "Carp", weight: 5 },
  { name: "Eel", weight: 2 },
  { name: "Pike", weight: 6 },
  { name: "Crayfish", weight: 1 },
];

const KIND_LABEL: Record<TrapKind, string> = { snare: "snare", iron: "iron hunting trap", fish: "fish trap" };

function isRec(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function txt(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}
function wholeNum(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.trunc(n) : null;
}
function kindOf(v: unknown): TrapKind | null {
  const s = typeof v === "string" ? v.toLowerCase() : "";
  if (s.includes("fish") || s.includes("weir") || s.includes("eel") || s.includes("crayfish")) return "fish";
  if (s.includes("snare") || s.includes("noose") || s.includes("wire")) return "snare";
  if (s.includes("iron") || s.includes("jaw") || s.includes("steel") || s.includes("hunting") || s.includes("trap")) return "iron";
  return null;
}
/** Does a pack item count as this kind of trap? */
function itemIsKind(name: string, kind: TrapKind): boolean {
  const n = name.toLowerCase();
  if (kind === "snare") return /\bsnares?\b/.test(n);
  if (kind === "fish") return /\bfish\b.*\b(traps?|baskets?)\b|\b(weir|eel trap)\b/.test(n);
  if (/\bfish\b/.test(n)) return false;
  return /\b(iron|hunting|steel|jaw)\b.*\btraps?\b|\btraps?\b/.test(n) && !/\bsnares?\b/.test(n);
}
function itemNameFor(kind: TrapKind): string {
  return kind === "snare" ? "Snare" : kind === "fish" ? "Fish Trap" : "Iron Hunting Trap";
}

/** Rolls one day (or a few) of catches for the traps that are empty. */
export function tickTraps(line: TrapLine | undefined, clock: WorldClock, rand: (maxExclusive: number) => number): TrapLine | undefined {
  if (!line || line.traps.length === 0) return line;
  const now = absMinutes(clock);
  let days = Math.floor((now - line.lastRoll) / DAY);
  if (days <= 0) return line;
  const lastRoll = days > MAX_CATCHUP_DAYS ? now - ((now - line.lastRoll) % DAY) : line.lastRoll + days * DAY;
  days = Math.min(days, MAX_CATCHUP_DAYS);
  const traps = line.traps.map((t) => ({ ...t }));
  for (let d = 0; d < days; d++) {
    for (const t of traps) {
      if (t.kind === "fish") {
        const have = t.haul?.length ?? 0;
        if (have < FISH_TRAP_MAX && rand(100) < CHANCE.fish) {
          const n = Math.min(FISH_TRAP_MAX - have, 1 + rand(2));
          const got: string[] = [];
          for (let i = 0; i < n; i++) got.push(FISH[rand(FISH.length)].name);
          t.haul = [...(t.haul ?? []), ...got];
        }
        continue;
      }
      if (t.catch) continue;
      if (rand(100) < CHANCE[t.kind]) {
        const table = t.kind === "snare" ? SMALL_GAME : MEDIUM_GAME;
        t.catch = table[rand(table.length)].name;
      }
    }
  }
  return { ...line, traps, lastRoll };
}

function addFood(sheet: PlaySheet, name: string, dest: "pack" | "hoard" | "store"): PlaySheet {
  const table = [...SMALL_GAME, ...MEDIUM_GAME, ...FISH];
  const weight = table.find((a) => a.name === name)?.weight ?? 2;
  const itemName = `${name} (fresh catch)`;
  const equipment = sheet.equipment.map((e) => ({ ...e }));
  const at = equipment.findIndex((e) => e.name.toLowerCase() === itemName.toLowerCase());
  if (at >= 0) {
    equipment[at].quantity += 1;
  } else {
    const item: EquipmentItem = {
      name: itemName,
      quantity: 1,
      equipped: false,
      weight,
      category: "Food",
      notes: dest === "pack" ? "Caught in the player's traps." : "Brought in from the traps by the player's people; goes to the camp.",
      ...(dest === "hoard" ? { forHoard: true } : dest === "store" ? { forStore: true } : {}),
    };
    equipment.push(item);
  }
  return { ...sheet, equipment };
}

/** Applies the AI's trap orders: set, pick up, collect. The game checks every number and moves the items. */
export function applyTrapChanges(
  line: TrapLine | undefined,
  change: unknown,
  sheet: PlaySheet,
  clock: WorldClock,
): { line: TrapLine | undefined; sheet: PlaySheet } {
  if (!isRec(change)) return { line, sheet };
  const out: TrapLine = line
    ? { ...line, traps: line.traps.map((t) => ({ ...t })) }
    : { traps: [], lastRoll: absMinutes(clock), nextId: 1 };
  let next: PlaySheet = { ...sheet, equipment: sheet.equipment.map((e) => ({ ...e })) };

  const take = (kind: TrapKind, count: number): number => {
    let have = 0;
    for (const e of next.equipment) if (itemIsKind(e.name, kind)) have += e.quantity;
    const use = Math.min(count, have);
    let left = use;
    next.equipment = next.equipment
      .map((e) => {
        if (left <= 0 || !itemIsKind(e.name, kind)) return e;
        const t = Math.min(left, e.quantity);
        left -= t;
        return { ...e, quantity: e.quantity - t };
      })
      .filter((e) => e.quantity > 0);
    return use;
  };

  for (const raw of Array.isArray(change.set) ? change.set.slice(0, 8) : []) {
    if (!isRec(raw)) continue;
    const kind = kindOf(raw.kind);
    if (!kind) continue;
    let count = Math.max(1, Math.min(MAX_TRAPS, wholeNum(raw.count) ?? 1));
    count = Math.min(count, MAX_TRAPS - out.traps.length);
    if (count <= 0) continue;
    // Traps the player made on the spot (rope and wire) need no pack item; bought or carried ones leave the pack.
    const made = raw.made_on_the_spot === true;
    const placed = made ? count : take(kind, count);
    const where = txt(raw.where, 80);
    if (out.traps.length === 0) out.lastRoll = absMinutes(clock);
    for (let i = 0; i < placed; i++) out.traps.push({ id: `t${out.nextId++}`, kind, where });
  }

  for (const raw of Array.isArray(change.pick_up) ? change.pick_up.slice(0, 8) : []) {
    if (!isRec(raw)) continue;
    const kind = kindOf(raw.kind);
    if (!kind) continue;
    const count = Math.max(1, wholeNum(raw.count) ?? 1);
    const wantWhere = txt(raw.where, 80).toLowerCase();
    let got = 0;
    out.traps = out.traps.filter((t) => {
      if (got >= count || t.kind !== kind) return true;
      if (wantWhere && !t.where.toLowerCase().includes(wantWhere)) return true;
      got++;
      return false;
    });
    if (got > 0) {
      const name = itemNameFor(kind);
      const at = next.equipment.findIndex((e) => e.name.toLowerCase() === name.toLowerCase());
      if (at >= 0) next.equipment[at] = { ...next.equipment[at], quantity: next.equipment[at].quantity + got };
      else next.equipment.push({ name, quantity: got, equipped: false, weight: kind === "snare" ? 0.1 : kind === "fish" ? 4 : 25, category: "Gear" });
    }
  }

  // The player checks the traps: the catches go in their own pack. Members of their organization check them: the catches go to the camp (the hoard for a dragon).
  const who = change.collect === "members" ? "members" : change.collect === true || change.collect === "player" ? "player" : null;
  if (who) {
    const dest = who === "player" ? "pack" : next.dragon ? "hoard" : "store";
    for (const t of out.traps) {
      if (t.haul && t.haul.length > 0) {
        for (const f of t.haul) next = addFood(next, f, dest);
        delete t.haul;
      }
      if (!t.catch) continue;
      next = addFood(next, t.catch, dest);
      delete t.catch;
    }
  }

  return { line: out.traps.length > 0 ? out : undefined, sheet: next };
}

/** The AI-only lines for the game state. Nothing when no traps are set. */
export function trapPromptLines(line: TrapLine | undefined): string[] {
  if (!line || line.traps.length === 0) return [];
  const byKind = (k: TrapKind) => line.traps.filter((t) => t.kind === k);
  const parts: string[] = [];
  for (const k of ["snare", "iron", "fish"] as TrapKind[]) {
    const list = byKind(k);
    if (list.length === 0) continue;
    parts.push(`${list.length} ${KIND_LABEL[k]}${list.length === 1 ? "" : "s"} set`);
  }
  const held = line.traps.flatMap((t) => [...(t.catch ? [t.catch] : []), ...(t.haul ?? [])]);
  return [
    `TRAPLINE (private; the game rolls the catches, never you): ${parts.join("; ")}. ${
      held.length > 0
        ? `Holding a catch right now: ${held.join(", ")}. Tell the player exactly this when they check the traps, then report trap_changes.collect (\"player\" if the player checks them, \"members\" if people of their organization do).`
        : "Nothing is caught right now, so if the player checks the traps they are all empty."
    } A snare or iron trap holds one catch at most; a fish trap can hold up to 4 fish. Do not invent catches. The game itself puts every catch in the right inventory when you report trap_changes.collect, so NEVER also add the fish or game with add_items (that would give the player each catch twice).`,
  ];
}

/**
 * The game adds every trap catch itself (as "<animal> (fresh catch)"). When the Dungeon Master also lists the same catch
 * as its own item in the same turn ("You gather the eel into your pack"), the player would get it twice. This takes the
 * Dungeon Master's copy back out: for each animal the game just collected, any plain-named stack of that animal that grew
 * this turn goes back to the amount it was before the turn.
 */
export function dropDuplicateCatches(baseline: PlaySheet, preTraps: PlaySheet, afterTraps: PlaySheet): PlaySheet {
  const key = (n: string) => n.toLowerCase().replace(/\s*\([^)]*\)\s*/g, " ").trim().replace(/s$/, "");
  const isFresh = (n: string) => /\(fresh catch\)/i.test(n);
  const collected = new Set<string>();
  for (const e of afterTraps.equipment) {
    if (!isFresh(e.name)) continue;
    const was = preTraps.equipment.find((p) => p.name.toLowerCase() === e.name.toLowerCase())?.quantity ?? 0;
    if (e.quantity > was) collected.add(key(e.name));
  }
  if (collected.size === 0) return afterTraps;
  const equipment = afterTraps.equipment
    .map((e) => {
      if (isFresh(e.name) || !collected.has(key(e.name))) return e;
      const was = baseline.equipment.find((b) => b.name.toLowerCase() === e.name.toLowerCase())?.quantity ?? 0;
      return e.quantity > was ? { ...e, quantity: was } : e;
    })
    .filter((e) => e.quantity > 0);
  return { ...afterTraps, equipment };
}
