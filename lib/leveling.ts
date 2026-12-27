/**
 * lib/leveling.ts
 *
 * Level advancement and multiclassing, following the SRD 5.2.1 chapter
 * "Character Creation" (Level Advancement and Multiclassing).
 *
 * Not included yet: the full list of class features for every class level
 * and the Magic Initiate feat at Ability Score Improvement levels.
 * See the notes added to the sheet on level up.
 */

import {
  ABILITY_KEYS,
  ABILITY_NAMES,
  CLASSES,
  SKILLS,
  abilityModifier,
  proficiencyBonus,
  type AbilityKey,
  type ClassId,
  type SkillKey,
  type SpellLevel,
  type SpellcastingSection,
  type SpellEntry,
} from "@/lib/srd-data";
import { SPELLS_LOADED, findSpell, spellsForClass } from "@/lib/srd-spells";
import { NO_PLAN, makeSpellEntries, spellPlan } from "@/lib/spellcasting";
import { subclassFeaturesAt, subclassFeaturesLoaded } from "@/lib/srd-subclasses";
import { classProgression } from "@/lib/class-progression";
import { classFeatureText, isHandledElsewhere } from "@/lib/class-feature-text";
import { customSubclassesFor } from "@/lib/custom-subclasses";
import { SKILL_KEYS } from "@/lib/character-builder";
import { isHybridSheet } from "@/lib/hybrid-growth";
import { MUTANT_PENALTY, MUTANT_SKILLS, naturalWeaponDie } from "@/lib/hybrid-traits";
import type { ClassLevel, PlaySheet, PrepChance } from "@/lib/campaign";
import { applyMiSwap, type MiSwap } from "@/lib/magic-initiate";
import {
  ASI_ORIGIN_FEATS,
  EPIC_BOONS,
  FIGHTING_STYLES,
  GRAPPLER,
  grantsFightingStyle,
  warriorOption,
  type FeatDef,
} from "@/lib/feats";

/* ------------------------------------------------------------------ */
/* Experience points                                                   */
/* ------------------------------------------------------------------ */

export const MAX_LEVEL = 20;

/** XP needed for each level (index 0 is level 1). SRD "Character Advancement" table. */
export const XP_THRESHOLDS = [
  0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000, 165000,
  195000, 225000, 265000, 305000, 355000,
];

export function xpForLevel(level: number): number | null {
  return level >= 1 && level <= MAX_LEVEL ? XP_THRESHOLDS[level - 1] : null;
}

export function levelForXp(xp: number): number {
  let level = 1;
  for (let i = 0; i < MAX_LEVEL; i++) {
    if (xp >= XP_THRESHOLDS[i]) level = i + 1;
  }
  return level;
}

export function canLevelUp(sheet: PlaySheet): boolean {
  if (sheet.dragon) return false;
  return sheet.level < MAX_LEVEL && levelForXp(sheet.xp) > sheet.level;
}

/** Fixed Hit Points per level before the Constitution modifier: Barbarian 7, d10 classes 6, d8 classes 5, d6 classes 4. */
export function fixedHp(hitDie: number): number {
  return hitDie / 2 + 1;
}

/* ------------------------------------------------------------------ */
/* Class levels                                                        */
/* ------------------------------------------------------------------ */

export function getClassLevels(sheet: PlaySheet): ClassLevel[] {
  if (sheet.classLevels && sheet.classLevels.length > 0) return sheet.classLevels;
  return [
    {
      classId: sheet.classId,
      level: sheet.level,
      ...(sheet.subclass ? { subclass: sheet.subclass } : {}),
    },
  ];
}

export function describeClassLevels(levels: ClassLevel[]): string {
  return levels.map((l) => `${CLASSES[l.classId].name} ${l.level}`).join(" / ");
}

/* ------------------------------------------------------------------ */
/* Multiclass prerequisites                                            */
/* ------------------------------------------------------------------ */

export interface MulticlassRequirement {
  classId: ClassId;
  abilities: AbilityKey[];
  /** "all": every listed ability needs 13. "any": one of them is enough. */
  mode: "all" | "any";
  met: boolean;
}

/**
 * SRD: you need a score of at least 13 in the primary ability of the new
 * class and of every class you already have. Fighter's primary ability is
 * Strength or Dexterity, so either one counts.
 */
export function multiclassCheck(
  scores: Record<AbilityKey, number>,
  held: ClassId[],
  target: ClassId,
): { eligible: boolean; requirements: MulticlassRequirement[] } {
  const requirements = [...held, target].map((classId): MulticlassRequirement => {
    const abilities = CLASSES[classId].primaryAbilities;
    const mode = classId === "fighter" ? "any" : "all";
    const met =
      mode === "any"
        ? abilities.some((a) => scores[a] >= 13)
        : abilities.every((a) => scores[a] >= 13);
    return { classId, abilities, mode, met };
  });
  return { eligible: requirements.every((r) => r.met), requirements };
}

/* ------------------------------------------------------------------ */
/* Ability Score Improvement levels                                    */
/* ------------------------------------------------------------------ */

const DEFAULT_ASI_LEVELS = [4, 8, 12, 16];
const ASI_LEVELS: Partial<Record<ClassId, number[]>> = {
  fighter: [4, 6, 8, 12, 14, 16],
  rogue: [4, 8, 10, 12, 16],
};
export const EPIC_BOON_LEVEL = 19;

