/**
 * lib/world-clock.ts
 *
 * The game keeps the calendar and the "is anything big happening" timer, not the AI.
 * - Time moves in four-hour blocks, six to a day: morning, afternoon, evening, dusk, midnight, pre-dawn.
 * - After the main threat is resolved there is a calm period that scales with how big it was.
 * - After the calm, each new day has a small chance of a new development, and that chance
 *   rises slowly the longer things stay quiet. Side quests do not reset this timer.
 *
 * Pure code (no AI, no cost). Dice are passed in so this file also works in the browser.
 */

export const TIMES = ["morning", "afternoon", "evening", "dusk", "midnight", "predawn"] as const;
export type TimeOfDay = (typeof TIMES)[number];

/** The dark hours, when thieves and other night business happen. */
export const NIGHT_TIMES: readonly TimeOfDay[] = ["dusk", "midnight", "predawn"];

/** Reads a time of day the AI or an older save wrote ("night", "pre-dawn") and returns a valid one, or null. */
export function parseTime(raw: unknown): TimeOfDay | null {
  if (typeof raw !== "string") return null;
  const t = raw.toLowerCase().replace(/[^a-z]/g, "");
  if (t === "night") return "midnight";
  return TIMES.includes(t as TimeOfDay) ? (t as TimeOfDay) : null;
}

export const THREAT_SIZES = ["minor", "moderate", "major", "epic"] as const;
export type ThreatSize = (typeof THREAT_SIZES)[number];

export interface WorldClock {
  /** Day 1 is the first day of the adventure. */
  day: number;
  time: TimeOfDay;
  /** "active": a main threat is driving the story. "calm": the region is recovering. */
  status: "active" | "calm";
  threatSize?: ThreatSize;
  resolvedDay?: number;
  /** Last day of the guaranteed peace. */
  calmUntilDay?: number;
  /** A new development the game has decided will happen; the AI is told once, then it is cleared. */
  pendingEvent?: string;
  /** Minutes of story time that have not yet added up to a full four-hour block. */
  carryMinutes?: number;
  /**
   * The hidden regional threat. "dormant": it has not emerged yet (new campaigns start this way).
   * "emerged" (or missing, for older saves): it is part of the story.
   */
  regionalThreat?: "dormant" | "emerged";
  /** Minutes of story time since the last long rest (or brumation). */
  awakeMinutes?: number;
  /** Sleep-deprivation saves already resolved since the last long rest. */
  sleepChecks?: number;
}

/** Without a long rest, a Constitution save comes due every 24 hours (48 hours for a dragon). */
export function sleepStretchMinutes(dragon: boolean): number {
  return (dragon ? 48 : 24) * 60;
}

export function sleepSaveDc(clock: WorldClock): number {
  return 12 + 5 * (clock.sleepChecks ?? 0);
}

export function sleepSaveDue(clock: WorldClock, dragon: boolean): boolean {
  return Math.floor((clock.awakeMinutes ?? 0) / sleepStretchMinutes(dragon)) > (clock.sleepChecks ?? 0);
}

/** Tells the AI about sleep deprivation, only when it matters. */
export function sleepPromptLines(clock: WorldClock, dragon: boolean): string[] {
  const hours = Math.floor((clock.awakeMinutes ?? 0) / 60);
  if (sleepSaveDue(clock, dragon)) {
    return [
      `SLEEP SAVE DUE NOW: the character has gone about ${hours} hours without a long rest. Early this turn, roll a Constitution saving throw with the roll tool against DC ${sleepSaveDc(clock)} (the rolled total is final; apply the character's Constitution save bonus). Then report it in character_changes.sleep_save as "passed" or "failed" (a failed save is one more level of exhaustion; the game applies it, so do NOT also use exhaustion_change). Show the tiredness in the narration.`,
    ];
  }
  if (hours >= (dragon ? 36 : 18)) {
    return [`SLEEP: the character has gone about ${hours} hours without a long rest; show growing tiredness. A Constitution save will come due at ${dragon ? 48 : 24} hours.`];
  }
  return [];
}

export const DEFAULT_CLOCK: WorldClock = { day: 1, time: "morning", status: "active" };

/** A brand new campaign: the regional threat sleeps for three in-game weeks, then wakes only by a low daily chance or by the player's choices. */
export const NEW_CAMPAIGN_CLOCK: WorldClock = { day: 1, time: "morning", status: "active", regionalThreat: "dormant" };

