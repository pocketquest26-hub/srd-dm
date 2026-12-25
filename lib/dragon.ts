/**
 * lib/dragon.ts
 *
 * True Dragon characters. A dragon has no class: its body comes from its age (a template based on the
 * SRD dragon stat blocks), plus growth perks, a hoard that gives a small bonus, and the rules for
 * theft, brumation and difficulty. All numbers come from the "True Dragon player rules" design doc.
 * Hatchling, Adolescent, Elder and Legendary and every mechanic here are original to PocketQuest.
 * Everything in this file is pure: it takes a sheet and returns a new sheet.
 */

import type { AttackEntry, EquipmentItem, FeatureEntry } from "@/lib/srd-data";
import { sellsAtFull, stackValueGp } from "@/lib/item-value";
import { abilityModifier, ABILITY_KEYS, type AbilityKey, type SkillKey } from "@/lib/srd-data";
import type { PlaySheet } from "@/lib/campaign";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export const DRAGON_COLORS = [
  "red",
  "blue",
  "black",
  "green",
  "white",
  "gold",
  "silver",
  "brass",
  "bronze",
  "copper",
] as const;
export type DragonColor = (typeof DRAGON_COLORS)[number];

export type CoinKind = "cp" | "sp" | "ep" | "gp" | "pp";
export const COIN_KINDS: CoinKind[] = ["cp", "sp", "ep", "gp", "pp"];
export const COIN_GP: Record<CoinKind, number> = { cp: 0.01, sp: 0.1, ep: 0.5, gp: 1, pp: 10 };
export const COIN_NAME: Record<CoinKind, string> = { cp: "copper", sp: "silver", ep: "electrum", gp: "gold", pp: "platinum" };

export type HoardStatus = "in hoard" | "attuned" | "stolen" | "recovered";

export interface HoardItem {
  id: string;
  name: string;
  /** Value in gold pieces, set once when recorded. */
  value: number;
  /** "main" for the main lair, "carried", or the name of a cache. */
  where: string;
  status: HoardStatus;
  /** True for a permanent magic item (uses an attunement slot when attuned). */
  magic?: boolean;
  /** The in-game note of when and how it was added. */
  added: string;
  /** How many of it, when several like things are grouped into one line (value is then the whole group). */
  quantity?: number;
  /** The player marked it to sell to the next merchant who visits the lair. */
  forSale?: boolean;
  /** The player marked it to carry out the next time the dragon leaves the lair. */
  take?: boolean;
  /** True for the coin pile (value is its worth in gold). */
  coins?: boolean;
  /** The coin pile's coins by kind, so they come back out as the same coins. */
  coinMix?: Partial<Record<CoinKind, number>>;
  /** The inventory entry it came from, so it comes back unchanged. */
  item?: EquipmentItem;
  /** For a stack marked Take: how many come out when the dragon leaves the lair (the rest stay). Missing means all of them. */
  takeQty?: number;
}

export interface DragonState {
  color: DragonColor;
  /** Index into AGES, 0 = Hatchling. */
  age: number;
  /** XP earned since the dragon last aged up. */
  xpInAge: number;
  /**
   * Hatchlings only: how many level steps were earned under the old schedule (each step 10% dearer). Steps after those cost
   * 100 XP more than the one before. Missing on dragons made before this rule: they keep the old schedule until their next XP gain.
   */
  hatchLegacy?: number;
  /** Growth perks earned in earlier ages (levels above entry, plus one gift per age-up). */
  banked: number;
  /** Chosen perks, one id per perk point spent (see PERKS). */
  perks: string[];
  /** Swaps still available after an age-up. */
  swapsLeft: number;
  ledger: HoardItem[];
  /** What the lair looks like and has (chambers, entrances, defenses, how the hoard is laid out), kept short; the DM rewrites it when it changes. */
  layout?: string;
  /** True while the dragon is in its main lair (reported by the Dungeon Master as it enters and leaves). */
  atLair?: boolean;
  /** Gold the player set aside to put in the hoard the next time the dragon enters its lair (older saves; newer ones use stashCoins). */
  coinsToStash?: number;
  /** Coins of any kind the player set aside for the hoard the next time the dragon enters its lair. */
  stashCoins?: Partial<Record<CoinKind, number>>;
  /** Merchants this dragon has killed. Each one cuts the chance of a visit by a third of the original; three end visits for good. */
  merchantsKilled?: number;
  /** What the game did at the last lair change or merchant visit, told to the Dungeon Master next turn. */
  pendingHoard?: string;
  /** A line for the story, added by the game right after a lair change; the turn handler moves it into the narration. */
  hoardNarration?: string;
  /** Days lived since the last age-up: adventuring and brumating both count toward growing older. */
  brumatedDays: number;
  /** Minutes of story time not yet added up to a full day of brumatedDays. */
  ageCarryMinutes?: number;
  /** Set when the dragon's Hoard link or reach has just grown (shown once). */
  note?: string;
  /** How the dragon hatched, when the player chose Surprise me. Hidden from the player; only the DM sees it. */
  secretOrigin?: string;
}

/* ------------------------------------------------------------------ */
/* Ages                                                                */
/* ------------------------------------------------------------------ */

export interface AgeDef {
  name: string;
  size: "Small" | "Medium" | "Large" | "Huge" | "Gargantuan";
  entryLevel: number;
  /** XP cost of the first level step; each next step costs 10% more. */
  firstStep: number;
  /** Minimum hoard value (gp) and brumation days needed to become this age. */
  hoardMin: number;
  brumationDays: number;
  brumationLabel: string;
  /** Hoard Reach in miles. */
  reach: number;
  lair: string;
}

export const AGES: AgeDef[] = [
  { name: "Hatchling", size: "Small", entryLevel: 1, firstStep: 300, hoardMin: 0, brumationDays: 0, brumationLabel: "none", reach: 24, lair: "60 ft (a nest)" },
  { name: "Baby Dragon", size: "Medium", entryLevel: 3, firstStep: 1200, hoardMin: 1000, brumationDays: 30, brumationLabel: "1 month", reach: 48, lair: "120 ft" },
  { name: "Adolescent", size: "Medium", entryLevel: 6, firstStep: 2400, hoardMin: 5000, brumationDays: 365, brumationLabel: "1 year", reach: 56, lair: "300 ft" },
  { name: "Young", size: "Large", entryLevel: 9, firstStep: 5000, hoardMin: 25000, brumationDays: 5475, brumationLabel: "15 years", reach: 64, lair: "600 ft" },
  { name: "Adult", size: "Huge", entryLevel: 13, firstStep: 10000, hoardMin: 150000, brumationDays: 9125, brumationLabel: "25 years", reach: 80, lair: "half a mile" },
  { name: "Elder", size: "Huge", entryLevel: 17, firstStep: 20000, hoardMin: 750000, brumationDays: 18250, brumationLabel: "50 years", reach: 96, lair: "1 mile" },
  { name: "Ancient", size: "Gargantuan", entryLevel: 21, firstStep: 40000, hoardMin: 3000000, brumationDays: 27375, brumationLabel: "75 years", reach: 112, lair: "3 miles" },
  { name: "Legendary", size: "Gargantuan", entryLevel: 25, firstStep: 80000, hoardMin: 15000000, brumationDays: 36500, brumationLabel: "100 years", reach: 128, lair: "6 miles" },
];

/** XP cost of step n (1 = first) inside an age on the old schedule: the first step times 1.1 for every step before it, to the nearest 10. */
function oldStepCost(age: number, n: number): number {
  const first = AGES[age]?.firstStep ?? 600;
  return Math.round((first * Math.pow(1.1, n - 1)) / 10) * 10;
}

/**
 * XP cost of step n (1 = first) inside an age. Hatchlings pay 100 XP more for each step than for the one before
 * (300, 400, 500, ...); steps already earned under the old schedule (hatchLegacy) keep their old cost. Every other age is unchanged.
 */
export function stepCost(age: number, n: number, hatchLegacy?: number): number {
  if (age !== 0 || hatchLegacy === undefined) return oldStepCost(age, n);
  if (n <= hatchLegacy) return oldStepCost(age, n);
  const base = hatchLegacy >= 1 ? oldStepCost(age, hatchLegacy) : AGES[0].firstStep - 100;
  return base + 100 * (n - hatchLegacy);
}

/** How many levels above the entry level a dragon has with this much XP inside its age. */
export function levelsAbove(age: number, xpInAge: number, hatchLegacy?: number): number {
  let n = 0;
  let total = 0;
  while (n < 400) {
    const next = stepCost(age, n + 1, hatchLegacy);
    if (total + next > xpInAge) break;
    total += next;
    n++;
  }
  return n;
}

/** XP still needed for the next level inside the age, with the XP already toward it. */
export function nextStep(age: number, xpInAge: number, hatchLegacy?: number): { cost: number; have: number } {
  const n = levelsAbove(age, xpInAge, hatchLegacy);
  let total = 0;
  for (let i = 1; i <= n; i++) total += stepCost(age, i, hatchLegacy);
  return { cost: stepCost(age, n + 1, hatchLegacy), have: xpInAge - total };
}

export function dragonLevel(d: DragonState): number {
  return AGES[d.age].entryLevel + levelsAbove(d.age, d.xpInAge, d.hatchLegacy);
}

/* ------------------------------------------------------------------ */
/* Red baseline template by age (the numbers at the age's entry level) */
/* ------------------------------------------------------------------ */

const CR = [1, 4, 7, 10, 17, 21, 24, 27];
const PB = [2, 3, 3, 4, 4, 5, 5, 6];
const AC = [15, 17, 18, 19, 20, 21, 22, 23];
const HP = [38, 75, 126, 178, 256, 381, 507, 640];
const WALK = [30, 30, 40, 40, 40, 40, 40, 40];
const CLIMB = [0, 30, 40, 40, 40, 40, 40, 40];
const FLY = [0, 60, 70, 80, 80, 80, 80, 90];
const BLIND = [0, 10, 20, 30, 60, 60, 60, 120];
const DARK = [60, 60, 90, 120, 120, 120, 120, 120];
const SCORES: Record<AbilityKey, number[]> = {
  str: [15, 19, 21, 23, 27, 29, 30, 30],
  dex: [10, 10, 10, 10, 10, 10, 10, 10],
  con: [13, 17, 19, 21, 25, 27, 29, 30],
  int: [10, 12, 13, 14, 16, 17, 18, 20],
  wis: [10, 11, 11, 11, 13, 14, 15, 17],
  cha: [12, 15, 17, 19, 23, 25, 27, 29],
};
const REND: { dice: string; flat: number; extra: string }[] = [
  { dice: "1d6", flat: 2, extra: "1d4" },
  { dice: "1d10", flat: 4, extra: "1d6" },
  { dice: "2d6", flat: 5, extra: "1d6" },
  { dice: "2d6", flat: 6, extra: "1d6" },
  { dice: "1d10", flat: 8, extra: "2d4" },
  { dice: "2d6", flat: 9, extra: "2d6" },
  { dice: "2d8", flat: 10, extra: "3d6" },
  { dice: "3d8", flat: 10, extra: "4d6" },
];
const RENDS = [1, 2, 2, 3, 3, 3, 3, 4];
const BREATH_DICE_D6 = [3, 7, 12, 16, 17, 21, 26, 31];
const BREATH_LEN = [10, 15, 20, 30, 60, 75, 90, 120];
const BREATH_DC = [11, 13, 15, 17, 21, 22, 24, 26];
const LEG_RES = [0, 0, 0, 0, 3, 3, 4, 5];
const LEG_ACTIONS = [0, 0, 0, 0, 3, 3, 3, 4];
const THICK_HP = [5, 5, 5, 10, 10, 20, 40, 50];

