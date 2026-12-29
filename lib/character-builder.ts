/**
 * lib/character-builder.ts
 *
 * Wizard state, validation rules, and the function that turns the wizard's
 * choices into a full level 1 CharacterSheet.
 *
 * Contains SRD 5.2.1 material (see the attribution in lib/srd-data.ts).
 */

import { applyMagicInitiate, isMiFeat, miIsComplete, miListOfName, type MiList, type MiPick } from "@/lib/magic-initiate";
import { attacksFor, computeArmorClass, gearOption, gearOptions, hasShield, toEquipment } from "@/lib/class-gear";
import { SPELLS_LOADED } from "@/lib/srd-spells";
import { makeSpellEntries, spellPlan } from "@/lib/spellcasting";
import { ASI_ORIGIN_FEATS, FIGHTING_STYLES } from "@/lib/feats";
import {
  ABILITY_KEYS,
  BACKGROUNDS,
  CLASSES,
  SKILLS,
  SPECIES,
  abilityModifier,
  isValidPointBuy,
  proficiencyBonus,
  type AbilityEntry,
  type AbilityKey,
  type BackgroundId,
  type CasterType,
  type CharacterSheet,
  type ClassId,
  type EquipmentItem,
  type FeatureEntry,
  type OriginFeat,
  type Size,
  type SkillEntry,
  type SkillKey,
  type SpeciesId,
  type SpellEntry,
  type SpellLevel,
  type SpellcastingSection,
} from "@/lib/srd-data";
import {
  choiceOf,
  hybridProblems,
  hybridSheetEntry,
  hybridSkills,
  hasMutantLook,
  MUTANT_PENALTY,
  MUTANT_SKILLS,
  MUTANT_LOOK_TEXT,
  naturalWeaponDie,
  weaponDamageType,
} from "@/lib/hybrid-traits";

export const SKILL_KEYS = Object.keys(SKILLS) as SkillKey[];

export const GAMING_SETS = [
  "Dice Set",
  "Dragonchess Set",
  "Playing Cards Set",
  "Three-Dragon Ante Set",
];

/* ------------------------------------------------------------------ */
/* Wizard state                                                        */
/* ------------------------------------------------------------------ */

export type StepId =
  | "gender"
  | "species"
  | "options"
  | "abilities"
  | "class"
  | "spells"
  | "background"
  | "initiate"
  | "backstory"
  | "appearance"
  | "sheet"
  | "confirm";

/** The nine alignments, in rows of Lawful / Neutral / Chaotic. */
export const ALIGNMENTS = [
  "Lawful Good",
  "Neutral Good",
  "Chaotic Good",
  "Lawful Neutral",
  "Neutral",
  "Chaotic Neutral",
  "Lawful Evil",
  "Neutral Evil",
  "Chaotic Evil",
];

export const ALIGNMENT_UNDECIDED = "Let my actions determine my alignment";

export type Gender = "Male" | "Female";

/** The finished sheet plus the character's gender. */
export type SavedSheet = CharacterSheet & { gender: Gender };

/** The spells being chosen for a Magic Initiate feat. */
export interface MiDraft {
  list: MiList | null;
  ability: AbilityKey | null;
  cantrips: string[];
  spell: string | null;
}
export const EMPTY_MI: MiDraft = { list: null, ability: null, cantrips: [], spell: null };

export interface WizardState {
  gender: Gender | null;
  speciesId: SpeciesId | null;
  speciesOptionId: string | null;
  size: Size | null;
  spellAbility: AbilityKey | null;
  keenSensesSkill: SkillKey | null;
  skillfulSkill: SkillKey | null;
  versatileFeat: OriginFeat | null;
  /** Monster Hybrid only: chosen traits (an id ending in "+" is that trait's upgrade) and their choices, keyed "trait:choice". */
  hybridTraits: string[];
  hybridChoices: Record<string, string[]>;
  /** The three skills and tools picked for the Skilled feat (taken through Human Versatile). */
  skilledSkills: SkillKey[];
  skilledTools: string[];
  /** Point Buy base scores (before background increases). */
  scores: Record<AbilityKey, number>;
  classId: ClassId | null;
  classSkills: SkillKey[];
  /** Fighter only: the Fighting Style feat chosen at level 1. */
  fightingStyle: string | null;
  /** Class spells picked at level 1: cantrips, spells (a Wizard's spellbook), and the Wizard's prepared subset. */
  cantrips: string[];
  spells: string[];
  prepared: string[];
  /** Magic Initiate spell picks: one set for the background's feat, one for the Human Versatile feat. */
  miBg?: MiDraft;
  miVer?: MiDraft;
  backgroundId: BackgroundId | null;
  bgBonusMode: "2-1" | "1-1-1";
  bgPlus2: AbilityKey | null;
  bgPlus1: AbilityKey | null;
  gamingSet: string | null;
  equipmentChoice: "A" | "B";
  /** Class starting equipment option (A, B or C as the SRD lists it). */
  classEquipment: "A" | "B" | "C";
  replacementSkills: SkillKey[];
  name: string;
  alignment: string;
  backstory: string;
  appearance: string;
}