/** Days of guaranteed quiet before any daily chance of the regional threat emerging is rolled (three weeks). */
export const DORMANT_DAYS = 21;
/** The flat daily chance after that. It does not rise over time. */
const EMERGENCE_CHANCE = 0.01;

/** Guaranteed peace after a threat, in days, by how big it was (inclusive range). */
const CALM_DAYS: Record<ThreatSize, [number, number]> = {
  minor: [3, 5],
  moderate: [5, 9],
  major: [9, 16],
  epic: [16, 30],
};

/** After the peace ends: first day's chance, how much it grows each quiet day, and the ceiling. */
const BASE_CHANCE = 0.01;
const CHANCE_STEP = 0.01;
const MAX_CHANCE = 0.35;
const MAX_PERIODS_PER_TURN = 180; // thirty days

/** Starting points for a new development. The AI weaves one into the story using what already happened. */
const EVENT_SEEDS = [
  "Survivors or remnants of the earlier trouble regroup, seeking revenge or to take back what they lost.",
  "A rival, rogue adventurer, or opportunist moves to exploit the power vacuum left behind.",
  "A rumor or clue suggests a bigger power was behind the earlier trouble.",
  "A mundane calamity strikes the area, such as sickness, bad weather, a fire, or a failing food supply.",
  "A stranger arrives with a request or a mystery that needs someone brave to look into it.",
  "Creatures from the wilds or a nearby ruin grow bolder and begin to threaten travelers.",
  "Someone from the character's past, or someone affected by their earlier choices, shows up.",
  "A traveling merchant, noble, or official arrives, bringing opportunity and intrigue.",
];

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Reads the clock out of the campaign notes, falling back to a fresh one if anything is off. */
export function getClock(notes: { clock?: unknown } | null | undefined): WorldClock {
  const c = notes?.clock;
  if (!isRecord(c)) return { ...DEFAULT_CLOCK };
  const day = typeof c.day === "number" && Number.isFinite(c.day) ? Math.max(1, Math.trunc(c.day)) : 1;
  const time = parseTime(c.time) ?? "morning";
  const status = c.status === "calm" ? "calm" : "active";
  const out: WorldClock = { day, time, status };
  if (THREAT_SIZES.includes(c.threatSize as ThreatSize)) out.threatSize = c.threatSize as ThreatSize;
  if (typeof c.resolvedDay === "number") out.resolvedDay = c.resolvedDay;
  if (typeof c.calmUntilDay === "number") out.calmUntilDay = c.calmUntilDay;
  if (typeof c.pendingEvent === "string" && c.pendingEvent) out.pendingEvent = c.pendingEvent.slice(0, 400);
  if (c.regionalThreat === "dormant") out.regionalThreat = "dormant";
  if (c.regionalThreat === "emerged") out.regionalThreat = "emerged";
  if (typeof c.carryMinutes === "number" && Number.isFinite(c.carryMinutes)) out.carryMinutes = c.carryMinutes;
  if (typeof c.awakeMinutes === "number" && Number.isFinite(c.awakeMinutes)) out.awakeMinutes = Math.max(0, c.awakeMinutes);
  if (typeof c.sleepChecks === "number" && Number.isFinite(c.sleepChecks)) out.sleepChecks = Math.max(0, Math.trunc(c.sleepChecks));
  return out;
}

export function formatClock(clock: WorldClock): string {
  const t = clock.time === "predawn" ? "Pre-dawn" : clock.time.charAt(0).toUpperCase() + clock.time.slice(1);
  return `Day ${clock.day}, ${t}`;
}

/** The main threat has been dealt with: start the calm period. Does nothing if no threat is active. */
export function resolveThreat(clock: WorldClock, size: ThreatSize, rand: (maxExclusive: number) => number): WorldClock {
  if (clock.status !== "active" || clock.regionalThreat === "dormant") return clock;
  const [lo, hi] = CALM_DAYS[size];
  const days = lo + rand(hi - lo + 1);
  return {
    ...clock,
    status: "calm",
    threatSize: size,
    resolvedDay: clock.day,
    calmUntilDay: clock.day + days,
    pendingEvent: undefined,
  };
}

/** The regional threat wakes (the player went looking for it, the backstory holds it, or the dice said so). */
export function emergeRegionalThreat(clock: WorldClock, seed?: string): WorldClock {
  if (clock.regionalThreat !== "dormant") return clock;
  return {
    ...clock,
    status: "active",
    regionalThreat: "emerged",
    pendingEvent:
      seed ??
      "The hidden regional situation (described above) now begins to emerge: bring in the first rumors, signs or an incident connected to it, and let it build gradually from there.",
  };
}