/* ------------------------------------------------------------------ */
/* Colors                                                              */
/* ------------------------------------------------------------------ */

export interface ColorDef {
  id: DragonColor;
  name: string;
  damage: string;
  /** Extra immunity text beyond the damage type. */
  immuneExtra?: string;
  breath: string;
  shape: "cone" | "line";
  lineFactor: number;
  save: "Dexterity" | "Constitution";
  die: number;
  diceFactor: number;
  hpFactor: number;
  acTrim: number;
  dcTrim: number;
  adultCR: number;
  /** Special movement or traits from Adolescent upward. */
  special: string;
  speedExtra: Record<string, number>;
  hasClimb: boolean;
  secondBreath?: string;
  /** Template spells from Adult. */
  atWill: string[];
  daily: string[];
  blurb: string;
}

export const COLORS: Record<DragonColor, ColorDef> = {
  red: { id: "red", name: "Red", damage: "fire", breath: "Fire Breath", shape: "cone", lineFactor: 1, save: "Dexterity", die: 6, diceFactor: 1, hpFactor: 1, acTrim: 0, dcTrim: 0, adultCR: 17, special: "Climb speed", speedExtra: {}, hasClimb: true, atWill: ["Command", "Detect Magic", "Scorching Ray"], daily: ["Fireball", "Scrying"], blurb: "Proud and fierce, with a cone of fire. The strongest all-round fighter." },
  blue: { id: "blue", name: "Blue", damage: "lightning", breath: "Lightning Breath", shape: "line", lineFactor: 1.5, save: "Dexterity", die: 10, diceFactor: 1.02, hpFactor: 0.83, acTrim: 0, dcTrim: -1, adultCR: 16, special: "Burrow 30 ft", speedExtra: { burrow: 30 }, hasClimb: false, atWill: ["Detect Magic", "Invisibility", "Mage Hand", "Shatter"], daily: ["Scrying", "Sending"], blurb: "A desert schemer with a long line of lightning and the ability to burrow." },
  black: { id: "black", name: "Black", damage: "acid", breath: "Acid Breath", shape: "line", lineFactor: 1, save: "Dexterity", die: 8, diceFactor: 0.91, hpFactor: 0.76, acTrim: 0, dcTrim: -2, adultCR: 14, special: "Amphibious, swim 40 ft", speedExtra: { swim: 40 }, hasClimb: false, atWill: ["Acid Arrow", "Detect Magic", "Fear"], daily: ["Speak with Dead", "Vitriolic Sphere"], blurb: "A swamp lurker that breathes acid and swims as well as it flies." },
  green: { id: "green", name: "Green", damage: "poison", immuneExtra: "poisoned condition", breath: "Poison Breath", shape: "cone", lineFactor: 1, save: "Constitution", die: 6, diceFactor: 0.94, hpFactor: 0.81, acTrim: 0, dcTrim: -2, adultCR: 15, special: "Amphibious, swim 40 ft", speedExtra: { swim: 40 }, hasClimb: false, atWill: ["Detect Magic", "Mind Spike"], daily: ["Geas"], blurb: "A forest manipulator with a cloud of poison and a talent for lies." },
  white: { id: "white", name: "White", damage: "cold", breath: "Cold Breath", shape: "cone", lineFactor: 1, save: "Constitution", die: 8, diceFactor: 0.91, hpFactor: 0.78, acTrim: -1, dcTrim: -1, adultCR: 13, special: "Ice Walk, burrow 30 ft, swim 40 ft", speedExtra: { burrow: 30, swim: 40 }, hasClimb: false, atWill: [], daily: [], blurb: "A savage arctic hunter that moves over ice and snow as if it were open ground." },
  gold: { id: "gold", name: "Gold", damage: "fire", breath: "Fire Breath", shape: "cone", lineFactor: 1, save: "Dexterity", die: 10, diceFactor: 1.11, hpFactor: 0.95, acTrim: 0, dcTrim: 0, adultCR: 17, special: "Amphibious, swim 40 ft", speedExtra: { swim: 40 }, hasClimb: false, secondBreath: "Weakening Breath (Strength save): creatures that fail have disadvantage on Strength-based D20 Tests and deal half damage with Strength weapons until their next Long Rest.", atWill: ["Detect Magic", "Guiding Bolt", "Shapechange"], daily: ["Flame Strike", "Zone of Truth"], blurb: "A wise and noble dragon with a second breath that saps strength." },
  silver: { id: "silver", name: "Silver", damage: "cold", breath: "Cold Breath", shape: "cone", lineFactor: 1, save: "Constitution", die: 8, diceFactor: 0.91, hpFactor: 0.84, acTrim: 0, dcTrim: 0, adultCR: 16, special: "Ice Walk, climb 30 ft, swim 40 ft", speedExtra: { climb: 30, swim: 40 }, hasClimb: false, secondBreath: "Paralyzing Breath (Constitution save): creatures that fail have the Paralyzed condition until the end of their next turn.", atWill: ["Detect Magic", "Hold Monster", "Ice Knife", "Shapechange"], daily: ["Ice Storm", "Zone of Truth"], blurb: "A friendly dragon that loves company and can stop an enemy cold." },
  brass: { id: "brass", name: "Brass", damage: "fire", breath: "Fire Breath", shape: "line", lineFactor: 1, save: "Dexterity", die: 8, diceFactor: 0.76, hpFactor: 0.67, acTrim: -1, dcTrim: -2, adultCR: 13, special: "Burrow 40 ft", speedExtra: { burrow: 40 }, hasClimb: false, secondBreath: "Sleep Breath (Constitution save): creatures that fail have the Incapacitated condition until the end of their next turn, then fall Unconscious for 10 minutes if still affected.", atWill: ["Detect Magic", "Minor Illusion", "Scorching Ray", "Shapechange", "Speak with Animals"], daily: ["Detect Thoughts", "Control Weather"], blurb: "A talkative desert dragon that would rather chat than fight, but burns hot when pushed." },
  bronze: { id: "bronze", name: "Bronze", damage: "lightning", breath: "Lightning Breath", shape: "line", lineFactor: 1.5, save: "Dexterity", die: 10, diceFactor: 0.92, hpFactor: 0.83, acTrim: -1, dcTrim: -1, adultCR: 15, special: "Amphibious, swim 40 ft", speedExtra: { swim: 40 }, hasClimb: false, secondBreath: "Repulsion Breath (Strength save): creatures that fail are pushed 20 feet away and have the Prone condition.", atWill: ["Detect Magic", "Guiding Bolt", "Shapechange", "Speak with Animals", "Thaumaturgy"], daily: ["Detect Thoughts", "Water Breathing"], blurb: "A coastal guardian who loves a good fight for a just cause." },
  copper: { id: "copper", name: "Copper", damage: "acid", breath: "Acid Breath", shape: "line", lineFactor: 1, save: "Dexterity", die: 8, diceFactor: 0.91, hpFactor: 0.72, acTrim: -1, dcTrim: -2, adultCR: 14, special: "Climb speed", speedExtra: {}, hasClimb: true, secondBreath: "Slowing Breath (Constitution save): creatures that fail have their Speed halved and cannot take Reactions until the end of their next turn.", atWill: ["Detect Magic", "Mind Spike", "Minor Illusion", "Shapechange"], daily: ["Greater Restoration", "Major Image"], blurb: "A trickster of the hills that adores jokes and riddles." },
};

/** Spell levels used to cap the Draconic Spell perk (cantrips are level 0). */
export const SPELL_LEVELS: Record<string, number> = {
  Command: 1, "Detect Magic": 1, "Scorching Ray": 2, Fireball: 3, Scrying: 5, Invisibility: 2, "Mage Hand": 0, Shatter: 2, Sending: 3,
  "Acid Arrow": 2, Fear: 3, "Speak with Dead": 3, "Vitriolic Sphere": 4, "Mind Spike": 2, Geas: 5, "Guiding Bolt": 1, "Flame Strike": 5,
  "Zone of Truth": 2, Shapechange: 9, "Hold Monster": 5, "Ice Knife": 1, "Ice Storm": 4, "Minor Illusion": 0, "Speak with Animals": 1,
  "Detect Thoughts": 2, "Control Weather": 8, Thaumaturgy: 0, "Water Breathing": 3, "Greater Restoration": 5, "Major Image": 3,
};

export const ALL_COLOR_SPELLS: string[] = Array.from(
  new Set(DRAGON_COLORS.flatMap((c) => [...COLORS[c].atWill, ...COLORS[c].daily])),
).sort();

/* ------------------------------------------------------------------ */
/* Perks                                                               */
/* ------------------------------------------------------------------ */

export interface PerkDef {
  id: string;
  name: string;
  cost: number;
  max: number | null;
  text: string;
  /** Lowest age index at which it can be taken. */
  minAge?: number;
}

