/**
 * lib/encounters.ts
 *
 * Encounter difficulty by XP budget (SRD 5.2.1 "Combat Encounter Difficulty"): each character
 * brings an XP budget for Low, Moderate, or High difficulty, and the encounter's monsters are
 * bought from the party's total budget using their XP values. The game rolls the difficulty, never
 * the AI, and tells the AI the rolled tier and its budget. Table checked against two published
 * copies of the 2024 table; spot-check against the SRD text.
 */

export type Tier = "Low" | "Moderate" | "High";

// Level 1 to 20: [Low, Moderate, High] XP per character
const BUDGET: [number, number, number][] = [
  [50, 75, 100], [100, 150, 200], [150, 225, 400], [250, 375, 500], [500, 750, 1100],
  [600, 1000, 1400], [750, 1300, 1700], [1000, 1700, 2100], [1300, 2000, 2600], [1600, 2300, 3100],
  [1900, 2900, 4100], [2200, 3700, 4700], [2600, 4200, 5400], [2900, 4900, 6200], [3300, 5400, 7800],
  [3800, 6100, 9800], [4500, 7200, 11700], [5000, 8700, 14200], [5500, 10700, 17200], [6400, 13200, 22000],
];

const TIER_INDEX: Record<Tier, number> = { Low: 0, Moderate: 1, High: 2 };

/** Total XP budget for a party of the given size at the given difficulty. */
export function partyBudget(level: number, partySize: number, tier: Tier): number {
  const row = BUDGET[Math.min(20, Math.max(1, Math.trunc(level))) - 1];
  return row[TIER_INDEX[tier]] * Math.max(1, Math.trunc(partySize));
}

function randomBelow(max: number): number {
  const buf = new Uint32Array(1);
  globalThis.crypto.getRandomValues(buf);
  return buf[0] % max;
}

/** Rolls a d20: 1 or 2 is High, 3 to 6 is Moderate, 7 to 20 is Low. */
export function rollTier(roll: (max: number) => number = randomBelow): Tier {
  const d20 = roll(20) + 1;
  return d20 <= 2 ? "High" : d20 <= 6 ? "Moderate" : "Low";
}

function fmt(n: number): string {
  return n.toLocaleString("en-US");
}

function dice6(n: number, roll: (max: number) => number): number {
  let sum = 0;
  for (let i = 0; i < n; i++) sum += roll(6) + 1;
  return sum;
}

/** Rolls the value of a hoard in gold: Moderate 2d6 x 15 x level, High 4d6 x 25 x level, boss 6d6 x 40 x level (our own scale, not an SRD table). */
function treasure(kind: "Moderate" | "High" | "Boss", level: number, roll: (max: number) => number): string {
  const lvl = Math.min(20, Math.max(1, Math.trunc(level)));
  const gp =
    kind === "Moderate" ? dice6(2, roll) * 15 * lvl : kind === "High" ? dice6(4, roll) * 25 * lvl : dice6(6, roll) * 40 * lvl;
  const magic = kind === "Boss" || (kind === "High" && roll(20) + 1 >= 17);
  return `worth about ${fmt(gp)} gp in coins, gems, and goods${magic ? ", plus one magic item that fits the level" : ""}`;
}

/** Rolls what a dungeon room holds: d20 1-8 fight, 9-12 traps, 13-15 puzzle, 16-17 treasure, 18-20 empty. */
export function rollRoomKind(level: number, partySize: number, roll: (max: number) => number = randomBelow): string {
  const d20 = roll(20) + 1;
  if (d20 <= 8) {
    const t = rollTier(roll);
    const guards = t === "Low" ? "" : `, guarding treasure ${treasure(t, level, roll)}`;
    return `Fight, ${t} (${fmt(partyBudget(level, partySize, t))} XP)${guards}`;
  }
  if (d20 <= 12) {
    return roll(20) + 1 <= 1
      ? "Trap room (the whole room is a trap)"
      : "Room with traps (a hidden or obvious hazard in an otherwise ordinary room)";
  }
  if (d20 <= 15) return roll(20) + 1 <= 10 ? `Puzzle room that guards treasure ${treasure("Moderate", level, roll)}` : "Puzzle room (a way onward or a clue, no treasure)";
  if (d20 <= 17) return `Treasure room (loot ${treasure("Moderate", level, roll)}; it may be hidden or locked)`;
  return "Empty room (a rest spot, a passage, or a scene of the dungeon's story)";
}

/** Lines for the AI: the party's budgets, this turn's rolled difficulty, and (before a dungeon exists) rolled fights for its rooms. */
export function encounterPromptLines(level: number, partySize: number, hasDungeon: boolean): string[] {
  const low = partyBudget(level, partySize, "Low");
  const mod = partyBudget(level, partySize, "Moderate");
  const high = partyBudget(level, partySize, "High");
  const tier = rollTier();
  const lines = [
    `ENCOUNTER BUDGETS (SRD 5.2.1; the game rolls difficulty, not you): party of ${partySize} at level ${level}: Low ${fmt(low)} XP, Moderate ${fmt(mod)} XP, High ${fmt(high)} XP. Low should end in victory with no casualties; Moderate can be lethal if the party is depleted; High could be lethal for one or more characters. If a fight starts this turn that is not already planned in a dungeon room, its difficulty was rolled by the game: ${tier} (${fmt(partyBudget(level, partySize, tier))} XP). Choose monsters whose SRD XP values add up to that budget without going over, and do not pick another difficulty.`,
  ];
  if (!hasDungeon) {
    const plan = Array.from({ length: 10 }, (_v, i) => `Room ${i + 2}: ${rollRoomKind(level, partySize)}`);
    lines.push(
      `If you create a dungeon this turn, the game rolled what each room holds (a d20 per room; a fight then gets its own d20 for difficulty). The entrance is a quiet room with no fight. Then, for your rooms in order: ${plan.join("; ")}. Use the first rolls for as many rooms as you plan (6 to 12 in all), and make the last room the boss room, a High fight (${fmt(high)} XP) guarding the dungeon's best treasure, ${treasure("Boss", level, randomBelow)}. You choose which room gets which roll and where on the map it sits, but keep each room's rolled contents, and fill in the details (monsters, trap, puzzle, treasure) in its note.`,
    );
  }
  return lines;
}
