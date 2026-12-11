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

/** Rolls a d20: 1 or 2 is High, 3 to 10 is Moderate, 11 to 20 is Low. */
export function rollTier(roll: (max: number) => number = randomBelow): Tier {
  const d20 = roll(20) + 1;
  return d20 <= 2 ? "High" : d20 <= 10 ? "Moderate" : "Low";
}

function fmt(n: number): string {
  return n.toLocaleString("en-US");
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
    const rolled = Array.from({ length: 8 }, () => {
      const t = rollTier();
      return `${t} (${fmt(partyBudget(level, partySize, t))} XP)`;
    });
    lines.push(
      `If you create a dungeon this turn, the game rolled the difficulty of its fights. Give the rooms that have a fight these budgets, in order: ${rolled.join(", ")}. The final boss room is always High (${fmt(high)} XP). Rooms without a fight (traps, puzzles, rest, treasure) need none, and you may leave out rolled fights you do not need.`,
    );
  }
  return lines;
}