export const initialState: WizardState = {
  gender: null,
  speciesId: null,
  speciesOptionId: null,
  size: null,
  spellAbility: null,
  keenSensesSkill: null,
  skillfulSkill: null,
  versatileFeat: null,
  hybridTraits: [],
  hybridChoices: {},
  skilledSkills: [],
  skilledTools: [],
  scores: { str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 },
  classId: null,
  classSkills: [],
  fightingStyle: null,
  cantrips: [],
  spells: [],
  prepared: [],
  backgroundId: null,
  miBg: EMPTY_MI,
  miVer: EMPTY_MI,
  bgBonusMode: "2-1",
  bgPlus2: null,
  bgPlus1: null,
  gamingSet: null,
  equipmentChoice: "A",
  classEquipment: "A",
  replacementSkills: [],
  name: "",
  alignment: "",
  backstory: "",
  appearance: "",
};

export function speciesHasChoices(id: SpeciesId | null): boolean {
  if (!id) return true;
  if (id === "hybrid") return false;
  const sp = SPECIES[id];
  return Boolean(sp.optionGroup) || sp.sizes.length > 1 || id === "elf" || id === "human";
}

/** Which Magic Initiate feats still need spell choices: the background's and the Human Versatile one. */
export function miNeeds(s: WizardState): { key: "miBg" | "miVer"; feat: string; fixed: MiList | null }[] {
  const out: { key: "miBg" | "miVer"; feat: string; fixed: MiList | null }[] = [];
  const bgFeat = s.backgroundId ? BACKGROUNDS[s.backgroundId].originFeat : "";
  if (isMiFeat(bgFeat)) out.push({ key: "miBg", feat: bgFeat, fixed: miListOfName(bgFeat) });
  if (s.versatileFeat === "Magic Initiate" && !(out.length > 0 && featConflict(s))) out.push({ key: "miVer", feat: "Magic Initiate", fixed: null });
  return out;
}

export function stepsFor(speciesId: SpeciesId | null, classId: ClassId | null = null, withInitiate = false): StepId[] {
  const all: StepId[] = [
    "gender",
    "species",
    "options",
    "abilities",
    "class",
    "spells",
    "background",
    "initiate",
    "backstory",
    "appearance",
    "sheet",
    "confirm",
  ];
  const casts = classId !== null && CLASSES[classId].caster !== "none" && SPELLS_LOADED;
  return all.filter((s) => (s !== "options" || speciesHasChoices(speciesId)) && (s !== "spells" || casts) && (s !== "initiate" || withInitiate));
}

/* ------------------------------------------------------------------ */
/* Class extras (level 1 training, skills, features)                   */
/* NOTE: written from the 2024 rules; please spot-check against the    */
/* SRD 5.2.1 text.                                                     */
/* ------------------------------------------------------------------ */

interface ClassExtra {
  skillCount: number;
  skillChoices: SkillKey[];
  armor: { light: boolean; medium: boolean; heavy: boolean; shields: boolean };
  weapons: string[];
  features: { name: string; description: string }[];
  unarmoredDefense?: AbilityKey;
}

const SIMPLE = "Simple weapons";
const MARTIAL = "Martial weapons";