/* ------------------------------------------------------------------ */
/* Spell slots (SRD Multiclass Spellcaster table and Pact Magic)       */
/* ------------------------------------------------------------------ */

/** Index 0 is caster level 1. Each row lists slots for spell levels 1, 2, 3, and so on. */
const MULTICLASS_SLOTS: number[][] = [
  [2],
  [3],
  [4, 2],
  [4, 3],
  [4, 3, 2],
  [4, 3, 3],
  [4, 3, 3, 1],
  [4, 3, 3, 2],
  [4, 3, 3, 3, 1],
  [4, 3, 3, 3, 2],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 2, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 1, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 1, 1, 1],
  [4, 3, 3, 3, 3, 2, 2, 1, 1],
];

/** Warlock Pact Magic by Warlock level: number of slots and their spell level. */
const PACT_SLOTS: { slots: number; level: SpellLevel }[] = [
  { slots: 1, level: 1 },
  { slots: 2, level: 1 },
  { slots: 2, level: 2 },
  { slots: 2, level: 2 },
  { slots: 2, level: 3 },
  { slots: 2, level: 3 },
  { slots: 2, level: 4 },
  { slots: 2, level: 4 },
  { slots: 2, level: 5 },
  { slots: 2, level: 5 },
  { slots: 3, level: 5 },
  { slots: 3, level: 5 },
  { slots: 3, level: 5 },
  { slots: 3, level: 5 },
  { slots: 3, level: 5 },
  { slots: 3, level: 5 },
  { slots: 4, level: 5 },
  { slots: 4, level: 5 },
  { slots: 4, level: 5 },
  { slots: 4, level: 5 },
];

const SPELL_LEVELS: SpellLevel[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];

/** Total spell slots for the character's class levels. */
export function computeSlots(levels: ClassLevel[]): Record<SpellLevel, number> {
  const totals = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0, 6: 0, 7: 0, 8: 0, 9: 0 } as Record<SpellLevel, number>;

  // Bard, Cleric, Druid, Sorcerer, Wizard count fully; Paladin and Ranger count half (rounded up).
  let casterLevel = 0;
  for (const l of levels) {
    const type = CLASSES[l.classId].caster;
    if (type === "full") casterLevel += l.level;
    if (type === "half") casterLevel += Math.ceil(l.level / 2);
  }
  if (casterLevel > 0) {
    const row = MULTICLASS_SLOTS[Math.min(MAX_LEVEL, casterLevel) - 1];
    row.forEach((n, i) => {
      totals[SPELL_LEVELS[i]] = n;
    });
  }

  // Pact Magic slots are added on top (they are shared with Spellcasting slots in the SRD).
  const warlock = levels.find((l) => l.classId === "warlock");
  if (warlock) {
    const pact = PACT_SLOTS[Math.min(MAX_LEVEL, warlock.level) - 1];
    totals[pact.level] += pact.slots;
  }
  return totals;
}

/* ------------------------------------------------------------------ */
/* Planning and applying a level up                                    */
/* ------------------------------------------------------------------ */

export interface LevelUpPlan {
  newTotalLevel: number;
  newClassLevel: number;
  isNewClass: boolean;
  needsAsi: boolean;
  epicBoon: boolean;
  fightingStyle: boolean;
  subclassGained: boolean;
  hitDie: 6 | 8 | 10 | 12;
}

export function planLevelUp(sheet: PlaySheet, classId: ClassId): LevelUpPlan {
  const existing = getClassLevels(sheet).find((l) => l.classId === classId);
  const newClassLevel = (existing?.level ?? 0) + 1;
  const asiLevels = ASI_LEVELS[classId] ?? DEFAULT_ASI_LEVELS;
  return {
    newTotalLevel: sheet.level + 1,
    newClassLevel,
    isNewClass: !existing,
    needsAsi: asiLevels.includes(newClassLevel),
    epicBoon: newClassLevel === EPIC_BOON_LEVEL,
    fightingStyle: grantsFightingStyle(classId, newClassLevel),
    subclassGained: newClassLevel === 3,
    hitDie: CLASSES[classId].hitDie,
  };
}

export interface LevelUpChoice {
  classId: ClassId;
  hpMethod: "fixed" | "roll";
  /** The die result when hpMethod is "roll". */
  rolled?: number;
  /** Ability increases for Ability Score Improvement, such as { str: 2 } or { str: 1, con: 1 }. */
  asi?: Partial<Record<AbilityKey, number>>;
  /**
   * New spells for a spellcasting class: new cantrips, new spells (a Wizard's spellbook additions),
   * and, for a Wizard, the spellbook spells to prepare (existing and new).
   */
  spells?: { cantrips: string[]; spells: string[]; prepared?: string[] };
  /** Monster Hybrids only: take a Trait Point instead of the Ability Score Improvement or a feat. */
  asiTrait?: boolean;
  /** A feat taken instead of the Ability Score Improvement. */
  asiFeat?: { name: string; ability?: AbilityKey; skills?: SkillKey[] };
  /** Fighting Style feat (or the Blessed Warrior / Druidic Warrior option with its two cantrips). */
  fightingStyle?: { name: string; cantrips?: string[] };
  /** Subclass chosen at class level 3 (the SRD one, or one of the original PocketQuest subclasses). */
  subclass?: string;
  /** Epic Boon feat at class level 19, with the ability that gets +1. */
  epicBoon?: { name: string; ability: AbilityKey };
  /** Magic Initiate Spell Change: replace one spell of a Magic Initiate feat (at most one per feat) on gaining a level. */
  miSwaps?: MiSwap[];
  /** Choices for the proficiencies gained when taking a first level in a new class. */
  multiclass?: { skill?: SkillKey; instrument?: string; tool?: string };
}