function rollDailyEvent(clock: WorldClock, rand: (maxExclusive: number) => number): WorldClock {
  if (clock.regionalThreat === "dormant") {
    // Three quiet weeks first, then a flat, low chance each new day.
    if (clock.day <= DORMANT_DAYS) return clock;
    if (rand(10000) >= EMERGENCE_CHANCE * 10000) return clock;
    return emergeRegionalThreat(clock);
  }
  if (clock.status !== "calm" || clock.pendingEvent || clock.calmUntilDay === undefined) return clock;
  const daysPastCalm = clock.day - clock.calmUntilDay;
  if (daysPastCalm <= 0) return clock;
  const chance = Math.min(MAX_CHANCE, BASE_CHANCE + CHANCE_STEP * (daysPastCalm - 1));
  if (rand(10000) >= chance * 10000) return clock;
  return {
    day: clock.day,
    time: clock.time,
    status: "active",
    pendingEvent: EVENT_SEEDS[rand(EVENT_SEEDS.length)],
  };
}

/** Moves time forward by four-hour blocks, rolling for a new development at each new day after the calm. */
export function advanceClock(clock: WorldClock, periods: number, rand: (maxExclusive: number) => number): WorldClock {
  let c: WorldClock = { ...clock };
  const steps = Math.max(0, Math.min(MAX_PERIODS_PER_TURN, Math.trunc(periods)));
  for (let i = 0; i < steps; i++) {
    const next = TIMES.indexOf(c.time) + 1;
    if (next >= TIMES.length) {
      c = { ...c, time: "morning", day: c.day + 1 };
      c = rollDailyEvent(c, rand);
    } else {
      c = { ...c, time: TIMES[next] };
    }
  }
  return c;
}

/** Jumps the calendar forward by whole days with no daily events (used for a long brumation, which is slept through). */
export function skipDays(clock: WorldClock, days: number): WorldClock {
  const n = Math.max(0, Math.min(40000, Math.trunc(days)));
  return n > 0 ? { ...clock, day: clock.day + n } : clock;
}

/** The part of the AI's prompt that states the clock and what the AI may or may not do. */
export function clockPromptLines(clock: WorldClock): string[] {
  const lines = [`WORLD CLOCK (kept by the game; do not change it yourself): ${formatClock(clock)}.`];
  if (clock.regionalThreat === "dormant") {
    lines.push(
      `REGIONAL THREAT: DORMANT. It is day ${clock.day}; the hidden regional situation has NOT emerged and, by the game's rules, cannot be rolled for until after day ${DORMANT_DAYS} (three in-game weeks), after which the game rolls a small, flat chance each day (it does not rise over time) and will tell you when it begins. Until then show no sign of it: no rumors, omens, raiders, undead, cults, dragon sightings, or mentions by anyone. The player is free to take jobs, do side quests, explore dungeons and caves, hunt ordinary monsters, travel and build their character; these are local, small-scale adventures, not the regional situation. If the character's backstory holds an enemy or wrong of its own, that story is allowed to run. EMERGENCE BY CHOICE: if the player knowingly goes looking for the sort of thing that could become the hidden regional situation and enters it or stirs it up (for example, seeking out a dragon and entering its den, waking the dragon, opening a cursed castle, finding the cult's temple), it emerges NOW: report regional_threat_emerged with a short reason, and make what they found the real start of the regional situation. Do the same on the first turn if the character's backstory itself holds a regional-scale threat (for example bandit armies, an invading horde or a rising undead force) that the story starts in the middle of.`,
    );
  } else if (clock.pendingEvent) {
    lines.push(
      "NEW DEVELOPMENT: the peace is ending. Within this turn or the next, introduce the following into the story naturally, building on what has already happened in the campaign (do not announce it as a game event):",
      clock.pendingEvent,
    );
  } else if (clock.status === "calm") {
    lines.push(
      `The main threat was resolved on day ${clock.resolvedDay ?? "?"} and the region is in a period of calm. Do NOT introduce any new threat, enemy, or crisis on your own. Show the aftermath and ordinary life: recovery, gratitude, grief, rebuilding, rumors, weather, trade, conversations, downtime. If the player goes looking for trouble (exploring a ruin or cave, hunting a known monster, taking a small job), that is allowed and does not end the calm. The game will tell you when something new begins.`,
    );
  } else {
    lines.push("The main threat is still active. Keep the central storyline focused on it.");
  }
  return lines;
}