export const CLASS_EXTRA: Record<ClassId, ClassExtra> = {
  barbarian: {
    skillCount: 2,
    skillChoices: ["animalHandling", "athletics", "intimidation", "nature", "perception", "survival"],
    armor: { light: true, medium: true, heavy: false, shields: true },
    weapons: [SIMPLE, MARTIAL],
    unarmoredDefense: "con",
    features: [
      { name: "Rage", description: "Enter a Rage as a Bonus Action for extra melee damage and resistance to weapon damage." },
      { name: "Unarmored Defense", description: "Without armor, AC is 10 + Dexterity modifier + Constitution modifier (a shield is allowed)." },
      { name: "Weapon Mastery", description: "Use the mastery properties of weapons you have chosen. You choose your weapons from the Weapon Mastery window, and you can change one choice after a Long Rest." },
    ],
  },
  bard: {
    skillCount: 3,
    skillChoices: SKILL_KEYS,
    armor: { light: true, medium: false, heavy: false, shields: false },
    weapons: [SIMPLE],
    features: [
      { name: "Bardic Inspiration", description: "Give an ally a die to add to a d20 Test. Uses scale with your Charisma modifier." },
      { name: "Spellcasting", description: "Cast Bard spells using Charisma." },
    ],
  },
  cleric: {
    skillCount: 2,
    skillChoices: ["history", "insight", "medicine", "persuasion", "religion"],
    armor: { light: true, medium: true, heavy: false, shields: true },
    weapons: [SIMPLE],
    features: [
      { name: "Spellcasting", description: "Cast Cleric spells using Wisdom." },
      { name: "Divine Order", description: "Choose Protector or Thaumaturge. (Choice comes in a later phase.)" },
    ],
  },
  druid: {
    skillCount: 2,
    skillChoices: ["arcana", "animalHandling", "insight", "medicine", "nature", "perception", "religion", "survival"],
    armor: { light: true, medium: false, heavy: false, shields: true },
    weapons: [SIMPLE],
    features: [
      { name: "Spellcasting", description: "Cast Druid spells using Wisdom." },
      { name: "Druidic", description: "You know the secret language of druids." },
      { name: "Primal Order", description: "Choose Magician or Warden. (Choice comes in a later phase.)" },
    ],
  },
  fighter: {
    skillCount: 2,
    skillChoices: ["acrobatics", "animalHandling", "athletics", "history", "insight", "intimidation", "persuasion", "perception", "survival"],
    armor: { light: true, medium: true, heavy: true, shields: true },
    weapons: [SIMPLE, MARTIAL],
    features: [
      { name: "Fighting Style", description: "Choose a Fighting Style feat. (Choice comes in a later phase.)" },
      { name: "Second Wind", description: "Use a Bonus Action to regain Hit Points." },
      { name: "Weapon Mastery", description: "Use the mastery properties of weapons you have chosen. You choose your weapons from the Weapon Mastery window, and you can change one choice after a Long Rest." },
    ],
  },
  monk: {
    skillCount: 2,
    skillChoices: ["acrobatics", "athletics", "history", "insight", "religion", "stealth"],
    armor: { light: false, medium: false, heavy: false, shields: false },
    weapons: [SIMPLE, "Martial weapons with the Light property"],
    unarmoredDefense: "wis",
    features: [
      { name: "Martial Arts", description: "Fight with unarmed strikes and Monk weapons using Dexterity, with a bonus unarmed strike." },
      { name: "Weapon Mastery", description: "PocketQuest: master 2 Monk weapons (Simple melee weapons, or Martial melee weapons with the Light property) and use their mastery effects on your Unarmed Strikes. You can change one choice after a Long Rest." },
      { name: "Unarmored Defense", description: "Without armor or a shield, AC is 10 + Dexterity modifier + Wisdom modifier." },
    ],
  },
  paladin: {
    skillCount: 2,
    skillChoices: ["athletics", "insight", "intimidation", "medicine", "persuasion", "religion"],
    armor: { light: true, medium: true, heavy: true, shields: true },
    weapons: [SIMPLE, MARTIAL],
    features: [
      { name: "Lay On Hands", description: "A pool of healing you can spend by touch." },
      { name: "Spellcasting", description: "Cast Paladin spells using Charisma." },
      { name: "Weapon Mastery", description: "Use the mastery properties of weapons you have chosen. You choose your weapons from the Weapon Mastery window, and you can change one choice after a Long Rest." },
    ],
  },
  ranger: {
    skillCount: 3,
    skillChoices: ["animalHandling", "athletics", "insight", "investigation", "nature", "perception", "stealth", "survival"],
    armor: { light: true, medium: true, heavy: false, shields: true },
    weapons: [SIMPLE, MARTIAL],
    features: [
      { name: "Spellcasting", description: "Cast Ranger spells using Wisdom." },
      { name: "Favored Enemy", description: "Hunter's Mark is always prepared and can be cast a limited number of times without a slot." },
      { name: "Weapon Mastery", description: "Use the mastery properties of weapons you have chosen. You choose your weapons from the Weapon Mastery window, and you can change one choice after a Long Rest." },
    ],
  },
  rogue: {
    skillCount: 4,
    skillChoices: ["acrobatics", "athletics", "deception", "insight", "intimidation", "investigation", "perception", "persuasion", "sleightOfHand", "stealth"],
    armor: { light: true, medium: false, heavy: false, shields: false },
    weapons: [SIMPLE, "Martial weapons with the Finesse or Light property"],
    features: [
      { name: "Expertise", description: "Double your proficiency bonus for two chosen skills. (Choice comes in a later phase.)" },
      { name: "Sneak Attack", description: "Extra damage once per turn when you hit with advantage or an ally is next to the target." },
      { name: "Thieves' Cant", description: "You know the secret language of rogues." },
      { name: "Weapon Mastery", description: "Use the mastery properties of weapons you have chosen. You choose your weapons from the Weapon Mastery window, and you can change one choice after a Long Rest." },
    ],
  },
  sorcerer: {
    skillCount: 2,
    skillChoices: ["arcana", "deception", "insight", "intimidation", "persuasion", "religion"],
    armor: { light: false, medium: false, heavy: false, shields: false },
    weapons: [SIMPLE],
    features: [
      { name: "Spellcasting", description: "Cast Sorcerer spells using Charisma." },
      { name: "Innate Sorcery", description: "Briefly heighten your magic for stronger spells." },
    ],
  },
  warlock: {
    skillCount: 2,
    skillChoices: ["arcana", "deception", "history", "intimidation", "investigation", "nature", "religion"],
    armor: { light: true, medium: false, heavy: false, shields: false },
    weapons: [SIMPLE],
    features: [
      { name: "Eldritch Invocations", description: "Choose magical customizations. (Choices come in a later phase.)" },
      { name: "Pact Magic", description: "Cast Warlock spells using Charisma with slots that return on a Short or Long Rest." },
    ],
  },
  wizard: {
    skillCount: 2,
    skillChoices: ["arcana", "history", "insight", "investigation", "medicine", "nature", "religion"],
    armor: { light: false, medium: false, heavy: false, shields: false },
    weapons: [SIMPLE],
    features: [
      { name: "Spellcasting", description: "Cast Wizard spells using Intelligence from a spellbook." },
      { name: "Ritual Adept", description: "Cast Wizard spells with the Ritual tag from your spellbook without preparing them." },
      { name: "Arcane Recovery", description: "Recover some spell slots after a Short Rest." },
    ],
  },
};