export const PERKS: PerkDef[] = [
  { id: "body", name: "Stronger Body", cost: 1, max: null, text: "+1 to one ability score (no cap)." },
  { id: "hide", name: "Tough Hide", cost: 1, max: 4, text: "+1 Armor Class." },
  { id: "blood", name: "Thick Blood", cost: 1, max: null, text: "More hit points: 5 (Hatchling to Adolescent), 10 (Young, Adult), 20 (Elder), 40 (Ancient), 50 (Legendary), as of the age when taken." },
  { id: "claws", name: "Honed Claws", cost: 1, max: 5, text: "+1 Rend damage." },
  { id: "bdie", name: "Fierce Breath: damage", cost: 1, max: 3, text: "+1 die of breath damage." },
  { id: "bdc", name: "Fierce Breath: DC", cost: 1, max: 3, text: "+1 breath save DC." },
  { id: "spell", name: "Draconic Spell", cost: 1, max: null, text: "Learn one dragon spell (level up to your proficiency bonus minus 1; Shapechange from Young age on)." },
  { id: "feat", name: "Draconic Feat", cost: 2, max: null, text: "Take one suitable feat (costs 2 perks)." },
  { id: "skill", name: "Keen Mind", cost: 1, max: null, text: "A new skill proficiency, or Expertise in one you have." },
  { id: "wing", name: "Wing Training", cost: 1, max: 3, minAge: 1, text: "+10 ft fly speed (adds 8 miles to your day's flight and to your Hoard Reach)." },
  { id: "reach", name: "Hoard Reach", cost: 1, max: 3, text: "Your Hoard Reach grows by half." },
  { id: "greedy", name: "Greedy Mind", cost: 2, max: 2, minAge: 4, text: "+1 attunement slot (costs 2 perks)." },
];

export const DRACONIC_FEATS = ["Alert", "Lucky", "Tough", "Skilled"];

export const SKILL_NAMES: Record<string, string> = {
  acrobatics: "Acrobatics", animalHandling: "Animal Handling", arcana: "Arcana", athletics: "Athletics", deception: "Deception",
  history: "History", insight: "Insight", intimidation: "Intimidation", investigation: "Investigation", medicine: "Medicine",
  nature: "Nature", perception: "Perception", performance: "Performance", persuasion: "Persuasion", religion: "Religion",
  sleightOfHand: "Sleight of Hand", stealth: "Stealth", survival: "Survival",
};

/** The perk id is "base" or "base:detail". */
export function perkBase(id: string): string {
  return id.split(":")[0];
}

export function perkDef(id: string): PerkDef | undefined {
  return PERKS.find((p) => p.id === perkBase(id));
}

export function perkCost(perks: string[]): number {
  return perks.reduce((sum, id) => sum + (perkDef(id)?.cost ?? 1), 0);
}

export function countPerk(perks: string[], base: string): number {
  return perks.filter((p) => perkBase(p) === base).length;
}

export function perksEarned(d: DragonState): number {
  return d.banked + levelsAbove(d.age, d.xpInAge, d.hatchLegacy);
}

export function perkPointsLeft(d: DragonState): number {
  return perksEarned(d) - perkCost(d.perks);
}

export function perkLabel(id: string): string {
  const def = perkDef(id);
  const detail = id.includes(":") ? id.slice(id.indexOf(":") + 1) : "";
  if (!def) return id;
  const base = perkBase(id);
  if (base === "body") return `Stronger Body (${detail.toUpperCase()})`;
  if (base === "blood") return `Thick Blood (+${THICK_HP[Number(detail)] ?? 5} HP)`;
  if (base === "spell") return `Draconic Spell: ${detail}`;
  if (base === "feat") return `Draconic Feat: ${detail}`;
  if (base === "skill") return detail.startsWith("expert-") ? `Keen Mind: Expertise in ${SKILL_NAMES[detail.slice(7)] ?? detail}` : `Keen Mind: ${SKILL_NAMES[detail] ?? detail}`;
  return def.name;
}