/* ------------------------------------------------------------------ */
/* Proficiencies gained when multiclassing (SRD 5.2.1, each class's "As a Multiclass Character") */
/* ------------------------------------------------------------------ */

type ArmorKey = "light" | "medium" | "heavy" | "shields";

interface MulticlassGrant {
  weapons: string[];
  armor: ArmorKey[];
  /** One skill of the player's choice, from this list or from any skill. */
  skill?: SkillKey[] | "any";
  instrument?: boolean;
  tool?: string;
}

const MARTIAL_WEAPONS = "Martial weapons";

export const MULTICLASS_GRANTS: Record<ClassId, MulticlassGrant> = {
  barbarian: { weapons: [MARTIAL_WEAPONS], armor: ["shields"] },
  bard: { weapons: [], armor: ["light"], skill: "any", instrument: true },
  cleric: { weapons: [], armor: ["light", "medium", "shields"] },
  druid: { weapons: [], armor: ["light", "shields"] },
  fighter: { weapons: [MARTIAL_WEAPONS], armor: ["light", "medium", "shields"] },
  monk: { weapons: [], armor: [] },
  paladin: { weapons: [MARTIAL_WEAPONS], armor: ["light", "medium", "shields"] },
  ranger: {
    weapons: [MARTIAL_WEAPONS],
    armor: ["light", "medium", "shields"],
    skill: ["animalHandling", "athletics", "insight", "investigation", "nature", "perception", "stealth", "survival"],
  },
  rogue: {
    weapons: [],
    armor: ["light"],
    skill: [
      "acrobatics", "athletics", "deception", "insight", "intimidation",
      "investigation", "perception", "persuasion", "sleightOfHand", "stealth",
    ],
    tool: "Thieves' Tools",
  },
  sorcerer: { weapons: [], armor: [] },
  warlock: { weapons: [], armor: ["light"] },
  wizard: { weapons: [], armor: [] },
};

export const MUSICAL_INSTRUMENTS = [
  "Bagpipes", "Drum", "Dulcimer", "Flute", "Horn", "Lute", "Lyre", "Pan Flute", "Shawm", "Viol",
];

/** Tools to pick from when a granted tool proficiency is one you already have. */
export const TOOL_CHOICES = [
  "Alchemist's Supplies", "Brewer's Supplies", "Calligrapher's Supplies", "Carpenter's Tools",
  "Cartographer's Tools", "Cobbler's Tools", "Cook's Utensils", "Disguise Kit", "Forgery Kit",
  "Glassblower's Tools", "Herbalism Kit", "Jeweler's Tools", "Leatherworker's Tools", "Mason's Tools",
  "Navigator's Tools", "Painter's Supplies", "Poisoner's Kit", "Potter's Tools", "Smith's Tools",
  "Thieves' Tools", "Tinker's Tools", "Weaver's Tools", "Woodcarver's Tools",
];

export interface MulticlassNeeds {
  /** Skills that can be picked (never ones the character already has). Null when no skill is granted. */
  skillOptions: SkillKey[] | null;
  /** Instruments that can be picked (never ones already held). Null when none is granted. */
  instrumentOptions: string[] | null;
  /** The granted tool, when the character already has it and must pick a different tool instead. */
  toolReplacement: { granted: string; options: string[] } | null;
  /** Plain-language list of what is gained without a choice (or already owned and so skipped). */
  automatic: string[];
}

/** What a first level in a new class gives, and which choices the player must make. */
export function multiclassNeeds(sheet: PlaySheet, classId: ClassId): MulticlassNeeds {
  const g = MULTICLASS_GRANTS[classId];
  const automatic: string[] = [];
  const armorNames: Record<ArmorKey, string> = {
    light: "Light armor", medium: "Medium armor", heavy: "Heavy armor", shields: "Shields",
  };
  for (const a of g.armor) {
    if (!sheet.armorTraining[a]) automatic.push(`${armorNames[a]} training`);
  }
  for (const w of g.weapons) {
    if (!sheet.weaponProficiencies.includes(w)) automatic.push(`${w} proficiency`);
  }

  let skillOptions: SkillKey[] | null = null;
  if (g.skill) {
    const pool = g.skill === "any" ? SKILL_KEYS : g.skill;
    skillOptions = pool.filter((k) => !sheet.skills[k].proficient);
    // If every skill on the class list is already known, any other skill may be chosen.
    if (skillOptions.length === 0) skillOptions = SKILL_KEYS.filter((k) => !sheet.skills[k].proficient);
    if (skillOptions.length === 0) skillOptions = null;
  }

  const have = sheet.toolProficiencies.map((t) => t.toLowerCase());
  const instrumentOptions = g.instrument ? MUSICAL_INSTRUMENTS.filter((i) => !have.includes(i.toLowerCase())) : null;

  let toolReplacement: MulticlassNeeds["toolReplacement"] = null;
  if (g.tool) {
    if (have.includes(g.tool.toLowerCase())) {
      toolReplacement = { granted: g.tool, options: TOOL_CHOICES.filter((t) => !have.includes(t.toLowerCase())) };
    } else {
      automatic.push(g.tool);
    }
  }
  return { skillOptions, instrumentOptions, toolReplacement, automatic };
}