/** Spell slots a character has at level 1, by caster type. */
const LEVEL1_SLOTS: Record<CasterType, number> = {
  none: 0,
  full: 2,
  half: 2,
  pact: 1,
};

/** Tools offered for the Skilled feat (SRD tools). */
export const SKILLED_TOOLS = [
  "Alchemist's Supplies", "Brewer's Supplies", "Calligrapher's Supplies", "Carpenter's Tools",
  "Cartographer's Tools", "Cobbler's Tools", "Cook's Utensils", "Glassblower's Tools", "Jeweler's Tools",
  "Leatherworker's Tools", "Mason's Tools", "Painter's Supplies", "Potter's Tools", "Smith's Tools",
  "Tinker's Tools", "Weaver's Tools", "Woodcarver's Tools", "Disguise Kit", "Forgery Kit", "Herbalism Kit",
  "Navigator's Tools", "Poisoner's Kit", "Thieves' Tools",
];

const FEAT_DESCRIPTIONS: Record<string, string> = {
  Alert:
    "Initiative Proficiency: when you roll Initiative, you can add your Proficiency Bonus to the roll. Initiative Swap: right after you roll Initiative, you can swap your Initiative with a willing ally in the same combat (neither of you can be Incapacitated).",
  "Savage Attacker":
    "Once per turn when you hit a target with a weapon, you can roll the weapon's damage dice twice and use either roll.",
  Skilled: "You gain proficiency in any combination of three skills or tools of your choice.",
};

export function featDescription(name: string): string {
  if (name.startsWith("Magic Initiate")) {
    const list = name.includes("Cleric")
      ? "Cleric"
      : name.includes("Wizard")
        ? "Wizard"
        : "Cleric, Druid, or Wizard";
    return `Two Cantrips: you learn two cantrips of your choice from the ${list} spell list. Level 1 Spell: you choose a level 1 spell from the same list. You always have it prepared, and you can cast it once per Long Rest without a spell slot (or with a spell slot). Your spellcasting ability for these spells is Intelligence, Wisdom, or Charisma, chosen when you take the feat. (Your spell choices come in a later phase.)`;
  }
  return (
    FEAT_DESCRIPTIONS[name] ??
    [...ASI_ORIGIN_FEATS, ...FIGHTING_STYLES].find((f) => f.name === name)?.description ??
    ""
  );
}

/* ------------------------------------------------------------------ */
/* Skill and score helpers                                             */
/* ------------------------------------------------------------------ */

function isSkill(k: SkillKey | null): k is SkillKey {
  return k !== null;
}

/** Skills chosen by the player (species and class), not yet counting the background. */
export function chosenSkills(s: WizardState): SkillKey[] {
  const skilled = s.versatileFeat === "Skilled" ? s.skilledSkills : [];
  const hybrid = s.speciesId === "hybrid" ? hybridSkills(s) : [];
  return [s.keenSensesSkill, s.skillfulSkill, ...hybrid, ...skilled, ...s.classSkills].filter(isSkill);
}

export function backgroundSkills(s: WizardState): SkillKey[] {
  return s.backgroundId ? [...BACKGROUNDS[s.backgroundId].skillProficiencies] : [];
}

/** Skills the player picked that the background also grants (a replacement is needed for each). */
export function overlappingSkills(s: WizardState): SkillKey[] {
  const bg = backgroundSkills(s);
  return chosenSkills(s).filter((k) => bg.includes(k));
}

export function baseProficientSkills(s: WizardState): SkillKey[] {
  return Array.from(new Set<SkillKey>([...backgroundSkills(s), ...chosenSkills(s)]));
}

export function proficientSkills(s: WizardState): SkillKey[] {
  return Array.from(new Set<SkillKey>([...baseProficientSkills(s), ...s.replacementSkills]));
}