/** Why a perk cannot be added right now (or null if it can). */
export function perkBlocked(d: DragonState, base: string, detail = ""): string | null {
  const def = PERKS.find((p) => p.id === base);
  if (!def) return "Unknown perk.";
  if (def.minAge !== undefined && d.age < def.minAge) return `Needs ${AGES[def.minAge].name} age or older.`;
  if (def.max !== null && countPerk(d.perks, base) >= def.max) return `You already have the most (${def.max}).`;
  if (perkPointsLeft(d) < def.cost) return def.cost > 1 ? `Costs ${def.cost} perks.` : "No perk to spend.";
  if (base === "body" && !ABILITY_KEYS.includes(detail as AbilityKey)) return "Pick an ability.";
  if (base === "spell") {
    if (!detail || !(detail in SPELL_LEVELS)) return "Pick a spell.";
    if (d.perks.includes(`spell:${detail}`)) return "You already know it.";
    const lvl = SPELL_LEVELS[detail];
    const cap = PB[d.age] - 1;
    const shape = detail === "Shapechange" && d.age >= 3;
    if (lvl > 0 && lvl > cap && !shape) return `Too high a level for now (level ${lvl}, your cap is ${cap}).`;
  }
  if (base === "feat") {
    if (!DRACONIC_FEATS.includes(detail)) return "Pick a feat.";
    if (d.perks.includes(`feat:${detail}`) && detail !== "Skilled") return "You already have it.";
  }
  if (base === "skill") {
    if (!detail) return "Pick a skill.";
    if (d.perks.includes(`skill:${detail}`)) return "You already have that proficiency.";
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Hoard                                                               */
/* ------------------------------------------------------------------ */

const COUNTS: HoardStatus[] = ["in hoard", "attuned", "recovered"];

/** Items that count toward the value of the hoard: in the lair or a cache, not stolen, not carried. */
export function hoardValue(d: DragonState): number {
  return d.ledger.filter((i) => COUNTS.includes(i.status) && i.where.toLowerCase() !== "carried").reduce((s, i) => s + i.value, 0);
}

export function stolenValue(d: DragonState): number {
  return d.ledger.filter((i) => i.status === "stolen").reduce((s, i) => s + i.value, 0);
}

export function bonusForValue(v: number): number {
  return v >= 500000 ? 3 : v >= 50000 ? 2 : v >= 5000 ? 1 : 0;
}

export function hoardBonus(d: DragonState): number {
  return bonusForValue(hoardValue(d));
}

/** Hoard Reach in miles: the age's base, grown by half for each Hoard Reach perk, plus 8 miles for each Wing Training. */
export function hoardReach(d: DragonState): number {
  const base = AGES[d.age].reach * (1 + 0.5 * countPerk(d.perks, "reach"));
  return Math.round(base + 8 * countPerk(d.perks, "wing"));
}

export function attunementSlots(d: DragonState): number {
  return 3 + countPerk(d.perks, "greedy");
}

export function attunedCount(d: DragonState): number {
  return d.ledger.filter((i) => i.status === "attuned" && i.magic).length;
}

/** Robbed: a quarter or more of the hoard's value is stolen. */
export function isRobbed(d: DragonState): boolean {
  const gone = stolenValue(d);
  const total = hoardValue(d) + gone;
  return total > 0 && gone / total >= 0.25;
}

/* ------------------------------------------------------------------ */
/* Entering and leaving the lair, and merchants                        */
/* ------------------------------------------------------------------ */

const gpText = (n: number) => `${Math.round(n).toLocaleString("en-US")} gp`;
const baseName = (n: string) => n.replace(/\s+x\d+$/i, "").trim();

/** Everything set aside for the hoard, by coin kind (older saves held gold only). */
export function stashOf(d: DragonState): Record<CoinKind, number> {
  const out: Record<CoinKind, number> = { cp: 0, sp: 0, ep: 0, gp: Math.max(0, Math.trunc(d.coinsToStash ?? 0)), pp: 0 };
  for (const k of COIN_KINDS) out[k] += Math.max(0, Math.trunc(d.stashCoins?.[k] ?? 0));
  return out;
}

/** Plain words for some coins, such as "12 gp, 40 sp". */
export function coinText(mix: Partial<Record<CoinKind, number>>): string {
  return COIN_KINDS.filter((k) => (mix[k] ?? 0) > 0).map((k) => `${(mix[k] ?? 0).toLocaleString("en-US")} ${k}`).join(", ");
}

const coinWorth = (mix: Partial<Record<CoinKind, number>>): number => Math.round(COIN_KINDS.reduce((s, k) => s + (mix[k] ?? 0) * COIN_GP[k], 0) * 100) / 100;

/** The dragon walks into its lair: everything marked for the hoard moves into it, and the coins set aside go in. */
export function enterLair(sheet: PlaySheet): { sheet: PlaySheet; line: string } {
  const d = sheet.dragon;
  if (!d) return { sheet, line: "" };
  const ledger = d.ledger.map((i) => ({ ...i }));
  const placed: string[] = [];
  let value = 0;
  const keep: EquipmentItem[] = [];
  for (const e of sheet.equipment) {
    if (!e.forHoard && !e.forStore) {
      keep.push(e);
      continue;
    }
    const whole = Math.max(1, e.quantity);
    const q = e.markQty && e.markQty > 0 ? Math.min(whole, Math.trunc(e.markQty)) : whole;
    if (q < whole) keep.push({ ...e, quantity: whole - q, forHoard: false, forStore: false, markQty: undefined });
    const v = q < whole ? stackValueGp({ ...e, quantity: q }) : stackValueGp(e);
    const name = baseName(e.name);
    const at = ledger.findIndex((i) => !i.coins && i.name.toLowerCase() === name.toLowerCase());
    if (at >= 0) {
      const cur = ledger[at];
      ledger[at] = { ...cur, quantity: (cur.quantity ?? 1) + q, value: cur.value + v, item: cur.item ? { ...cur.item, quantity: (cur.item.quantity ?? 1) + q } : undefined };
    } else {
      ledger.push({
        id: Math.random().toString(36).slice(2, 10),
        name,
        value: v,
        where: "main",
        status: "in hoard",
        ...(e.rarity ? { magic: true } : {}),
        added: "placed in the lair",
        quantity: q,
        item: { ...e, forHoard: false, forStore: false, forSale: false, markQty: undefined, equipped: false, quantity: q },
      });
    }
    placed.push(q > 1 ? `${name} x${q}` : name);
    value += v;
  }
  let coins = sheet.coins;
  const want = stashOf(d);
  const put: Partial<Record<CoinKind, number>> = {};
  for (const k of COIN_KINDS) {
    const n = Math.max(0, Math.min(want[k], coins[k]));
    if (n > 0) {
      put[k] = n;
      coins = { ...coins, [k]: coins[k] - n };
    }
  }
  const coinValue = coinWorth(put);
  if (coinValue > 0) {
    const at = ledger.findIndex((i) => i.coins);
    if (at >= 0) {
      const cur = ledger[at];
      const mix: Partial<Record<CoinKind, number>> = { ...(cur.coinMix ?? { gp: cur.value }) };
      for (const k of COIN_KINDS) if (put[k]) mix[k] = (mix[k] ?? 0) + (put[k] ?? 0);
      ledger[at] = { ...cur, name: Object.keys(mix).some((k) => k !== "gp" && (mix[k as CoinKind] ?? 0) > 0) ? "Coins" : cur.name, coinMix: mix, value: coinWorth(mix) };
    } else {
      ledger.push({ id: Math.random().toString(36).slice(2, 10), name: Object.keys(put).every((k) => k === "gp") ? "Gold coins" : "Coins", value: coinValue, where: "main", status: "in hoard", added: "placed in the lair", coins: true, coinMix: put });
    }
    placed.push(coinText(put) + " in coins");
    value += coinValue;
  }
  const line = placed.length > 0 ? `You settle ${placed.join(", ")} into your hoard (worth ${gpText(value)}).` : "";
  const note = placed.length > 0 ? `HOARD (done by the game): on entering the lair, ${placed.join(", ")} went into the hoard, worth ${gpText(value)}. Do not report these items yourself.` : "";
  const next: DragonState = { ...d, ledger, atLair: true, coinsToStash: undefined, stashCoins: undefined, ...(note ? { pendingHoard: note } : {}) };
  return { sheet: { ...sheet, equipment: keep, coins, dragon: next }, line };
}

/**
 * While the dragon is in its lair, anything marked for the hoard (by a tick in the inventory or by the player telling
 * the Dungeon Master to put it there) goes in right away. Names the DM lists in dragon_changes.deposit are marked first.
 */
export function depositAtLair(sheet: PlaySheet, changes: unknown): PlaySheet {
  const d = sheet.dragon;
  if (!d || !d.atLair) return sheet;
  const rec = isRec(changes) ? changes : {};
  const names = Array.isArray(rec.deposit) ? rec.deposit.filter((n): n is string => typeof n === "string").map((n) => n.trim().toLowerCase()).filter(Boolean).slice(0, 30) : [];
  const gold = typeof rec.deposit_gold === "number" && Number.isFinite(rec.deposit_gold) ? Math.max(0, Math.min(1_000_000, Math.trunc(rec.deposit_gold))) : 0;
  let equipment = sheet.equipment;
  if (names.length > 0) {
    equipment = equipment.map((e) => {
      const en = baseName(e.name).toLowerCase();
      return names.some((n) => en === n || en.includes(n) || n.includes(en)) ? { ...e, forHoard: true, markQty: undefined, equipped: false } : e;
    });
  }
  const stash = stashOf(d);
  stash.gp += gold;
  const mixIn: Record<string, unknown> = isRec(rec.deposit_coins) ? rec.deposit_coins : {};
  for (const k of COIN_KINDS) {
    const v = mixIn[k];
    if (typeof v === "number" && Number.isFinite(v)) stash[k] += Math.max(0, Math.min(1_000_000, Math.trunc(v)));
  }
  const anyCoins = COIN_KINDS.some((k) => stash[k] > 0);
  const marked = equipment.some((e) => e.forHoard || e.forStore);
  if (!marked && !anyCoins) return sheet;
  return enterLair({ ...sheet, equipment, dragon: { ...d, coinsToStash: undefined, stashCoins: anyCoins ? stash : undefined } }).sheet;
}

/** The dragon leaves its lair: everything marked Take comes out of the hoard into its pack. */
export function leaveLair(sheet: PlaySheet): { sheet: PlaySheet; line: string } {
  const d = sheet.dragon;
  if (!d) return { sheet, line: "" };
  const equipment = [...sheet.equipment];
  let coins = sheet.coins;
  const taken: string[] = [];
  const ledger: HoardItem[] = [];
  for (const i of d.ledger) {
    if (!i.take) {
      ledger.push(i);
      continue;
    }
    if (i.coins) {
      const mix = i.coinMix ?? { gp: i.value };
      for (const k of COIN_KINDS) if (mix[k]) coins = { ...coins, [k]: coins[k] + (mix[k] ?? 0) };
      taken.push(coinText(mix) + " in coins");
    } else {
      const total = Math.max(1, i.quantity ?? 1);
      const q = Math.min(total, Math.max(1, i.takeQty ?? total));
      if (q < total) {
        // Only part of the stack comes out; the rest stays in the hoard.
        const left = total - q;
        ledger.push({ ...i, take: false, takeQty: undefined, quantity: left, value: Math.round((i.value * left) / total), item: i.item ? { ...i.item, quantity: left } : undefined });
      }
      const back: EquipmentItem = i.item ? { ...i.item, quantity: q } : { name: i.name, quantity: q };
      const at = equipment.findIndex((e) => e.name.toLowerCase() === back.name.toLowerCase() && !e.equipped);
      if (at >= 0) equipment[at] = { ...equipment[at], quantity: equipment[at].quantity + q };
      else equipment.push(back);
      taken.push(q > 1 ? `${baseName(i.name)} x${q}` : i.name);
    }
  }
  const line = taken.length > 0 ? `You take ${taken.join(", ")} out of your hoard.` : "";
  const note = taken.length > 0 ? `HOARD (done by the game): on leaving the lair, ${taken.join(", ")} came out of the hoard and are now carried. Do not report these items yourself.` : "";
  return { sheet: { ...sheet, equipment, coins, dragon: { ...d, ledger, atLair: false, ...(note ? { pendingHoard: note } : {}) } }, line };
}

/**
 * Chance in percent, per day spent in the lair, that a merchant dares to come. Good dragons are visited rarely (2%),
 * neutral ones a little less (1.5%), evil ones very rarely (0.25%). Each merchant the dragon kills takes away a third
 * of that original chance, so after three kills no merchant ever comes.
 */
export function merchantChancePct(sheet: PlaySheet): number {
  const a = (sheet.alignment ?? "").toLowerCase();
  const base = a.includes("evil") ? 0.25 : a.includes("good") ? 2 : 1.5;
  const kills = Math.max(0, sheet.dragon?.merchantsKilled ?? 0);
  return Math.max(0, base * (1 - kills / 3));
}

/**
 * Rolls once for every day spent in the lair (up to 30) for a merchant willing to climb to a dragon's door, and
 * if one comes, sells everything the player marked Sell that the merchant can afford. Sets the narration line.
 */
export function merchantVisit(sheet: PlaySheet, days: number, roll: (max: number) => number): { sheet: PlaySheet; line: string } {
  const d = sheet.dragon;
  const chance = merchantChancePct(sheet);
  if (!d || !d.atLair || days <= 0 || chance <= 0 || !d.ledger.some((i) => i.forSale)) return { sheet, line: "" };
  let hit = 0;
  for (let k = 0; k < Math.min(30, days); k++) {
    const r = roll(10000);
    if (r <= Math.round(chance * 100)) {
      hit = r;
      break;
    }
  }
  if (!hit) return { sheet, line: "" };
  let purse = (roll(6) + roll(6)) * 50;
  const sold: string[] = [];
  let total = 0;
  const ledger: HoardItem[] = [];
  for (const i of d.ledger) {
    if (!i.forSale || i.coins) {
      ledger.push(i);
      continue;
    }
    const price = sellsAtFull(i.name) ? i.value : Math.max(1, Math.floor(i.value / 2));
    if (price > purse) {
      ledger.push(i);
      continue;
    }
    purse -= price;
    total += price;
    sold.push((i.quantity ?? 1) > 1 ? `${baseName(i.name)} x${i.quantity}` : i.name);
  }
  const mood = (sheet.alignment ?? "").toLowerCase().includes("good") ? "a brave" : "a very nervous";
  if (sold.length === 0) {
    return {
      sheet: { ...sheet, dragon: { ...d, pendingHoard: "A merchant came to the lair but could not afford anything marked for sale." } },
      line: `A traveling merchant finds the courage to climb to your lair, but cannot afford anything you have marked for sale, and leaves.`,
    };
  }
  const line = `${mood[0].toUpperCase() + mood.slice(1)} merchant finds the courage to climb to your lair and buys ${sold.join(", ")} for ${gpText(total)}.`;
  return {
    sheet: {
      ...sheet,
      coins: { ...sheet.coins, gp: sheet.coins.gp + total },
      dragon: { ...d, ledger, pendingHoard: `A merchant visited the lair and bought ${sold.join(", ")} for ${gpText(total)} (the game already moved the gold). Do not repeat or change it.` },
    },
    line,
  };
}

/* ------------------------------------------------------------------ */
/* Difficulty                                                          */
/* ------------------------------------------------------------------ */

/** The dragon's difficulty rating (like a challenge rating): the red value for its age, trimmed for its color, plus 1 for every 4 perks. */
export function difficultyRating(d: DragonState): number {
  const c = COLORS[d.color];
  const gap = d.age >= 2 ? 17 - c.adultCR : 0;
  return Math.max(1, CR[d.age] - gap + Math.floor(perkCost(d.perks) / 4));
}

/* ------------------------------------------------------------------ */
/* Age-up                                                              */
/* ------------------------------------------------------------------ */

export interface AgeUpCheck {
  ok: boolean;
  next: string | null;
  needs: string[];
}

export function ageUpCheck(d: DragonState): AgeUpCheck {
  const next = AGES[d.age + 1];
  if (!next) return { ok: false, next: null, needs: [] };
  const needs: string[] = [];
  const needLevel = next.entryLevel;
  if (dragonLevel(d) < needLevel) needs.push(`Reach level ${needLevel} (you are level ${dragonLevel(d)}).`);
  const hv = hoardValue(d);
  if (hv < next.hoardMin) needs.push(`A hoard worth at least ${next.hoardMin.toLocaleString("en-US")} gp (yours is ${hv.toLocaleString("en-US")} gp).`);
  if (d.brumatedDays < next.brumationDays)
    needs.push(`Live ${next.brumationLabel} in total since your last age-up, whether adventuring or brumating (so far ${formatDays(d.brumatedDays)}).`);
  return { ok: needs.length === 0, next: next.name, needs };
}

export function formatDays(days: number): string {
  if (days >= 365) {
    const y = Math.floor(days / 365);
    return `${y} year${y === 1 ? "" : "s"}`;
  }
  if (days >= 30) {
    const m = Math.floor(days / 30);
    return `${m} month${m === 1 ? "" : "s"}`;
  }
  return `${days} day${days === 1 ? "" : "s"}`;
}

/** Ages the dragon up: level back to the new entry level, XP counter reset, perks kept, one free perk and two swaps. */
export function ageUp(sheet: PlaySheet): PlaySheet | null {
  const d = sheet.dragon;
  if (!d || !ageUpCheck(d).ok) return null;
  const banked = d.banked + levelsAbove(d.age, d.xpInAge, d.hatchLegacy) + 1;
  const dragon: DragonState = { ...d, age: d.age + 1, xpInAge: 0, banked, swapsLeft: 2, brumatedDays: 0 };
  const grown = applyDragon({ ...sheet, dragon });
  // The sheet's look follows the new body: older "Dragon form:" lines are replaced by one for the new age.
  const kept = (grown.appearanceNotes ?? []).filter((n) => !n.startsWith("Dragon form:"));
  return { ...grown, appearanceNotes: [...kept, ageUpLook(grown)].slice(-40) };
}

const CLAW_LOOK = [
  "small hooked claws and needle teeth",
  "sharper, longer claws and a longer snout",
  "thick curved claws, heavy limbs and growing horns",
  "long razor claws, a powerful neck and swept-back horns",
  "great curved talons, thick plated scales and broad wings",
  "massive talons, a heavy ridged skull and vast wings",
  "enormous talons, scales like overlapping shields and a crown of horns",
  "colossal talons, a mountainous frame and wings that darken the ground",
];

/** One sentence for the character's look after an age-up: new size, claws, build and breath. Written by the game. */
export function ageUpLook(sheet: PlaySheet): string {
  const d = sheet.dragon;
  if (!d) return "";
  const c = COLORS[d.color];
  const age = AGES[d.age].name.toLowerCase();
  return `Dragon form: a ${age} ${c.name.toLowerCase()} dragon, ${sheet.size.toLowerCase()} in size and about ${BODY_LENGTH_FT[d.age]} feet long, with ${CLAW_LOOK[d.age] ?? CLAW_LOOK[CLAW_LOOK.length - 1]}, and a ${c.breath.toLowerCase()} building in the chest.`;
}

/* ------------------------------------------------------------------ */
/* Sheet                                                               */
/* ------------------------------------------------------------------ */

const sign = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

export function breathDice(d: DragonState): number {
  const c = COLORS[d.color];
  const red = BREATH_DICE_D6[d.age];
  const base = Math.max(1, Math.round((red * 3.5 * c.diceFactor) / ((c.die + 1) / 2)));
  return base + countPerk(d.perks, "bdie");
}

export function breathDc(d: DragonState): number {
  return BREATH_DC[d.age] + COLORS[d.color].dcTrim + countPerk(d.perks, "bdc") + hoardBonus(d);
}

function ability(d: DragonState, k: AbilityKey): number {
  return SCORES[k][d.age] + d.perks.filter((p) => p === `body:${k}`).length;
}

function speedList(d: DragonState): { walk: number; other: Record<string, number> } {
  const c = COLORS[d.color];
  const other: Record<string, number> = {};
  if (d.age === 0) other.glide = 30;
  const fly = FLY[d.age] + 10 * countPerk(d.perks, "wing");
  if (d.age >= 1) other.fly = fly;
  if (c.hasClimb && CLIMB[d.age] > 0) other.climb = CLIMB[d.age];
  if (d.age >= 2) for (const [k, v] of Object.entries(c.speedExtra)) other[k] = v;
  return { walk: WALK[d.age], other };
}

const SKILL_KEYS_ALL = Object.keys(SKILL_NAMES) as SkillKey[];
const SKILL_ABILITY: Record<string, AbilityKey> = {
  acrobatics: "dex", animalHandling: "wis", arcana: "int", athletics: "str", deception: "cha", history: "int", insight: "wis",
  intimidation: "cha", investigation: "int", medicine: "wis", nature: "int", perception: "wis", performance: "cha",
  persuasion: "cha", religion: "int", sleightOfHand: "dex", stealth: "dex", survival: "wis",
};

/** Rebuilds every number that comes from the dragon's age, perks and hoard, and keeps everything else on the sheet. */
export function applyDragon(sheet: PlaySheet): PlaySheet {
  const d = sheet.dragon;
  if (!d) return sheet;
  const age = AGES[d.age];
  const c = COLORS[d.color];
  const level = dragonLevel(d);
  const pb = PB[d.age];
  const hb = hoardBonus(d);

  const abilities = {} as PlaySheet["abilities"];
  const saves: AbilityKey[] = d.age >= 1 ? ["dex", "con", "wis", "cha"] : ["con", "cha"];
  for (const k of ABILITY_KEYS) {
    const score = ability(d, k);
    const mod = abilityModifier(score);
    const prof = saves.includes(k);
    abilities[k] = { score, modifier: mod, saveProficient: prof, saveBonus: mod + (prof ? pb : 0) + hb };
  }
  const strMod = abilities.str.modifier;
  const dexMod = abilities.dex.modifier;
  const chaMod = abilities.cha.modifier;

  const proficient = new Set<string>(["perception", "stealth"]);
  const expert = new Set<string>();
  for (const p of d.perks) {
    if (perkBase(p) !== "skill") continue;
    const detail = p.slice(6);
    if (detail.startsWith("expert-")) expert.add(detail.slice(7));
    else proficient.add(detail);
  }
  const skills = {} as PlaySheet["skills"];
  for (const k of SKILL_KEYS_ALL) {
    const isProf = proficient.has(k) || expert.has(k);
    const isExpert = expert.has(k);
    skills[k] = {
      proficient: isProf,
      expertise: isExpert,
      bonus: abilities[SKILL_ABILITY[k]].modifier + (isProf ? pb : 0) + (isExpert ? pb : 0),
    };
  }

  const baseAc = AC[d.age] + c.acTrim + countPerk(d.perks, "hide");
  const hpBase = Math.round(HP[d.age] * c.hpFactor);
  const thick = d.perks.filter((p) => perkBase(p) === "blood").reduce((s, p) => s + (THICK_HP[Number(p.split(":")[1])] ?? 5), 0);
  const hpMax = hpBase + thick;
  const wasMax = sheet.hitPoints?.max ?? hpMax;
  const current = Math.min(hpMax, Math.max(0, (sheet.hitPoints?.current ?? hpMax) + Math.max(0, hpMax - wasMax)));

  const { walk, other } = speedList(d);
  const senses: string[] = [];
  if (BLIND[d.age] > 0) senses.push(`Blindsight ${BLIND[d.age]} ft`);
  senses.push(`Darkvision ${DARK[d.age]} ft`);

  const rend = REND[d.age];
  const rendFlat = rend.flat + countPerk(d.perks, "claws") + hb;
  const rendAtk = strMod + pb;
  const attacks: AttackEntry[] = [
    {
      name: `Rend (${RENDS[d.age]} per Attack action)`,
      attackBonusOrSaveDC: sign(rendAtk),
      damage: `${rend.dice}${rendFlat === 0 ? "" : sign(rendFlat)}`,
      damageType: "slashing",
      notes: `Plus ${rend.extra} ${c.damage} damage. Reach 5 ft${age.size === "Medium" || age.size === "Small" ? "" : " (10 ft)"}. Hoard Bonus ${sign(hb)} is included.`,
    },
    {
      name: `${c.breath} (${c.shape === "line" ? "line" : "cone"}, Recharge 5-6)`,
      attackBonusOrSaveDC: `DC ${breathDc(d)} ${c.save}`,
      damage: `${breathDice(d)}d${c.die}`,
      damageType: c.damage,
      notes: `${Math.round(BREATH_LEN[d.age] * (c.shape === "line" ? c.lineFactor : 1))}-foot ${c.shape}. Half damage on a success. Uses your Action, so you cannot also Rend that turn. Hoard Bonus ${sign(hb)} is included in the DC.`,
    },
  ];

  const spellDc = 8 + pb + chaMod;
  const traits: FeatureEntry[] = [];
  traits.push({
    name: `${age.name} ${c.name} Dragon`,
    description: `Size ${age.size}. Creature type Dragon. You have no class. Your difficulty rating is ${difficultyRating(d)}. You cannot wear armor or wield weapons in dragon form, and you wear no clothes (your gear is carried in your backpack); your natural Armor Class replaces armor and does not stack with it. Languages: ${d.age >= 2 ? "Common and Draconic" : "Draconic"}.`,
    source: "Dragon",
  });
  traits.push({
    name: "Immunities",
    description: `Immune to ${c.damage} damage${c.immuneExtra ? ` and the ${c.immuneExtra}` : ""}.`,
    source: "Dragon",
  });
  if (c.special) traits.push({ name: c.special, description: `${c.name} dragon trait.`, source: "Dragon" });
  if (c.secondBreath) traits.push({ name: "Second breath", description: `${c.secondBreath} It is an extra Action option that shares your breath recharge.`, source: "Dragon" });
  if (LEG_RES[d.age] > 0)
    traits.push({
      name: "Legendary Resistance",
      description: `${LEG_RES[d.age]} per day (${LEG_RES[d.age] + (d.age >= 4 ? 1 : 0)} in your lair). If you fail a saving throw, you can choose to succeed instead.`,
      source: "Dragon",
      uses: { max: LEG_RES[d.age], current: LEG_RES[d.age], recharge: "Other" },
    });
  if (LEG_ACTIONS[d.age] > 0)
    traits.push({
      name: "Legendary Actions",
      description: `${LEG_ACTIONS[d.age]} uses (${LEG_ACTIONS[d.age] + 1} in your lair), all regained at the start of your turn. Right after another creature's turn you can spend one use: Pounce (move up to half your Speed and make one Rend attack), or Cast (cast one of your at-will template spells).`,
      source: "Dragon",
    });
  if (d.age >= 4 && (c.atWill.length > 0 || c.daily.length > 0))
    traits.push({
      name: "Dragon spells",
      description: `Charisma spellcasting, spell save DC ${spellDc}, spell attack ${sign(pb + chaMod)}. At will: ${c.atWill.join(", ") || "none"}. 1 per day each: ${c.daily.join(", ") || "none"}.`,
      source: "Dragon",
    });
  const learned = d.perks.filter((p) => perkBase(p) === "spell").map((p) => p.slice(6));
  if (learned.length > 0)
    traits.push({
      name: "Draconic Spells (perks)",
      description: `Charisma spellcasting, spell save DC ${spellDc}, spell attack ${sign(pb + chaMod)}. Cantrips are at will; other spells 1 per day each: ${learned.join(", ")}.`,
      source: "Dragon",
    });
  traits.push({
    name: "Hoard Bonus",
    description: `Your hoard is worth ${hoardValue(d).toLocaleString("en-US")} gp, so your Hoard Bonus is ${sign(hb)} (adds to breath save DC, Rend damage, all your saving throws and your Perception checks to notice theft; never to attack rolls). Hoard Reach ${hoardReach(d)} miles. Beyond your Hoard Reach the bonus drops by 1.`,
    source: "Dragon",
  });
  traits.push({
    name: "Lair",
    description: `Lair radius ${age.lair}. Home Sense: you feel creatures larger than Tiny crossing the lair's edge. Hoard Rest: a long rest on the hoard gives temporary hit points equal to 5 times your proficiency bonus.${d.age >= 3 ? " Home Ground (once per long rest, bonus action): turn the ground into difficult terrain for creatures you choose, for 1 minute." : ""}${d.age >= 4 ? " Lair Resistance: one extra Legendary Resistance use in your lair." : ""}`,
    source: "Dragon",
  });
  traits.push({
    name: "Attunement slots",
    description: `${attunedCount(d)} of ${attunementSlots(d)} used. Every permanent magic item in the hoard uses a slot, whether or not the SRD says it needs attunement.`,
    source: "Dragon",
  });

  const feats: FeatureEntry[] = d.perks
    .filter((p) => perkBase(p) === "feat")
    .map((p) => ({ name: p.slice(5), description: "Taken with the Draconic Feat perk.", source: "Dragon" }));
  const perkLines: FeatureEntry[] = d.perks.length
    ? [{ name: "Growth perks", description: d.perks.map(perkLabel).join("; "), source: "Dragon" }]
    : [];

  const resist: string[] = [`Immune: ${c.damage}`];
  if (c.immuneExtra) resist.push(`Immune: ${c.immuneExtra}`);

  return {
    ...sheet,
    classId: sheet.classId,
    level,
    proficiencyBonus: pb,
    abilities,
    skills,
    passivePerception: 10 + skills.perception.bonus,
    passiveInsight: 10 + skills.insight.bonus,
    passiveInvestigation: 10 + skills.investigation.bonus,
    size: age.size as unknown as PlaySheet["size"],
    armorClass: baseAc,
    shieldEquipped: false,
    initiative: dexMod,
    speed: walk,
    otherSpeeds: other,
    senses,
    resistances: resist,
    hitPoints: { max: hpMax, current, temporary: sheet.hitPoints?.temporary ?? 0 },
    hitDice: [{ die: 12, total: Math.max(1, level), spent: Math.min(sheet.hitDice?.[0]?.spent ?? 0, Math.max(1, level)) }],
    attacks,
    weaponMasteries: [],
    classFeatures: [...perkLines],
    speciesTraits: traits,
    feats,
    armorTraining: { light: false, medium: false, heavy: false, shields: false },
    weaponProficiencies: [],
    toolProficiencies: [],
    languages: d.age >= 2 ? ["Common", "Draconic"] : ["Draconic"],
    attunedItems: d.ledger.filter((i) => i.status === "attuned" && i.magic).map((i) => i.name),
    xp: Math.max(sheet.xp ?? 0, 0),
  };
}

const BODY_LENGTH_FT = [3, 8, 15, 25, 40, 55, 80, 110];

/** A short story passage for the moment a dragon ages up: body, claws, muscle, breath. Written by the game, no AI cost. */
export function ageUpNarration(before: PlaySheet, after: PlaySheet): string {
  const b = before.dragon;
  const d = after.dragon;
  if (!b || !d) return "";
  const c = COLORS[d.color];
  const age = AGES[d.age].name;
  const len = BODY_LENGTH_FT[d.age];
  const oldLen = BODY_LENGTH_FT[b.age];
  const dice = breathDice(d);
  const oldDice = breathDice(b);
  const parts = [
    `Your bones ache, then stretch. Your scales split and re-form, harder and brighter than before, as your whole body grows and lengthens. You are a ${age} ${c.name} Dragon now, about ${len} feet from snout to tail tip, up from roughly ${oldLen}.`,
    `Your claws lengthen and sharpen into curved hooks, and your fangs slide longer in your jaws. Thick new muscle ripples across your shoulders, haunches and wings, and your tail swings with real weight behind it.`,
  ];
  if (before.size !== after.size) parts.push(`You are ${after.size} now, and the world looks smaller than it did.`);
  parts.push(
    dice > oldDice
      ? `Deep in your chest, your ${c.breath.toLowerCase()} stirs, heavier and hotter than before. You feel it ready to roar out with ${dice}d${c.die} of ${c.damage} behind it.`
      : `Deep in your chest, your ${c.breath.toLowerCase()} stirs, stronger and steadier than before.`,
  );
  parts.push(`You have earned this growth.`);
  return parts.join(" ");
}

/** What changed when a dragon aged up, in plain lines for the age-up pop-up. */
export function describeAgeUp(before: PlaySheet, after: PlaySheet): string[] {
  const out: string[] = [];
  const b = before.dragon;
  const d = after.dragon;
  if (!b || !d) return out;
  out.push(`You are now ${/^[aeiou]/i.test(AGES[d.age].name) ? "an" : "a"} ${AGES[d.age].name} ${COLORS[d.color].name} Dragon, level ${after.level}.`);
  if (before.size !== after.size) out.push(`Size: ${before.size} to ${after.size}.`);
  out.push(`Free perk earned. You have ${perkPointsLeft(d)} perk${perkPointsLeft(d) === 1 ? "" : "s"} to spend and ${d.swapsLeft} swaps.`);
  if (before.proficiencyBonus !== after.proficiencyBonus) out.push(`Proficiency Bonus: +${before.proficiencyBonus} to +${after.proficiencyBonus}.`);
  if (before.armorClass !== after.armorClass) out.push(`Armor Class: ${before.armorClass} to ${after.armorClass}.`);
  if (before.hitPoints.max !== after.hitPoints.max) out.push(`Hit Points: ${before.hitPoints.max} to ${after.hitPoints.max}.`);
  if (before.speed !== after.speed) out.push(`Walking speed: ${before.speed} ft to ${after.speed} ft.`);
  const bs = before.otherSpeeds ?? {};
  const as = after.otherSpeeds ?? {};
  for (const k of Object.keys(as)) {
    if (bs[k] === undefined) out.push(`New speed: ${k} ${as[k]} ft.`);
    else if (bs[k] !== as[k]) out.push(`${k.charAt(0).toUpperCase()}${k.slice(1)} speed: ${bs[k]} ft to ${as[k]} ft.`);
  }
  for (const s of after.senses) if (!before.senses.includes(s)) out.push(`Sense: ${s}.`);
  for (const k of ABILITY_KEYS) {
    const x = before.abilities[k].score;
    const y = after.abilities[k].score;
    if (x !== y) out.push(`${k.toUpperCase()}: ${x} to ${y}.`);
  }
  for (const k of ABILITY_KEYS) {
    if (!before.abilities[k].saveProficient && after.abilities[k].saveProficient) out.push(`New saving throw proficiency: ${k.toUpperCase()}.`);
  }
  for (const a of after.attacks) {
    const old = before.attacks.find((x) => x.name.split(" (")[0] === a.name.split(" (")[0]);
    if (!old) out.push(`New attack: ${a.name}, ${a.damage} ${a.damageType}.`);
    else if (old.damage !== a.damage || old.attackBonusOrSaveDC !== a.attackBonusOrSaveDC || old.name !== a.name) {
      out.push(`${a.name.split(" (")[0]}: ${old.damage} to ${a.damage}${old.name !== a.name ? ` (${a.name})` : ""}, ${a.attackBonusOrSaveDC}.`);
    }
  }
  for (const t of after.speciesTraits) {
    const old = before.speciesTraits.find((x) => x.name === t.name);
    if (!old) out.push(`New ability: ${t.name}. ${t.description}`);
    else if (old.description !== t.description && !["Hoard Bonus", "Attunement slots", "Lair"].includes(t.name)) {
      out.push(`Improved: ${t.name}. ${t.description}`);
    }
  }
  const lairBefore = before.speciesTraits.find((x) => x.name === "Lair");
  const lairAfter = after.speciesTraits.find((x) => x.name === "Lair");
  if (lairBefore && lairAfter && lairBefore.description !== lairAfter.description) out.push(`Lair: ${AGES[d.age].lair} radius, with new lair powers if any.`);
  out.push(`Hoard Reach: ${hoardReach(b)} to ${hoardReach(d)} miles. Difficulty rating: ${difficultyRating(b)} to ${difficultyRating(d)}.`);
  return out;
}

/* ------------------------------------------------------------------ */
/* Building a new dragon                                               */
/* ------------------------------------------------------------------ */

export interface DragonOptions {
  name: string;
  color: DragonColor;
  gender: "Male" | "Female";
  appearance: string;
  backstory: string;
  alignment: string;
  /** The hatching story the player does not get to see (Surprise me). */
  secretOrigin?: string;
}

export function buildDragonSheet(o: DragonOptions): PlaySheet {
  const dragon: DragonState = {
    color: o.color,
    age: 0,
    xpInAge: 0,
    hatchLegacy: 0,
    banked: 0,
    perks: [],
    swapsLeft: 0,
    ledger: [],
    brumatedDays: 0,
    ...(o.secretOrigin ? { secretOrigin: o.secretOrigin } : {}),
  };
  const skeleton = {
    id: "",
    name: o.name.trim(),
    classId: "fighter",
    level: 1,
    xp: 0,
    speciesId: "hybrid",
    size: "Small",
    creatureType: "Humanoid",
    backgroundId: "sage",
    alignment: o.alignment.trim() || "Unaligned",
    languages: ["Common", "Draconic"],
    heroicInspiration: false,
    proficiencyBonus: 2,
    abilities: {},
    skills: {},
    passivePerception: 10,
    passiveInsight: 10,
    passiveInvestigation: 10,
    armorClass: 15,
    shieldEquipped: false,
    startingGearGranted: true,
    initiative: 0,
    speed: 30,
    senses: [],
    resistances: [],
    hitPoints: { max: 1, current: 1, temporary: 0 },
    hitDice: [{ die: 12, total: 1, spent: 0 }],
    deathSaves: { successes: 0, failures: 0 },
    exhaustionLevel: 0,
    conditions: [],
    attacks: [],
    weaponMasteries: [],
    classFeatures: [],
    speciesTraits: [],
    feats: [],
    armorTraining: { light: false, medium: false, heavy: false, shields: false },
    weaponProficiencies: [],
    toolProficiencies: [],
    equipment: [],
    attunedItems: [],
    coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
    appearance: o.appearance.trim(),
    backstoryAndPersonality: o.backstory.trim(),
    gender: o.gender,
    dragon,
  } as unknown as PlaySheet;
  const built = applyDragon(skeleton);
  return { ...built, hitPoints: { max: built.hitPoints.max, current: built.hitPoints.max, temporary: 0 } };
}

/* ------------------------------------------------------------------ */
/* XP                                                                  */
/* ------------------------------------------------------------------ */

/** Adds XP to a dragon and keeps its level in step. */
export function addDragonXp(sheet: PlaySheet, xp: number): PlaySheet {
  const d = sheet.dragon;
  if (!d || xp <= 0) return sheet;
  // A hatchling made before the new schedule keeps the levels it already earned: freeze them, then the new costs apply.
  const legacy = d.age === 0 && d.hatchLegacy === undefined ? levelsAbove(0, d.xpInAge) : d.hatchLegacy;
  const dragon = { ...d, ...(legacy !== undefined ? { hatchLegacy: legacy } : {}), xpInAge: Math.min(50_000_000, d.xpInAge + xp) };
  return applyDragon({ ...sheet, xp: (sheet.xp ?? 0) + xp, dragon });
}

/* ------------------------------------------------------------------ */
/* The AI's hoard reports                                              */
/* ------------------------------------------------------------------ */

function isRec(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

const STATUSES: HoardStatus[] = ["in hoard", "attuned", "stolen", "recovered"];

/** Applies the DM's hoard ledger report and brumation days to the sheet. Everything from the AI is checked here. */
export function applyDragonChanges(sheet: PlaySheet, changes: unknown): PlaySheet {
  const d0 = sheet.dragon;
  if (!d0 || !isRec(changes)) return sheet;
  let d: DragonState = { ...d0, ledger: d0.ledger.map((i) => ({ ...i })) };
  let healed = false;

  if (Array.isArray(changes.hoard)) {
    for (const raw of changes.hoard.slice(0, 20)) {
      if (!isRec(raw)) continue;
      const name = typeof raw.name === "string" ? raw.name.trim().slice(0, 80) : "";
      if (!name) continue;
      const action = typeof raw.action === "string" ? raw.action : "";
      const idx = d.ledger.findIndex((i) => i.name.toLowerCase() === name.toLowerCase());
      const value = typeof raw.value_gp === "number" && Number.isFinite(raw.value_gp) ? Math.max(0, Math.min(100_000_000, Math.round(raw.value_gp))) : null;
      const where = typeof raw.where === "string" && raw.where.trim() ? raw.where.trim().slice(0, 60) : null;
      const status = STATUSES.includes(raw.status as HoardStatus) ? (raw.status as HoardStatus) : null;
      const note = typeof raw.note === "string" ? raw.note.trim().slice(0, 120) : "";
      const magic = raw.magic_permanent === true;
      if (action === "add") {
        if (idx >= 0 || value === null) continue;
        d.ledger.push({
          id: Math.random().toString(36).slice(2, 10),
          name,
          value,
          where: where ?? "main",
          status: status ?? "in hoard",
          ...(magic ? { magic: true } : {}),
          added: note || "recorded",
        });
      } else if (action === "update" && idx >= 0) {
        const cur = d.ledger[idx];
        d.ledger[idx] = {
          ...cur,
          ...(where ? { where } : {}),
          ...(status ? { status } : {}),
          ...(raw.magic_permanent === true ? { magic: true } : {}),
          ...(note ? { added: `${cur.added}; ${note}`.slice(0, 160) } : {}),
        };
      } else if (action === "remove" && idx >= 0) {
        d.ledger.splice(idx, 1);
      }
    }
    // Attunement never goes past the slots: extra attunements fall back to "in hoard"
    let used = 0;
    const slots = attunementSlots(d);
    d.ledger = d.ledger.map((i) => {
      if (i.status !== "attuned") return i;
      if (!i.magic) return { ...i, status: "in hoard" as HoardStatus };
      used++;
      return used <= slots ? i : { ...i, status: "in hoard" as HoardStatus };
    });
    d.ledger = d.ledger.slice(0, 200);
  }

  let lairLine = "";
  let sheetAfter: PlaySheet | null = null;
  if (changes.lair === "entered" || changes.lair === "left") {
    const moved = changes.lair === "entered" ? enterLair({ ...sheet, dragon: d }) : leaveLair({ ...sheet, dragon: d });
    sheetAfter = moved.sheet;
    d = moved.sheet.dragon ?? d;
    lairLine = moved.line;
  }

  if (typeof changes.layout === "string") {
    const text = changes.layout.trim().slice(0, 450);
    if (text) d = { ...d, layout: text };
    else {
      const { layout: _drop, ...rest } = d;
      void _drop;
      d = rest;
    }
  }

  const killed = typeof changes.merchants_killed === "number" && Number.isFinite(changes.merchants_killed) ? Math.max(0, Math.min(3, Math.trunc(changes.merchants_killed))) : 0;
  if (killed > 0) d = { ...d, merchantsKilled: Math.min(3, (d.merchantsKilled ?? 0) + killed) };

  const days = typeof changes.brumated_days === "number" && Number.isFinite(changes.brumated_days) ? Math.max(0, Math.min(40000, Math.trunc(changes.brumated_days))) : 0;
  if (days > 0) {
    // The days themselves are added to the calendar and to the dragon's age by the turn processing; this only heals.
    healed = true;
  }

  const base: PlaySheet = sheetAfter ? { ...sheetAfter, dragon: d } : sheet;
  if (lairLine) d = { ...d, hoardNarration: lairLine };
  let next: PlaySheet = applyDragon({ ...base, dragon: d });
  if (healed) next = { ...next, hitPoints: { ...next.hitPoints, current: next.hitPoints.max }, conditions: next.conditions };
  return next;
}

/* ------------------------------------------------------------------ */
/* Swapping perks                                                      */
/* ------------------------------------------------------------------ */

export function removePerk(sheet: PlaySheet, index: number): PlaySheet | null {
  const d = sheet.dragon;
  if (!d || d.swapsLeft <= 0 || index < 0 || index >= d.perks.length) return null;
  const perks = d.perks.filter((_p, i) => i !== index);
  return applyDragon({ ...sheet, dragon: { ...d, perks, swapsLeft: d.swapsLeft - 1 } });
}

export function addPerk(sheet: PlaySheet, base: string, detail = ""): PlaySheet | null {
  const d = sheet.dragon;
  if (!d) return null;
  if (perkBlocked(d, base, detail)) return null;
  let id = detail ? `${base}:${detail}` : base;
  if (base === "blood") id = `blood:${d.age}`;
  return applyDragon({ ...sheet, dragon: { ...d, perks: [...d.perks, id] } });
}

/* ------------------------------------------------------------------ */
/* Dice for brumation                                                  */
/* ------------------------------------------------------------------ */

const WHO = [
  [25, "Thieves or treasure hunters enter the lair (use the theft rules)"],
  [45, "Monsters or raiders attack or drift in"],
  [60, "Dragon slayers or adventurers come hunting"],
  [72, "A rival dragon or great beast challenges the lair"],
  [80, "A natural disaster (flood, quake, fire, storm)"],
  [92, "A messenger, ally or someone in need seeks the dragon out"],
  [100, "A strange omen, dream or magic touches the sleeper"],
] as const;

export function whoForRoll(d100: number): string {
  for (const [max, text] of WHO) if (d100 <= max) return text;
  return WHO[WHO.length - 1][1];
}

/** Pre-rolled brumation danger rolls (one pair per period) so the AI never rolls them itself. */
export function brumationRolls(roll: (max: number) => number): string[] {
  const mk = (n: number) =>
    Array.from({ length: n }, (_v, i) => {
      const d20 = roll(20) + 1;
      const d100 = roll(100) + 1;
      return `${i + 1}: d20 ${d20}${d20 <= 3 ? ` (d100 ${d100}: ${whoForRoll(d100)})` : ""}`;
    }).join("; ");
  return [
    `Weekly rolls (for a brumation up to a month): ${mk(5)}.`,
    `Monthly rolls (for a brumation up to a year): ${mk(12)}.`,
    `Six-monthly rolls (for a brumation longer than a year; reuse from the start if it runs out): ${mk(40)}.`,
  ];
}

/* ------------------------------------------------------------------ */
/* DM prompt lines                                                     */
/* ------------------------------------------------------------------ */

/** Limited-use things a dragon tracks with counters: breath, daily spells and Legendary Resistance. */
export function dragonResourceDefs(d: DragonState): { id: string; name: string; max: number; recharge: "short" | "long" }[] {
  const c = COLORS[d.color];
  const out: { id: string; name: string; max: number; recharge: "short" | "long" }[] = [
    { id: "dragon-breath", name: `Breath Weapon (${c.breath}${c.secondBreath ? " or second breath" : ""}, recharge 5-6)`, max: 1, recharge: "short" },
  ];
  if (d.age >= 4) c.daily.forEach((sp, i) => out.push({ id: `dragon-daily-${i}`, name: `${sp} (1/day)`, max: 1, recharge: "long" }));
  if (LEG_RES[d.age] > 0) out.push({ id: "dragon-legres", name: "Legendary Resistance", max: LEG_RES[d.age], recharge: "long" });
  return out;
}

export function dragonRulesForDm(): string {
  return [
    "TRUE DRAGON HERO. The hero is a dragon (no class), not a humanoid. Their sheet's dragon field is the game's record: age, level, perks, and the hoard ledger. Play the world around a dragon: size matters, people react to a dragon, doors and roads were built for humanoids, and the dragon cannot wear armor or wield weapons. Rend, breath, spells and legendary actions are on the sheet. Follow the sheet's numbers exactly.",
    "HOW A DRAGON CARRIES THINGS. Treat a dragon exactly like any other character about gear: the things it owns in the Inventory are simply in its backpack (the SRD Backpack, which holds the usual load), and nobody needs to explain how. Do not describe straps, buckles, rigging or how the pack is worn, and never make carrying, fetching or stowing things a hardship, a complaint, a delay or a hindrance. Items are used and put away at the speed the item rules say, as for anyone. Just say the dragon takes something out or puts it away when it matters, and move on. A dragon wears no clothes, so never mention a coat, cloak, belt, boots, gloves, pockets or a humanoid outfit on it. The pack gives no Armor Class and does not stack with natural armor. A dragon cannot wield weapons or wear armor, so weapons and armor in the pack are cargo to sell, hoard or deliver. Every dragon hero has a Backpack (an item named exactly \"Backpack\", category Container). When the Inventory has none, the game says so in the state lines: follow that line, and add it quietly that same turn with no scene about it and no found object. Never give one to a character who is not a dragon.",
    "DRAGON LANGUAGES. A Hatchling or Baby Dragon knows only Draconic and cannot speak or understand Common; it learns Common as an Adolescent. Check the sheet's languages. Before then it cannot hold a conversation in Common (it may pick up gestures, tone and a few words by guesswork, never full sentences), and people who speak only Common cannot understand it.",
    "DRAGON COUNTERS. The sheet's Class resources list tracks the Breath Weapon (one use), once-a-day spells and Legendary Resistance. Report each use in resources_used with the exact name. Breath recharge (hard rule): the moment the Breath Weapon's damage has been rolled, in the very same turn and right after that damage, roll a d6 with a roll token and show it as ⟦Breath Recharge: N/6⟧. On a 5 or 6 the breath recharges at once: report resources_used for the Breath Weapon first with count 1 (the use) and then a second entry with count -1 (the recharge), and say in the narration that the breath is ready again. On a 1 to 4 it stays spent: report only the use (count 1), and do not mention the failed recharge in the story at all; the roll token alone shows it, with no sentence about the breath still being spent. While the breath is spent, roll the same d6 again at the start of each of the dragon's later turns in that fight, and recharge it on a 5 or 6 the same way. Never skip the recharge roll after a breath. A Short or Long Rest also restores it (the game does that when you set rest_taken). A spent breath cannot be used until it recharges.",
    "HOARD LEDGER. The hoard is everything the dragon has placed in its lair or a cache. Every time treasure is found or placed, report it in dragon_changes.hoard (action add with value_gp, where 'main' or a cache name or 'carried', magic_permanent true for a permanent magic item). Values: coins face value; gems, art and trinkets the value you set when found (never changed afterward); weapons, armor, tools and goods the SRD price; magic items by rarity: common 100, uncommon 500, rare 5,000, very rare 50,000, legendary 250,000 gp. Carried treasure does not count. Gold the dragon puts in the lair must also be taken out of its coins with coin_changes. Stolen items get action update status 'stolen'; recovered ones 'recovered'. The game recomputes the Hoard Bonus.",
    "LAIR, MARKED ITEMS AND MERCHANTS (done by the game). The player marks inventory items for the hoard and sets coins aside; they move into the hoard only when the dragon enters its main lair, and items the player marks Take come out when it leaves. Report dragon_changes.lair 'entered' the turn the dragon arrives inside its main lair and 'left' the turn it sets out; the game moves the items, adds a line to the story, and tells you what moved, so never list those items in the hoard or equipment_changes yourself. NEVER ask the player what an item is worth: the game prices everything (SRD price, an average for like things, magic by rarity). When you add treasure to the hoard yourself, set value_gp the same way, and group like things into one entry (for example 'Daggers x4'). Merchants: the game rolls the dice for each day in the lair. Visits are rare for a good dragon, a little rarer for a neutral one, and very rare for an evil one, because few merchants have the nerve. If the dragon kills or eats a merchant, report dragon_changes.merchants_killed (1 per merchant) once: each kill lowers the chance of future visits by a third of the original, and after three kills no merchant ever comes. When the game says a merchant came, narrate it in a sentence or two, never change the gold, and never invent a visit of your own to buy or sell hoard items.",
    "ATTUNEMENT. Every permanent magic item in the hoard uses an attunement slot, whether or not the SRD says it needs attunement, except consumables, and items that need a humanoid hand (only usable if the dragon has a way to use hands, or with a check you decide). Attuning takes a short rest in the hoard room. Report attuned items with status 'attuned'. If an attuned item is stolen, its magic stops at once and the dragon knows immediately from any distance.",
    "THEFT (hoard and any ordinary hero's camp cache): sizes by share stolen: Pinch under 1%, Small 1-4%, Moderate 5-14%, Large 15-24%, Raid 25% or more (the Robbed penalty). HEIST: the thieves roll d20 + skill (common +2, skilled +5, expert +8, master +12) against DC 12 + each alert guard 2 + drowsy guard 1 + captain 3 + each mundane lock/trap/ward 2 + each magical ward or guardian creature 3 (max 30), minus 3 if the dragon sleeps or brumates; casing the place gives advantage; beating the DC by 5 or more takes one size bigger; missing by 5 or more triggers the alarm; a natural 1 means the guards quietly alert the owner and ambush the thieves; a natural 20 always succeeds. NOTICE: automatic if an attuned item is stolen, if the value drops below the current Hoard Bonus range, or for a Raid. Otherwise the owner rolls Wisdom (Perception) plus the Hoard Bonus when returning, waking, or counting the hoard (Intelligence (Investigation), an hour) against DC Large 10, Moderate 14, Small 18, Pinch 22, +1 per 2 points the thieves beat the heist DC (max +5), +2 if they tidied up; advantage in the lair. TRAIL: Wisdom (Survival) or Intelligence (Investigation) against DC 10 + thief cover (common 0, skilled 2, expert 4, master 6) + days since the theft (max +10) minus size bonus (Raid 5, Large 3, Moderate 1, Small 0, Pinch -3), plus 2 to 5 for rain, crowds, cities or water; three successes recover the trail, the destination, then the thieves. Use the game's dice for every roll.",
    "AGING. Time spent adventuring counts toward growing older exactly like time spent brumating: the game adds every day of story time to the dragon's age automatically, so you never report it; report brumated_days only for days spent asleep in brumation. BRUMATION. The dragon may brumate at any time, on its hoard, for any time the player names. You never start it. It heals the dragon fully, restores resources, and gives no XP; report the days slept in dragon_changes.brumated_days (the game moves the calendar and the dragon's age forward by exactly those days itself, so do NOT also put them in time_passed_minutes or time_passed_periods). While it sleeps, the game pre-rolled danger rolls (see the game state when the player is brumating): use them in order, one per period (weekly up to a month, monthly up to a year, six-monthly beyond). A d20 of 3 or lower is an interruption (add +1 per point of Hoard Bonus, +2 if the lair is unguarded, +2 after a recent theft or known enemy, -1 per two traps/wards/guardians up to 3, -1 if the hoard is hidden; use judgment to adjust the threshold); the listed d100 says what comes. The dragon wakes at once and the encounter is scaled to its difficulty rating. Progress is kept.",
    "THE HOARD BONUS and Hoard Reach are in the game state each turn. Hoard Hunger (+2 or +3): disadvantage on Wisdom saves against charm, compulsion or bribery about treasure. Robbed (a quarter or more lost): disadvantage on Wisdom saves against fear and rage until half is recovered. Beyond the Hoard Reach the bonus is 1 lower. NEVER tell the player about the satellite cache rule. If the player builds a small extra hoard (a cache) within the main hoard's reach and puts in a tenth of the main hoard's value, tell them in story terms that they felt their hoard's reach expand and their hoard-related power come back, and record the cache in the ledger with where set to the cache's name.",
    "GROWTH. The game handles levels, perks and aging up with buttons; do not give out perks. Award XP with xp_gained as usual. A dragon needs a brumation to grow older: do not let it age up in the story by itself.",
    "SECRET HATCHING (only if the dragon sheet has a secretOrigin): the player chose Surprise me, so how this dragon hatched is hidden from them. Use it in the opening scene as what the dragon itself experiences and remembers, revealing details through the story and never as a list, and never say it was randomly chosen. Do not quote the sheet field.",
    "START OF THE STORY: a new dragon hero begins as a hatchling one or two days after hatching, not months or years later. Their backstory can only cover the egg and the first hours or days of life; do not invent a long past, family years, training or a past reputation for them.",
    "TRAVEL: a flying dragon covers its fly speed divided by 10 in miles per hour, up to 8 hours a day.",
  ].join(" ");
}

/** Per-turn lines: the dragon's current numbers and difficulty. */
export function dragonStateLines(sheet: PlaySheet): string[] {
  const d = sheet.dragon;
  if (!d) return [];
  const hb = hoardBonus(d);
  const lines = [
    `DRAGON STATUS (game numbers, always right): ${AGES[d.age].name} ${COLORS[d.color].name} Dragon, level ${dragonLevel(d)}, difficulty rating ${difficultyRating(d)}. Hoard worth ${hoardValue(d).toLocaleString("en-US")} gp, Hoard Bonus ${sign(hb)}, Hoard Reach ${hoardReach(d)} miles, stolen value ${stolenValue(d).toLocaleString("en-US")} gp${isRobbed(d) ? " (ROBBED: a quarter or more is gone)" : ""}${hb >= 2 ? " (Hoard Hunger applies)" : ""}. Attunement slots used ${attunedCount(d)} of ${attunementSlots(d)}.`,
  ];
  lines.push(
    d.atLair
      ? "LAIR: the dragon is in its main lair now."
      : "LAIR: the dragon is away from its lair (or has not reached it yet). You MUST report dragon_changes.lair 'entered' in the same turn the dragon (and its party) arrives at its main lair, and 'left' in the same turn it leaves it; the game moves the hoard items only when you do. While the dragon is IN its lair, when the player tells you to put carried items or gold into the hoard, list them in dragon_changes.deposit (item names) and deposit_gold; the game moves them in at once and you never list them in equipment_changes or coin_changes.",
  );
  if (!sheet.equipment.some((e) => /\b(back)?pack\b/i.test(e.name))) {
    lines.push("NO BACKPACK ON THE SHEET: this dragon has no Backpack yet. Follow the rule HOW A DRAGON CARRIES THINGS: quietly add a Backpack (category Container) in equipment_changes this turn, with no scene and no narration about it.");
  }
  if (d.layout) lines.push(`LAIR LAYOUT (keep it consistent in every scene in the lair; when something is dug, built, changed or damaged, report the new full text in dragon_changes.layout): ${d.layout}`);
  else lines.push("LAIR LAYOUT: none recorded yet. When the lair is first described or built, report dragon_changes.layout (1 to 3 short sentences).");
  if (d.pendingHoard) lines.push(d.pendingHoard);
  const marked = sheet.equipment.filter((e) => e.forHoard || e.forStore).map((e) => (e.markQty && e.markQty < e.quantity ? `${e.name} x${e.markQty}` : e.name));
  const stashText = coinText(stashOf(d));
  if ((marked.length > 0 || stashText) && !d.atLair) {
    lines.push(`MARKED FOR THE HOARD (the game moves these in when the dragon enters its lair): ${[...marked, stashText ? `${stashText} in coins` : ""].filter(Boolean).join(", ")}.`);
  }
  const takeOut = d.ledger.filter((i) => i.take).map((i) => i.name);
  if (takeOut.length > 0 && d.atLair) lines.push(`MARKED TO TAKE OUT (the game moves these into the pack when the dragon leaves): ${takeOut.join(", ")}.`);
  if (d.ledger.length > 0) {
    lines.push(
      "HOARD LEDGER: " +
        d.ledger.map((i) => `${i.name}${(i.quantity ?? 1) > 1 ? ` x${i.quantity}` : ""} ${i.value.toLocaleString("en-US")} gp [${i.where}; ${i.status}${i.magic ? "; magic" : ""}]`).join(" | "),
    );
  }
  return lines;
}