/** Adds a chance to change prepared spells, keeping the larger change ("all" over "one" over "none") and any cantrip swap. */
export function mergePrep(existing: PrepChance[] | undefined, extra: PrepChance[]): PrepChance[] {
  const rank = { none: 0, one: 1, all: 2 } as const;
  const out = [...(existing ?? [])];
  for (const e of extra) {
    const i = out.findIndex((c) => c.classId === e.classId);
    if (i < 0) out.push(e);
    else {
      const keep = rank[e.mode] > rank[out[i].mode] ? e : out[i];
      out[i] = { ...keep, ...(out[i].cantrip || e.cantrip ? { cantrip: true } : {}) };
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Spell choices on level up                                           */
/* ------------------------------------------------------------------ */

export interface LevelUpSpellNeeds {
  isWizard: boolean;
  /** New cantrips to learn. */
  cantrips: number;
  /** New spells to learn (a Wizard adds them to the spellbook). */
  spells: number;
  /** Wizard only: how many more spells can be prepared. */
  prepared: number;
  /** Highest spell level the class can cast after this level. */
  maxSpellLevel: number;
}

export function levelUpSpellNeeds(sheet: PlaySheet, classId: ClassId): LevelUpSpellNeeds {
  const existing = getClassLevels(sheet).find((l) => l.classId === classId);
  const oldLevel = existing?.level ?? 0;
  const before = oldLevel > 0 ? spellPlan(classId, oldLevel) : NO_PLAN;
  const after = spellPlan(classId, oldLevel + 1);
  const isWizard = classId === "wizard";
  return {
    isWizard,
    cantrips: Math.max(0, after.cantrips - before.cantrips),
    spells: Math.max(0, isWizard ? after.spellbook - before.spellbook : after.prepared - before.prepared),
    prepared: isWizard ? Math.max(0, after.prepared - before.prepared) : 0,
    maxSpellLevel: after.maxSpellLevel,
  };
}

/** Spells this character already has from a class (the entries are tagged with the class name). */
export function knownClassSpells(sheet: PlaySheet, classId: ClassId): SpellEntry[] {
  const name = CLASSES[classId].name;
  return (sheet.spellcasting?.spells ?? []).filter((sp) => sp.notes === name);
}

function addSpellChoices(
  existing: SpellEntry[],
  sheet: PlaySheet,
  choice: LevelUpChoice,
): SpellEntry[] {
  const needs = levelUpSpellNeeds(sheet, choice.classId);
  const picks = choice.spells ?? { cantrips: [], spells: [], prepared: [] };
  const known = knownClassSpells(sheet, choice.classId).map((sp) => sp.name.toLowerCase());

  if (SPELLS_LOADED) {
    if (picks.cantrips.length !== needs.cantrips) throw new Error(`Choose ${needs.cantrips} new cantrip(s).`);
    if (picks.spells.length !== needs.spells) throw new Error(`Choose ${needs.spells} new spell(s).`);
    if ((picks.prepared?.length ?? 0) !== needs.prepared) {
      throw new Error(`Choose ${needs.prepared} more spell(s) to prepare.`);
    }
    const allowed = new Set(
      [
        ...spellsForClass(choice.classId, 0, 0),
        ...spellsForClass(choice.classId, 1, needs.maxSpellLevel),
      ].map((sp) => sp.name),
    );
    for (const name of [...picks.cantrips, ...picks.spells]) {
      if (!allowed.has(name)) throw new Error(`${name} is not available to this class at this level.`);
      if (known.includes(name.toLowerCase())) throw new Error(`You already know ${name}.`);
    }
    if (new Set([...picks.cantrips, ...picks.spells]).size !== picks.cantrips.length + picks.spells.length) {
      throw new Error("Each spell can only be chosen once.");
    }
    for (const name of picks.cantrips) {
      if (findSpell(name)?.level !== 0) throw new Error(`${name} is not a cantrip.`);
    }
    for (const name of picks.spells) {
      if ((findSpell(name)?.level ?? 0) < 1) throw new Error(`${name} is not a leveled spell.`);
    }
  }

  const preparedNames = (picks.prepared ?? []).map((n) => n.toLowerCase());
  const updated = existing.map((sp) =>
    sp.notes === CLASSES[choice.classId].name && preparedNames.includes(sp.name.toLowerCase())
      ? { ...sp, prepared: true }
      : sp,
  );
  const fresh = makeSpellEntries(choice.classId, picks.cantrips, picks.spells, picks.prepared ?? []);
  return [...updated, ...fresh];
}

/* ------------------------------------------------------------------ */
/* Feat choices                                                        */
/* ------------------------------------------------------------------ */

const ownedFeatNames = (sheet: PlaySheet) => sheet.feats.map((f) => f.name.toLowerCase());

export interface AsiFeatOption extends FeatDef {
  available: boolean;
  reason?: string;
}

/** Feats offered instead of an Ability Score Improvement, each marked available or not. */
export function asiFeatOptions(sheet: PlaySheet): AsiFeatOption[] {
  const owned = ownedFeatNames(sheet);
  const options: AsiFeatOption[] = [];
  const strDex = Math.max(sheet.abilities.str.score, sheet.abilities.dex.score);
  const canGrapple = strDex >= 13 && (sheet.abilities.str.score < 20 || sheet.abilities.dex.score < 20);
  options.push({
    ...GRAPPLER,
    available: !owned.includes("grappler") && canGrapple,
    reason: owned.includes("grappler")
      ? "You already have this feat"
      : strDex < 13
        ? "Needs Strength or Dexterity 13+"
        : !canGrapple
          ? "Strength and Dexterity are already 20"
          : undefined,
  });
  for (const f of ASI_ORIGIN_FEATS) {
    const dup = f.name !== "Skilled" && owned.includes(f.name.toLowerCase());
    const noSkills = f.name === "Skilled" && SKILL_KEYS.filter((k) => !sheet.skills[k].proficient).length < 3;
    options.push({
      ...f,
      available: !dup && !noSkills,
      reason: dup ? "You already have this feat" : noSkills ? "Fewer than three skills left to learn" : undefined,
    });
  }
  return options;
}

export interface StyleOption extends FeatDef {
  warrior?: boolean;
  list?: "cleric" | "druid";
}

/** Fighting Style feats the character does not already have, plus Blessed/Druidic Warrior for Paladin and Ranger. */
export function fightingStyleOptions(sheet: PlaySheet, classId: ClassId): StyleOption[] {
  const owned = ownedFeatNames(sheet);
  const list: StyleOption[] = FIGHTING_STYLES.filter((f) => !owned.includes(f.name.toLowerCase()));
  const w = warriorOption(classId);
  if (w && SPELLS_LOADED && !owned.includes(w.name.toLowerCase())) {
    list.push({ name: w.name, description: w.description, warrior: true, list: w.list });
  }
  return list;
}

/** Epic Boons the character can take, each marked available or not. */
export function epicBoonOptions(sheet: PlaySheet) {
  const owned = ownedFeatNames(sheet);
  const casts = !!sheet.spellcasting && getClassLevels(sheet).some((l) => CLASSES[l.classId].caster !== "none");
  return EPIC_BOONS.filter((b) => !owned.includes(b.name.toLowerCase())).map((b) => ({
    ...b,
    available: !b.needsSpellcasting || casts,
  }));
}

const sign = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

function modsOf(sheet: PlaySheet): Record<AbilityKey, number> {
  const mods = {} as Record<AbilityKey, number>;
  for (const k of ABILITY_KEYS) mods[k] = abilityModifier(sheet.abilities[k].score);
  return mods;
}

/** Armor Class with no armor, including Barbarian and Monk Unarmored Defense. */
function unarmoredAc(levels: ClassLevel[], mods: Record<AbilityKey, number>): number {
  const options = [10 + mods.dex];
  if (levels.some((l) => l.classId === "barbarian")) options.push(10 + mods.dex + mods.con);
  if (levels.some((l) => l.classId === "monk")) options.push(10 + mods.dex + mods.wis);
  return Math.max(...options);
}

/** Applies one level up and returns the new sheet plus a readable summary. Throws if the choice is invalid. */
export function applyLevelUp(
  sheet: PlaySheet,
  choice: LevelUpChoice,
): { sheet: PlaySheet; summary: string[] } {
  if (sheet.level >= MAX_LEVEL) throw new Error("This character is already at the maximum level.");
  if (levelForXp(sheet.xp) <= sheet.level) throw new Error("Not enough experience points for the next level.");

  const plan = planLevelUp(sheet, choice.classId);
  const cls = CLASSES[choice.classId];
  const next: PlaySheet = structuredClone(sheet);
  const summary: string[] = [];

  const oldLevels = getClassLevels(sheet).map((l) => ({ ...l }));
  const oldMods = modsOf(sheet);
  const oldBaseAc = unarmoredAc(oldLevels, oldMods);

  // 1. Class and level
  const levels = getClassLevels(next).map((l) => ({ ...l }));
  let entry = levels.find((l) => l.classId === choice.classId);
  if (entry) {
    entry.level += 1;
  } else {
    entry = { classId: choice.classId, level: 1 };
    levels.push(entry);
  }
  next.classLevels = levels;
  next.level = sheet.level + 1;
  summary.push(`You are now level ${next.level} (${describeClassLevels(levels)}).`);

  // 2. Hit points and Hit Point Dice
  let base: number;
  if (choice.hpMethod === "roll") {
    const r = Math.trunc(choice.rolled ?? 0);
    if (r < 1 || r > cls.hitDie) throw new Error("Invalid hit die roll.");
    base = r;
  } else {
    base = fixedHp(cls.hitDie);
  }
  const gain = Math.max(1, base + oldMods.con);
  const toughness = (next.hybridTraits ?? []).includes("toughness") ? 1 : 0;
  next.hitPoints.max += gain + toughness;
  next.hitPoints.current += gain + toughness;
  summary.push(
    `Hit Points +${gain + toughness} (${choice.hpMethod === "roll" ? `rolled ${base}` : `fixed ${base}`} ${sign(oldMods.con)} Constitution).`,
  );
  const pool = next.hitDice.find((h) => h.die === cls.hitDie);
  if (pool) pool.total += 1;
  else next.hitDice.push({ die: cls.hitDie, total: 1, spent: 0 });

  // 3. Ability Score Improvement
  if (plan.needsAsi && choice.asiFeat) {
    const pick = choice.asiFeat;
    const opt = asiFeatOptions(sheet).find((o) => o.name === pick.name);
    if (!opt) throw new Error("That feat is not available at this level.");
    if (!opt.available) throw new Error(`${opt.name}: ${opt.reason ?? "not available"}.`);
    let detail = opt.description;
    let note = pick.name;
    if (pick.name === "Grappler") {
      const k = pick.ability;
      if (k !== "str" && k !== "dex") throw new Error("Grappler: choose Strength or Dexterity.");
      if (next.abilities[k].score >= 20) throw new Error(`${ABILITY_NAMES[k]} is already 20.`);
      next.abilities[k].score += 1;
      note = `Grappler (${ABILITY_NAMES[k]} +1)`;
    } else if (pick.name === "Skilled") {
      const picked = [...new Set(pick.skills ?? [])];
      if (picked.length !== 3 || picked.some((k) => next.skills[k]?.proficient)) {
        throw new Error("Skilled: choose three skills you are not proficient in yet.");
      }
      for (const k of picked) next.skills[k].proficient = true;
      detail = `${opt.description} Chosen skills: ${picked.map((k) => SKILLS[k].name).join(", ")}.`;
      note = `Skilled (${picked.map((k) => SKILLS[k].name).join(", ")})`;
    }
    next.feats.push({ name: pick.name, description: detail, source: `${cls.name} level ${entry.level}` });
    summary.push(`Feat: ${note}.`);
  } else if (plan.needsAsi && choice.asiTrait) {
    if (!isHybridSheet(next)) throw new Error("Only Monster Hybrids can take a trait here.");
    next.traitPoints = Math.max(0, Math.trunc(next.traitPoints ?? 0)) + 1;
    summary.push(`Monster Hybrid trait: you earned a Trait Point instead of an Ability Score Improvement or feat (you have ${next.traitPoints}). Spend it now or save it for a stronger trait.`);
  } else if (plan.needsAsi) {
    const asi = choice.asi ?? {};
    const picked = ABILITY_KEYS.filter((k) => (asi[k] ?? 0) > 0);
    const total = picked.reduce((sum, k) => sum + (asi[k] ?? 0), 0);
    if (total !== 2 || picked.length < 1 || picked.length > 2) {
      throw new Error("Choose your Ability Score Improvement.");
    }
    for (const k of picked) {
      const inc = asi[k] ?? 0;
      if (next.abilities[k].score + inc > 20) throw new Error(`${ABILITY_NAMES[k]} cannot go above 20.`);
      next.abilities[k].score += inc;
    }
    const text = picked.map((k) => `${ABILITY_NAMES[k]} +${asi[k]}`).join(", ");
    next.feats.push({
      name: "Ability Score Improvement",
      description: `Increased ${text}.`,
      source: `${cls.name} level ${entry.level}`,
    });
    summary.push(`Ability Score Improvement: ${text}.`);
  }

  // Epic Boon (class level 19)
  if (plan.epicBoon) {
    const pick = choice.epicBoon;
    const boon = pick && epicBoonOptions(sheet).find((b) => b.name === pick.name);
    if (!pick || !boon || !boon.available) throw new Error("Choose an available Epic Boon.");
    if (!boon.abilities.includes(pick.ability)) throw new Error(`${boon.name}: choose a valid ability for the +1.`);
    if (next.abilities[pick.ability].score >= 30) throw new Error(`${ABILITY_NAMES[pick.ability]} is already 30.`);
    next.abilities[pick.ability].score += 1;
    next.feats.push({
      name: boon.name,
      description: `${boon.description} (+1 ${ABILITY_NAMES[pick.ability]} applied.)`,
      source: `${cls.name} level ${entry.level} (Epic Boon)`,
    });
    summary.push(`Epic Boon: ${boon.name} (${ABILITY_NAMES[pick.ability]} +1).`);
  }

  // Fighting Style
  let warriorCantrips: { names: string[]; list: "cleric" | "druid"; label: string } | null = null;
  if (plan.fightingStyle) {
    const pick = choice.fightingStyle;
    const opt = pick && fightingStyleOptions(sheet, choice.classId).find((o) => o.name === pick.name);
    if (!pick || !opt) throw new Error("Choose a Fighting Style you do not already have.");
    if (opt.warrior && opt.list) {
      const names = [...new Set(pick.cantrips ?? [])];
      const known = (sheet.spellcasting?.spells ?? []).map((sp) => sp.name.toLowerCase());
      const valid = spellsForClass(opt.list, 0, 0).map((sp) => sp.name);
      if (names.length !== 2 || names.some((n) => !valid.includes(n) || known.includes(n.toLowerCase()))) {
        throw new Error(`${opt.name}: choose two different ${opt.list === "cleric" ? "Cleric" : "Druid"} cantrips you do not already know.`);
      }
      warriorCantrips = { names, list: opt.list, label: opt.name };
      next.feats.push({
        name: opt.name,
        description: `${opt.description} Cantrips chosen: ${names.join(", ")}.`,
        source: `${cls.name} level ${entry.level} (Fighting Style)`,
      });
      summary.push(`Fighting Style: ${opt.name} (${names.join(", ")}).`);
    } else {
      next.feats.push({
        name: opt.name,
        description: opt.description,
        source: `${cls.name} level ${entry.level} (Fighting Style)`,
      });
      summary.push(`Fighting Style: ${opt.name}.`);
    }
  }

  // Ability modifiers may have changed
  for (const k of ABILITY_KEYS) next.abilities[k].modifier = abilityModifier(next.abilities[k].score);
  const conDelta = next.abilities.con.modifier - oldMods.con;
  if (conDelta !== 0) {
    const extra = conDelta * next.level;
    next.hitPoints.max += extra;
    next.hitPoints.current += extra;
    summary.push(`Constitution modifier changed: Hit Point maximum ${sign(extra)}.`);
  }

  // 4. Class features (detailed entries are coming in a later update)
  if (plan.subclassGained) {
    const allowed = [cls.srdSubclass, ...customSubclassesFor(choice.classId).map((c) => c.name)];
    const picked = choice.subclass ?? cls.srdSubclass;
    if (!allowed.includes(picked)) throw new Error("Invalid subclass.");
    const isSrd = picked === cls.srdSubclass;
    entry.subclass = picked;
    if (levels[0].classId === entry.classId) next.subclass = picked;
    next.classFeatures.push({
      name: `Subclass: ${picked}`,
      description: isSrd
        ? subclassFeaturesLoaded(picked)
          ? "The SRD subclass for this class. Its features are listed below as you gain them."
          : "The SRD subclass for this class. Its features are applied by the Dungeon Master in play."
        : "An original PocketQuest subclass. Its features are listed below as you gain them.",
      source: cls.name,
    });
    summary.push(`Subclass: ${picked}.`);
  }
  for (const f of subclassFeaturesAt(entry.subclass, entry.level)) {
    next.classFeatures.push({
      name: `${f.name} (${entry.subclass})`,
      description: f.description,
      source: cls.name,
    });
    summary.push(`Subclass feature: ${f.name}.`);
  }
  {
    // Each feature of this class level, with a plain summary of what it does (skipping ones handled by their own choices).
    const row = classProgression(choice.classId).find((r) => r.level === entry.level);
    const have = new Set(next.classFeatures.map((f) => f.name.toLowerCase()));
    const unknown: string[] = [];
    for (const name of row?.features ?? []) {
      if (isHandledElsewhere(name)) continue;
      const text = classFeatureText(choice.classId, name);
      if (!text) {
        unknown.push(name);
        continue;
      }
      if (have.has(name.toLowerCase())) continue;
      have.add(name.toLowerCase());
      next.classFeatures.push({ name, description: text, source: `${cls.name} level ${entry.level}` });
      summary.push(`New ${cls.name} feature: ${name}.`);
    }
    if (unknown.length > 0) {
      next.classFeatures.push({
        name: `${cls.name} level ${entry.level}`,
        description: `You gain: ${unknown.join(", ")}. See the SRD class description; the Dungeon Master applies it in play.`,
        source: cls.name,
      });
      summary.push(`New ${cls.name} features: ${unknown.join(", ")}.`);
    }
  }

  // Proficiencies from a first level in a new class (duplicates are never granted twice: you choose another)
  if (plan.isNewClass) {
    const g = MULTICLASS_GRANTS[choice.classId];
    const needs = multiclassNeeds(sheet, choice.classId);
    const gained: string[] = [];
    for (const a of g.armor) {
      if (!next.armorTraining[a]) {
        next.armorTraining[a] = true;
        gained.push(a === "shields" ? "Shields" : `${a} armor`);
      }
    }
    for (const w of g.weapons) {
      if (!next.weaponProficiencies.includes(w)) {
        next.weaponProficiencies.push(w);
        gained.push(w);
      }
    }
    if (needs.skillOptions) {
      const k = choice.multiclass?.skill;
      if (!k || !needs.skillOptions.includes(k)) throw new Error("Choose a skill proficiency for your new class.");
      next.skills[k].proficient = true;
      gained.push(SKILLS[k].name);
    }
    if (needs.instrumentOptions) {
      const inst = choice.multiclass?.instrument;
      if (!inst || !needs.instrumentOptions.includes(inst)) throw new Error("Choose a musical instrument.");
      next.toolProficiencies.push(inst);
      gained.push(inst);
    }
    if (g.tool) {
      if (needs.toolReplacement) {
        const t = choice.multiclass?.tool;
        if (!t || !needs.toolReplacement.options.includes(t)) {
          throw new Error(`You already have ${g.tool}. Choose a different tool.`);
        }
        next.toolProficiencies.push(t);
        gained.push(t);
      } else {
        next.toolProficiencies.push(g.tool);
        gained.push(g.tool);
      }
    }
    summary.push(gained.length ? `New proficiencies from ${cls.name}: ${gained.join(", ")}.` : `No new proficiencies from ${cls.name}.`);
  }

  // 5. Proficiency Bonus and everything that uses it
  const pb = proficiencyBonus(next.level);
  next.proficiencyBonus = pb;
  for (const k of ABILITY_KEYS) {
    const a = next.abilities[k];
    a.saveBonus = a.modifier + (a.saveProficient ? pb : 0);
  }
  for (const k of SKILL_KEYS) {
    const s = next.skills[k];
    s.bonus =
      next.abilities[SKILLS[k].ability].modifier +
      (s.proficient ? pb : 0) +
      (s.expertise ? pb : 0) -
      (next.speciesId === "hybrid" && !(next.hybridTraits ?? []).includes("passable-looks") && MUTANT_SKILLS.includes(k)
        ? MUTANT_PENALTY
        : 0);
  }
  next.passivePerception = 10 + next.skills.perception.bonus;
  next.passiveInsight = 10 + next.skills.insight.bonus;
  next.passiveInvestigation = 10 + next.skills.investigation.bonus;
  next.initiative =
    next.abilities.dex.modifier +
    (next.feats.some((f) => f.name === "Alert") ? pb : 0) +
    ((next.hybridTraits ?? []).includes("quick-reflexes") ? pb : 0);
  for (const attack of next.attacks) {
    if (attack.name.startsWith("Natural Weapon")) {
      const m = Math.max(next.abilities.str.modifier, next.abilities.dex.modifier);
      attack.attackBonusOrSaveDC = sign(m + pb);
      attack.damage = `${naturalWeaponDie(next.level)}${m === 0 ? "" : sign(m)}`;
    }
    if (attack.name === "Unarmed Strike") {
      attack.attackBonusOrSaveDC = sign(next.abilities.str.modifier + pb);
      attack.damage = `${Math.max(1, 1 + next.abilities.str.modifier)}`;
    }
  }

  // Armor Class: only recalculated when it was the plain unarmored value
  if (sheet.armorClass === oldBaseAc) {
    next.armorClass = unarmoredAc(levels, modsOf(next));
  }

  // Spellcasting
  const casterClasses = levels.filter((l) => CLASSES[l.classId].caster !== "none");
  if (casterClasses.length > 0) {
    const totals = computeSlots(levels);
    const slots = {} as SpellcastingSection["slots"];
    for (const lvl of SPELL_LEVELS) {
      const expended = next.spellcasting?.slots[lvl]?.expended ?? 0;
      slots[lvl] = { total: totals[lvl], expended: Math.min(expended, totals[lvl]) };
    }
    const ability: AbilityKey =
      next.spellcasting?.ability ?? CLASSES[casterClasses[0].classId].spellcastingAbility ?? "int";
    const mod = next.abilities[ability].modifier;
    next.spellcasting = {
      ability,
      modifier: mod,
      saveDC: 8 + pb + mod,
      attackBonus: pb + mod,
      slots,
      spells: addSpellChoices(next.spellcasting?.spells ?? [], sheet, choice),
    };
    summary.push("Spell slots updated using the SRD tables.");
    // SRD: Bard, Sorcerer and Warlock may replace one prepared spell and one cantrip whenever they gain a level in
    // that class. Cleric and Druid may replace one cantrip on gaining a level (their prepared list changes after a
    // Long Rest). Paladin and Ranger may replace one of their Blessed Warrior / Druidic Warrior cantrips.
    if (SPELLS_LOADED && !plan.isNewClass) {
      const why = `you gained a ${cls.name} level`;
      if (["bard", "sorcerer", "warlock"].includes(choice.classId)) {
        next.spellPrep = mergePrep(next.spellPrep, [{ classId: choice.classId, mode: "one", reason: why, cantrip: true }]);
      } else if (["cleric", "druid"].includes(choice.classId)) {
        next.spellPrep = mergePrep(next.spellPrep, [{ classId: choice.classId, mode: "none", reason: why, cantrip: true }]);
      } else if (["paladin", "ranger"].includes(choice.classId)) {
        const has = (sheet.spellcasting?.spells ?? []).some((sp) => sp.level === 0 && /^(Blessed|Druidic) Warrior/.test(sp.notes ?? ""));
        if (has) next.spellPrep = mergePrep(next.spellPrep, [{ classId: choice.classId, mode: "none", reason: why, cantrip: true }]);
      }
    }
  } else if (next.spellcasting) {
    const mod = next.abilities[next.spellcasting.ability].modifier;
    next.spellcasting.modifier = mod;
    next.spellcasting.saveDC = 8 + pb + mod;
    next.spellcasting.attackBonus = pb + mod;
  }

  if (warriorCantrips && next.spellcasting) {
    const ability = warriorCantrips.list === "cleric" ? "Charisma" : "Wisdom";
    for (const name of warriorCantrips.names) {
      next.spellcasting.spells.push({ level: 0, name, notes: `${warriorCantrips.label} (${ability})` });
    }
  }

  // Magic Initiate Spell Change (SRD: whenever you gain a level, replace one of the feat's spells with another of the
  // same level from the same list). One swap per feat.
  const swapped = new Set<string>();
  let result: PlaySheet = next;
  for (const sw of choice.miSwaps ?? []) {
    if (swapped.has(sw.list)) throw new Error(`Only one Magic Initiate (${sw.list}) spell can change each level.`);
    swapped.add(sw.list);
    result = applyMiSwap(result, sw) as PlaySheet;
    summary.push(`Magic Initiate (${sw.list}): ${sw.out} replaced by ${sw.in}.`);
  }

  return { sheet: result, summary };
}