/** Removes choices that are no longer allowed after something upstream changed. */
export function sanitize(s: WizardState): WizardState {
  const next: WizardState = { ...s };
  // Skilled feat picks: only with the Skilled feat, no repeats of the species skill, three picks in all
  if (next.speciesId === "hybrid") {
    // Keep only choices that belong to a picked trait, and drop Versatile's feat if the trait is gone
    const ids = next.hybridTraits;
    next.hybridChoices = Object.fromEntries(
      Object.entries(next.hybridChoices).filter(([k]) => ids.includes(k.split(":")[0])),
    );
    if (!ids.includes("versatile")) next.versatileFeat = null;
  }
  if (next.versatileFeat !== "Skilled") {
    next.skilledSkills = [];
    next.skilledTools = [];
  } else {
    next.skilledSkills = next.skilledSkills
      .filter((k) => k !== next.skillfulSkill && k !== next.keenSensesSkill && !(next.speciesId === "hybrid" && hybridSkills(next).includes(k)))
      .slice(0, 3);
    next.skilledTools = next.skilledTools.slice(0, 3 - next.skilledSkills.length);
  }
  const hybridSk = next.speciesId === "hybrid" ? hybridSkills(next) : [];
  const speciesSkills = [next.keenSensesSkill, next.skillfulSkill, ...hybridSk, ...next.skilledSkills].filter(isSkill);

  if (next.classId) {
    const extra = CLASS_EXTRA[next.classId];
    next.classSkills = next.classSkills
      .filter((k) => extra.skillChoices.includes(k) && !speciesSkills.includes(k))
      .slice(0, extra.skillCount);
  } else {
    next.classSkills = [];
  }

  // Spell picks must belong to the chosen class
  if (next.classId && CLASSES[next.classId].caster !== "none") {
    const plan = spellPlan(next.classId, 1);
    next.cantrips = next.cantrips.slice(0, plan.cantrips);
    next.spells = next.spells.slice(0, next.classId === "wizard" ? plan.spellbook : plan.prepared);
    next.prepared = next.classId === "wizard" ? next.prepared.filter((n) => next.spells.includes(n)).slice(0, plan.prepared) : [];
  } else {
    next.cantrips = [];
    next.spells = [];
    next.prepared = [];
  }

  // Magic Initiate picks only while that feat is in play, and only from its list
  const needs = miNeeds(next);
  for (const key of ["miBg", "miVer"] as const) {
    const need = needs.find((n) => n.key === key);
    const d = next[key] ?? EMPTY_MI;
    if (!need) {
      if (d !== EMPTY_MI && (d.list || d.ability || d.cantrips.length || d.spell)) next[key] = EMPTY_MI;
    } else if (need.fixed && d.list !== need.fixed) {
      next[key] = { ...d, list: need.fixed, cantrips: [], spell: null };
    }
  }

  if (next.classId && !gearOptions(next.classId).some((o) => o.id === next.classEquipment)) next.classEquipment = "A";

  const base = baseProficientSkills(next);
  const needed = overlappingSkills(next).length;
  next.replacementSkills = next.replacementSkills.filter((k) => !base.includes(k)).slice(0, needed);

  return next;
}

export function finalScores(s: WizardState): Record<AbilityKey, number> {
  const result: Record<AbilityKey, number> = { ...s.scores };
  if (s.backgroundId) {
    const bg = BACKGROUNDS[s.backgroundId];
    if (s.bgBonusMode === "1-1-1") {
      for (const k of bg.abilityScores) result[k] = Math.min(20, result[k] + 1);
    } else {
      if (s.bgPlus2) result[s.bgPlus2] = Math.min(20, result[s.bgPlus2] + 2);
      if (s.bgPlus1) result[s.bgPlus1] = Math.min(20, result[s.bgPlus1] + 1);
    }
  }
  return result;
}

/** Readable species name with its lineage, such as "Wood Elf" or "Red Dragonborn". */
export function speciesLabel(speciesId: SpeciesId, optionId?: string | null): string {
  const species = SPECIES[speciesId];
  const option = species.optionGroup?.options.find((o) => o.id === optionId);
  if (!option || speciesId === "goliath") return species.name;
  if (option.name.endsWith(species.name)) return option.name;
  return `${option.name} ${species.name}`;
}

/** True when the Human Versatile feat is the same feat the background already gives. */
export function featConflict(s: WizardState): boolean {
  if (!s.backgroundId || !s.versatileFeat) return false;
  return BACKGROUNDS[s.backgroundId].originFeat === s.versatileFeat;
}

/* ------------------------------------------------------------------ */
/* Step validation                                                     */
/* ------------------------------------------------------------------ */

export function isStepValid(step: StepId, s: WizardState): boolean {
  switch (step) {
    case "gender":
      return s.gender !== null;

    case "species":
      if (s.speciesId === "hybrid") return hybridProblems(s).length === 0;
      return s.speciesId !== null;

    case "options": {
      if (!s.speciesId) return false;
      const sp = SPECIES[s.speciesId];
      if (sp.optionGroup && !s.speciesOptionId) return false;
      if (sp.sizes.length > 1 && !s.size) return false;
      if (sp.spellcastingAbilityChoices && !s.spellAbility) return false;
      if (sp.id === "elf" && !s.keenSensesSkill) return false;
      if (sp.id === "human" && (!s.skillfulSkill || !s.versatileFeat)) return false;
      if (sp.id === "human" && s.versatileFeat === "Skilled" && s.skilledSkills.length + s.skilledTools.length !== 3) {
        return false;
      }
      return true;
    }

    case "abilities":
      return isValidPointBuy(s.scores);

    case "class": {
      if (!s.classId) return false;
      if (s.classId === "fighter" && !s.fightingStyle) return false;
      return s.classSkills.length === CLASS_EXTRA[s.classId].skillCount;
    }

    case "spells": {
      if (!s.classId || !SPELLS_LOADED) return true;
      const plan = spellPlan(s.classId, 1);
      if (s.cantrips.length !== plan.cantrips) return false;
      if (s.classId === "wizard") return s.spells.length === plan.spellbook && s.prepared.length === plan.prepared;
      return s.spells.length === plan.prepared;
    }

    case "background": {
      if (!s.backgroundId) return false;
      const bg = BACKGROUNDS[s.backgroundId];
      if (s.bgBonusMode === "2-1") {
        if (!s.bgPlus2 || !s.bgPlus1 || s.bgPlus2 === s.bgPlus1) return false;
        if (!bg.abilityScores.includes(s.bgPlus2) || !bg.abilityScores.includes(s.bgPlus1)) return false;
      }
      if (s.backgroundId === "soldier" && !s.gamingSet) return false;
      if (s.replacementSkills.length !== overlappingSkills(s).length) return false;
      if (featConflict(s)) return false;
      return true;
    }

    case "initiate":
      return miNeeds(s).every((n) => {
        const d = s[n.key] ?? EMPTY_MI;
        return Boolean((n.fixed ?? d.list) && d.ability && d.cantrips.length === 2 && d.spell);
      });

    case "backstory":
      return s.name.trim().length > 0 && s.alignment.length > 0;

    case "appearance":
    case "sheet":
    case "confirm":
      return true;
  }
}

/* ------------------------------------------------------------------ */
/* Sheet calculation                                                   */
/* ------------------------------------------------------------------ */

/** Builds the full level 1 sheet. Returns null if required choices are missing. */
export function buildCharacterSheet(s: WizardState): SavedSheet | null {
  if (!s.speciesId || !s.classId || !s.backgroundId || !s.gender) return null;

  const species = SPECIES[s.speciesId];
  const cls = CLASSES[s.classId];
  const extra = CLASS_EXTRA[s.classId];
  const bg = BACKGROUNDS[s.backgroundId];
  const option = species.optionGroup?.options.find((o) => o.id === s.speciesOptionId);

  const level = 1;
  const pb = proficiencyBonus(level);
  const scores = finalScores(s);

  // Abilities and saving throws
  const abilities = {} as Record<AbilityKey, AbilityEntry>;
  for (const k of ABILITY_KEYS) {
    const mod = abilityModifier(scores[k]);
    const saveProficient = cls.savingThrows.includes(k);
    abilities[k] = {
      score: scores[k],
      modifier: mod,
      saveProficient,
      saveBonus: mod + (saveProficient ? pb : 0),
    };
  }

  // Skills
  const proficient = new Set<SkillKey>(proficientSkills(s));
  const skills = {} as Record<SkillKey, SkillEntry>;
  const mutantPenalty = s.speciesId === "hybrid" && hasMutantLook(s.hybridTraits) ? MUTANT_PENALTY : 0;
  for (const k of SKILL_KEYS) {
    const isProf = proficient.has(k);
    skills[k] = {
      proficient: isProf,
      expertise: false,
      bonus:
        abilityModifier(scores[SKILLS[k].ability]) +
        (isProf ? pb : 0) -
        (MUTANT_SKILLS.includes(k) ? mutantPenalty : 0),
    };
  }

  // Feats
  const feats: FeatureEntry[] = [
    { name: bg.originFeat, description: featDescription(bg.originFeat), source: `${bg.name} background` },
  ];
  if (s.versatileFeat) {
    const picks = [...s.skilledSkills.map((k) => SKILLS[k].name), ...s.skilledTools];
    feats.push({
      name: s.versatileFeat,
      description:
        s.versatileFeat === "Skilled" && picks.length > 0
          ? `${featDescription(s.versatileFeat)} Chosen: ${picks.join(", ")}.`
          : featDescription(s.versatileFeat),
      source: s.speciesId === "hybrid" ? "Monster Hybrid (Versatile)" : "Human (Versatile)",
    });
  }
  const style = s.classId === "fighter" ? FIGHTING_STYLES.find((f) => f.name === s.fightingStyle) : undefined;
  if (style) {
    feats.push({ name: style.name, description: style.description, source: "Fighter (Fighting Style)" });
  }
  const hasAlert = feats.some((f) => f.name === "Alert");

  // Combat numbers
  const dexMod = abilities.dex.modifier;
  const conMod = abilities.con.modifier;
  const strMod = abilities.str.modifier;
  const isHybrid = species.id === "hybrid";
  const hy = new Set(isHybrid ? s.hybridTraits : []);
  const hybridBuild = { hybridTraits: s.hybridTraits, hybridChoices: s.hybridChoices };
  const hpMax = cls.hitDie + conMod + (species.id === "dwarf" || hy.has("toughness") ? 1 : 0);
  const speed = (option?.speed ?? species.speed) + (hy.has("long-stride") ? 10 : 0) + (hy.has("towering-build") ? 5 : 0);
  const darkvision = hy.has("night-eyes") ? (hy.has("night-eyes+") ? 120 : 60) : (option?.darkvision ?? species.darkvision);
  const otherSpeeds: Record<string, number> = {};
  if (hy.has("wings")) otherSpeeds.fly = 50;
  if (hy.has("wall-crawler")) otherSpeeds.climb = speed;
  if (hy.has("swimmer")) otherSpeeds.swim = speed;

  const senses: string[] = darkvision ? [`Darkvision ${darkvision} ft`] : [];
  const resistances: string[] = [...(option?.resistances ?? [])];
  if (species.id === "dwarf") resistances.push("Poison");
  if (hy.has("venom-blood")) resistances.push("Poison");
  if (hy.has("elemental-skin")) {
    for (const t of choiceOf(hybridBuild, "elemental-skin", "type")) resistances.push(t.charAt(0).toUpperCase() + t.slice(1));
  }
  if (hy.has("celestial-ward")) resistances.push("Necrotic", "Radiant");

  // Species traits (level 1 only), with the chosen option shown on its trait
  const speciesTraits: FeatureEntry[] = species.traits
    .filter((t) => (t.level ?? 1) <= level)
    .map((t) => ({
      name: t.name,
      description:
        option && species.optionGroup?.traitName === t.name
          ? `${option.name}: ${option.description}`
          : t.description,
      source: species.name,
    }));

  if (isHybrid) {
    if (hasMutantLook(s.hybridTraits)) {
      speciesTraits.push({ name: "Mutant Look (drawback)", description: MUTANT_LOOK_TEXT, source: "Monster Hybrid" });
    }
    for (const id of s.hybridTraits) {
      if (id.endsWith("+")) continue;
      const entry = hybridSheetEntry(hybridBuild, id);
      if (entry) speciesTraits.push({ name: entry.name, description: entry.description, source: "Monster Hybrid" });
    }
  }

  // Class features
  const classFeatures: FeatureEntry[] = extra.features.map((f) => ({
    ...f,
    description:
      f.name === "Fighting Style" && style
        ? `You have the ${style.name} Fighting Style feat (see Feats).`
        : f.description,
    source: cls.name,
  }));

  // Equipment and coins
  const gamingLabel = s.gamingSet ? `${s.gamingSet} (Gaming Set)` : "Gaming Set";
  const bgEquipment: EquipmentItem[] =
    s.equipmentChoice === "A"
      ? bg.equipmentA.items.map((name) => ({
          name: name.startsWith("Gaming Set") ? gamingLabel : name,
          quantity: 1,
        }))
      : [];
  const classGear = gearOption(s.classId, s.classEquipment);
  const equipment: EquipmentItem[] = [...toEquipment(classGear.items), ...bgEquipment];
  const gp = (s.equipmentChoice === "A" ? bg.equipmentA.gp : bg.equipmentBGp) + classGear.gp;
  let armorClass = computeArmorClass(
    equipment,
    dexMod,
    extra.unarmoredDefense ? abilities[extra.unarmoredDefense].modifier : undefined,
  );
  // Natural Plating: Armor Class starts at 13 instead of 10, and everything else (armor, shield, Dexterity,
  // Wisdom for monks, rings) adds on as normal, which comes to +3 on top of the usual number.
  if (hy.has("natural-plating")) armorClass += 3;

  // Tools
  const toolProficiencies = [s.backgroundId === "soldier" ? gamingLabel : bg.toolProficiency];
  for (const t of s.versatileFeat === "Skilled" ? s.skilledTools : []) {
    if (!toolProficiencies.some((x) => x.toLowerCase() === t.toLowerCase())) toolProficiencies.push(t);
  }

  for (const i of hy.has("merry-heart") ? choiceOf(hybridBuild, "merry-heart", "instrument") : []) {
    if (!toolProficiencies.some((x) => x.toLowerCase() === i.toLowerCase())) toolProficiencies.push(i);
  }

  // Spells from the species
  const speciesSpells: SpellEntry[] = [];
  for (const name of option?.cantrips ?? []) {
    speciesSpells.push({ level: 0, name, notes: `From ${species.name}` });
  }
  if (species.id === "tiefling") {
    speciesSpells.push({ level: 0, name: "Thaumaturgy", notes: "From Tiefling (Otherworldly Presence)" });
  }
  if (hy.has("inner-magic")) {
    for (const c of choiceOf(hybridBuild, "inner-magic", "cantrip")) {
      speciesSpells.push({ level: 0, name: c, notes: "From Inner Magic (Monster Hybrid)" });
    }
  }
  if (option?.id === "forest-gnome") {
    speciesSpells.push({
      level: 1,
      name: "Speak with Animals",
      prepared: true,
      notes: "From Forest Gnome; free casts equal to your Proficiency Bonus per Long Rest",
    });
  }

  // Spells chosen for the class
  const classSpells: SpellEntry[] =
    cls.caster !== "none" ? makeSpellEntries(s.classId!, s.cantrips, s.spells, s.prepared) : [];

  // Spellcasting section only for casters (class or species spells)
  const classCasts = cls.caster !== "none";
  let spellcasting: SpellcastingSection | undefined;
  if (classCasts || speciesSpells.length > 0) {
    const ability: AbilityKey = classCasts
      ? (cls.spellcastingAbility ?? "int")
      : ((hy.has("inner-magic") ? (choiceOf(hybridBuild, "inner-magic", "ability")[0] as AbilityKey | undefined) : undefined) ?? s.spellAbility ?? "int");
    const mod = abilities[ability].modifier;
    const slots = {} as SpellcastingSection["slots"];
    const levels: SpellLevel[] = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    for (const l of levels) {
      slots[l] = { total: l === 1 && classCasts ? LEVEL1_SLOTS[cls.caster] : 0, expended: 0 };
    }
    spellcasting = {
      ability,
      modifier: mod,
      saveDC: 8 + pb + mod,
      attackBonus: pb + mod,
      slots,
      spells: [...classSpells, ...speciesSpells],
    };
  }

  const sheet: CharacterSheet = {
    id: "",
    name: s.name.trim(),
    classId: s.classId,
    level,
    xp: 0,
    speciesId: s.speciesId,
    speciesOptionId: s.speciesOptionId ?? undefined,
    ...(isHybrid ? { hybridTraits: s.hybridTraits, hybridChoices: s.hybridChoices } : {}),
    size: hy.has("towering-build") ? "Large" : (s.size ?? species.sizes[0]),
    creatureType: "Humanoid",
    backgroundId: s.backgroundId,
    alignment:
      s.alignment === ALIGNMENT_UNDECIDED
        ? "Undetermined (shaped by my actions)"
        : s.alignment.trim() || "Unaligned",
    languages: ["Common"],

    heroicInspiration: species.id === "human" || hy.has("resourceful"),
    proficiencyBonus: pb,
    abilities,
    skills,
    passivePerception: 10 + skills.perception.bonus,
    passiveInsight: 10 + skills.insight.bonus,
    passiveInvestigation: 10 + skills.investigation.bonus,

    armorClass,
    shieldEquipped: hasShield(equipment),
    startingGearGranted: true,
    initiative: dexMod + (hasAlert ? pb : 0) + (hy.has("quick-reflexes") ? pb : 0),
    speed,
    ...(Object.keys(otherSpeeds).length > 0 ? { otherSpeeds } : {}),
    senses,
    resistances,
    hitPoints: { max: hpMax, current: hpMax, temporary: 0 },
    hitDice: [{ die: cls.hitDie, total: 1, spent: 0 }],
    deathSaves: { successes: 0, failures: 0 },
    exhaustionLevel: 0,
    conditions: [],
    attacks: [
      ...attacksFor(equipment, strMod, dexMod, pb),
      hy.has("natural-weapon")
        ? (() => {
            const type = choiceOf(hybridBuild, "natural-weapon", "type")[0] ?? "claws";
            const m = Math.max(strMod, dexMod);
            return {
              name: `Natural Weapon (${type})`,
              attackBonusOrSaveDC: `${m + pb >= 0 ? "+" : ""}${m + pb}`,
              damage: `${naturalWeaponDie(level)}${m === 0 ? "" : m > 0 ? `+${m}` : `${m}`}`,
              damageType: weaponDamageType(type),
            };
          })()
        : {
            name: "Unarmed Strike",
            attackBonusOrSaveDC: `${strMod + pb >= 0 ? "+" : ""}${strMod + pb}`,
            damage: `${Math.max(1, 1 + strMod)}`,
            damageType: "Bludgeoning",
          },
    ],
    weaponMasteries: [],

    classFeatures,
    speciesTraits,
    feats,
    armorTraining: { ...extra.armor },
    weaponProficiencies: extra.weapons,
    toolProficiencies,

    equipment,
    attunedItems: [],
    coins: { cp: 0, sp: 0, ep: 0, gp, pp: 0 },

    appearance: s.appearance.trim(),
    backstoryAndPersonality: s.backstory.trim(),

    spellcasting,
  };

  let finished: CharacterSheet = sheet;
  for (const n of miNeeds(s)) {
    const d = s[n.key] ?? EMPTY_MI;
    const list = n.fixed ?? d.list;
    const pick: Partial<MiPick> = { list: list ?? undefined, ability: d.ability ?? undefined, cantrips: d.cantrips, spell: d.spell ?? undefined };
    if (miIsComplete(pick)) finished = applyMagicInitiate(finished, n.feat, pick);
  }

  return { ...finished, gender: s.gender };
}
