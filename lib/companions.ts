/**
 * lib/companions.ts
 *
 * Party members (companions) who join the player's character. The game builds their sheets with the same
 * rules as the player's character: a class-appropriate level 1 sheet, then level-ups to the wanted level.
 * Nothing here talks to the AI; the AI only supplies the concept (name, class, species, temperament).
 */

import {
  BACKGROUNDS,
  CLASSES,
  SPECIES,
  SPECIES_IDS,
  BACKGROUND_IDS,
  CLASS_IDS,
  type AbilityKey,
  type BackgroundId,
  type ClassId,
  type SkillKey,
  type SpeciesId,
} from "@/lib/srd-data";
import {
  ALIGNMENTS,
  CLASS_EXTRA,
  GAMING_SETS,
  SKILL_KEYS,
  buildCharacterSheet,
  featConflict,
  initialState,
  isStepValid,
  overlappingSkills,
  sanitize,
  stepsFor,
  baseProficientSkills,
  type Gender,
  type WizardState,
} from "@/lib/character-builder";
import type { Companion, HeldGear, PlaySheet } from "@/lib/campaign";
import { computeArmorClass } from "@/lib/class-gear";
import { FIGHTING_STYLES } from "@/lib/feats";
import { customSubclassesFor } from "@/lib/custom-subclasses";
import {
  applyLevelUp,
  asiFeatOptions,
  epicBoonOptions,
  fightingStyleOptions,
  getClassLevels,
  knownClassSpells,
  levelUpSpellNeeds,
  planLevelUp,
  xpForLevel,
  type LevelUpChoice,
} from "@/lib/leveling";
import { SPELLS_LOADED, spellsForClass } from "@/lib/srd-spells";
import { spellPlan } from "@/lib/spellcasting";

/** Ability priorities by class: the first gets the highest score. */
const PRIORITY: Record<ClassId, AbilityKey[]> = {
  barbarian: ["str", "con", "dex", "wis", "cha", "int"],
  bard: ["cha", "dex", "con", "wis", "int", "str"],
  cleric: ["wis", "con", "str", "cha", "dex", "int"],
  druid: ["wis", "con", "dex", "int", "cha", "str"],
  fighter: ["str", "con", "dex", "wis", "cha", "int"],
  monk: ["dex", "wis", "con", "str", "cha", "int"],
  paladin: ["str", "cha", "con", "wis", "dex", "int"],
  ranger: ["dex", "wis", "con", "str", "int", "cha"],
  rogue: ["dex", "int", "con", "cha", "wis", "str"],
  sorcerer: ["cha", "con", "dex", "wis", "int", "str"],
  warlock: ["cha", "con", "dex", "wis", "int", "str"],
  wizard: ["int", "con", "dex", "wis", "cha", "str"],
};

/** Point Buy (27 points): 15, 14, 13, 12, 10, 8. */
const SCORE_LADDER = [15, 14, 13, 12, 10, 8];

const DEFAULT_BACKGROUND: Record<ClassId, BackgroundId> = {
  barbarian: "soldier",
  bard: "criminal",
  cleric: "acolyte",
  druid: "acolyte",
  fighter: "soldier",
  monk: "acolyte",
  paladin: "soldier",
  ranger: "soldier",
  rogue: "criminal",
  sorcerer: "sage",
  warlock: "criminal",
  wizard: "sage",
};

const CANTRIP_PREF = [
  "Sacred Flame", "Guidance", "Fire Bolt", "Eldritch Blast", "Vicious Mockery", "Mage Hand", "Minor Illusion",
  "Light", "Druidcraft", "Produce Flame", "Thaumaturgy", "Prestidigitation", "Shocking Grasp", "Ray of Frost",
  "Resistance", "Shillelagh", "Poison Spray", "Message", "Mending",
];
const SPELL_PREF = [
  "Cure Wounds", "Bless", "Healing Word", "Shield", "Magic Missile", "Sleep", "Guiding Bolt", "Thunderwave",
  "Burning Hands", "Detect Magic", "Faerie Fire", "Hex", "Command", "Entangle", "Hunter's Mark", "Charm Person",
  "Mage Armor", "Sanctuary", "Fireball", "Counterspell", "Haste", "Revivify", "Spirit Guardians", "Dispel Magic",
  "Hold Person", "Misty Step", "Scorching Ray", "Lightning Bolt", "Fly", "Greater Restoration", "Heal",
];

function pickNames(options: { name: string }[], count: number, preferred: string[]): string[] {
  const names = options.map((o) => o.name);
  const first = preferred.filter((p) => names.includes(p));
  const rest = names.filter((n) => !first.includes(n)).sort();
  return [...first, ...rest].slice(0, count);
}

export interface CompanionSpec {
  name: string;
  classId: ClassId;
  speciesId: SpeciesId;
  backgroundId?: BackgroundId;
  gender: Gender;
  /** Character level, 1 to the player's level. */
  level: number;
  alignment?: string;
  backstory: string;
  appearance: string;
  temperament: string;
  /** True for someone recruited out of captivity: they arrive without their gear. */
  gearTaken?: boolean;
  /** Where the story says their gear is (shown to the player and kept for when they recover it). */
  gearWhere?: string;
}

export function isClassId(v: unknown): v is ClassId {
  return typeof v === "string" && (CLASS_IDS as readonly string[]).includes(v);
}
export function isSpeciesId(v: unknown): v is SpeciesId {
  return typeof v === "string" && v !== "hybrid" && (SPECIES_IDS as readonly string[]).includes(v);
}
export function isBackgroundId(v: unknown): v is BackgroundId {
  return typeof v === "string" && (BACKGROUND_IDS as readonly string[]).includes(v);
}

/** Chooses every creation option for a companion, class-appropriate and legal under the creation rules. */
export function autoWizardState(spec: CompanionSpec): WizardState | null {
  const classId = spec.classId;
  const speciesId = spec.speciesId;
  const species = SPECIES[speciesId];
  const backgroundId = spec.backgroundId ?? DEFAULT_BACKGROUND[classId];
  const bg = BACKGROUNDS[backgroundId];
  const extra = CLASS_EXTRA[classId];

  const scores = {} as Record<AbilityKey, number>;
  PRIORITY[classId].forEach((k, i) => (scores[k] = SCORE_LADDER[i]));

  // Background bonus: +2 and +1 to the background's abilities that the class values most
  const bgAbilities = [...bg.abilityScores].sort((a, b) => PRIORITY[classId].indexOf(a) - PRIORITY[classId].indexOf(b));

  let s: WizardState = {
    ...initialState,
    gender: spec.gender,
    speciesId,
    speciesOptionId: species.optionGroup?.options[0]?.id ?? null,
    size: species.sizes[0] ?? null,
    spellAbility: species.spellcastingAbilityChoices
      ? species.spellcastingAbilityChoices.includes(CLASSES[classId].spellcastingAbility ?? "int")
        ? (CLASSES[classId].spellcastingAbility ?? species.spellcastingAbilityChoices[0])
        : species.spellcastingAbilityChoices[0]
      : null,
    scores,
    classId,
    backgroundId,
    bgBonusMode: "2-1",
    bgPlus2: bgAbilities[0],
    bgPlus1: bgAbilities[1],
    gamingSet: backgroundId === "soldier" ? GAMING_SETS[0] : null,
    equipmentChoice: "A",
    classEquipment: "A",
    name: spec.name,
    alignment: ALIGNMENTS.includes(spec.alignment ?? "") ? (spec.alignment as string) : "Neutral Good",
    backstory: spec.backstory,
    appearance: spec.appearance,
  };

  // Skills: species picks and class picks avoid the background's skills
  const bgSkills: SkillKey[] = [...bg.skillProficiencies];
  const free = (list: SkillKey[], taken: SkillKey[]) => list.filter((k) => !taken.includes(k));
  const taken: SkillKey[] = [...bgSkills];
  if (speciesId === "elf") {
    s.keenSensesSkill = (["perception", "insight", "survival"] as SkillKey[]).find((k) => !taken.includes(k)) ?? "perception";
    taken.push(s.keenSensesSkill);
  }
  if (speciesId === "human") {
    s.skillfulSkill = free(["perception", "insight", "athletics", "stealth", "persuasion", ...SKILL_KEYS], taken)[0] ?? "perception";
    taken.push(s.skillfulSkill);
    s.versatileFeat = bg.originFeat === "Alert" ? "Savage Attacker" : "Alert";
  }
  s.classSkills = free(extra.skillChoices, taken).slice(0, extra.skillCount);
  if (classId === "fighter") s.fightingStyle = FIGHTING_STYLES[0].name;

  // Level 1 spells
  if (CLASSES[classId].caster !== "none" && SPELLS_LOADED) {
    const plan = spellPlan(classId, 1);
    s.cantrips = pickNames(spellsForClass(classId, 0, 0), plan.cantrips, CANTRIP_PREF);
    const pool = spellsForClass(classId, 1, 1);
    if (classId === "wizard") {
      s.spells = pickNames(pool, plan.spellbook, SPELL_PREF);
      s.prepared = s.spells.slice(0, plan.prepared);
    } else {
      s.spells = pickNames(pool, plan.prepared, SPELL_PREF);
      s.prepared = [];
    }
  }

  s = sanitize(s);
  // Replacement skills for any overlap with the background
  const need = overlappingSkills(s).length;
  if (need > 0) {
    const have = baseProficientSkills(s);
    s.replacementSkills = SKILL_KEYS.filter((k) => !have.includes(k)).slice(0, need);
  }
  if (featConflict(s)) return null;
  for (const step of stepsFor(s.speciesId, s.classId)) {
    if (!isStepValid(step, s)) return null;
  }
  return s;
}

/** Wishes for how a companion grows. Anything invalid is ignored, so the game always has a legal fallback. */
export interface ProgressionPrefs {
  abilityPriority?: AbilityKey[];
  /** Feats to take instead of an Ability Score Improvement, in order. */
  feats?: string[];
  subclass?: string;
  fightingStyle?: string;
  epicBoon?: string;
  /** Favourite spells and cantrips; chosen first when available. */
  spells?: string[];
}

/** Picks a legal level-up for a companion. `prefs` bias the choices; the result is always a rule-legal choice. */
export function autoLevelChoice(sheet: PlaySheet, classId: ClassId, prefs?: ProgressionPrefs): LevelUpChoice {
  const plan = planLevelUp(sheet, classId);
  const order: AbilityKey[] = [
    ...(prefs?.abilityPriority ?? []).filter((k, i, a) => PRIORITY[classId].includes(k) && a.indexOf(k) === i),
    ...PRIORITY[classId],
  ].filter((k, i, a) => a.indexOf(k) === i);
  const choice: LevelUpChoice = { classId, hpMethod: "fixed" };

  if (plan.needsAsi) {
    const feats = asiFeatOptions(sheet);
    const wanted = (prefs?.feats ?? [])
      .map((name) => feats.find((f) => f.name === name && f.available && f.name !== "Skilled"))
      .find(Boolean);
    if (wanted) {
      if (wanted.name === "Grappler") {
        const ability: AbilityKey = sheet.abilities.str.score < 20 ? "str" : "dex";
        choice.asiFeat = { name: wanted.name, ability };
      } else {
        choice.asiFeat = { name: wanted.name };
      }
    } else {
      const open = order.filter((k) => sheet.abilities[k].score < 20);
      const asi: Partial<Record<AbilityKey, number>> = {};
      const a = open[0];
      if (a) {
        if (sheet.abilities[a].score <= 18) asi[a] = 2;
        else {
          asi[a] = 1;
          const b = open[1];
          if (b) asi[b] = 1;
        }
      }
      if (Object.values(asi).reduce((x, y) => x + (y ?? 0), 0) === 2) {
        choice.asi = asi;
      } else {
        const feat = feats.find((f) => f.available && f.name !== "Skilled" && f.name !== "Grappler");
        if (feat) choice.asiFeat = { name: feat.name };
      }
    }
  }
  if (plan.subclassGained) {
    const valid = [CLASSES[classId].srdSubclass, ...customSubclassesFor(classId).map((c) => c.name)];
    choice.subclass = prefs?.subclass && valid.includes(prefs.subclass) ? prefs.subclass : CLASSES[classId].srdSubclass;
  }
  if (plan.fightingStyle) {
    const plain = fightingStyleOptions(sheet, classId).filter((o) => !o.warrior);
    const style = plain.find((o) => o.name === prefs?.fightingStyle) ?? plain[0];
    if (style) choice.fightingStyle = { name: style.name };
  }
  if (plan.epicBoon) {
    const boons = epicBoonOptions(sheet).filter(
      (b) => b.available && b.abilities.some((k) => sheet.abilities[k].score < 30),
    );
    const boon = boons.find((b) => b.name === prefs?.epicBoon) ?? boons[0];
    if (boon) {
      const ability =
        order.find((k) => boon.abilities.includes(k) && sheet.abilities[k].score < 30) ??
        boon.abilities.find((k) => sheet.abilities[k].score < 30)!;
      choice.epicBoon = { name: boon.name, ability };
    }
  }

  if (CLASSES[classId].caster !== "none" && SPELLS_LOADED) {
    const needs = levelUpSpellNeeds(sheet, classId);
    const known = knownClassSpells(sheet, classId).map((sp) => sp.name.toLowerCase());
    const fresh = (min: number, max: number) =>
      spellsForClass(classId, min, max).filter((sp) => !known.includes(sp.name.toLowerCase()));
    const favourites = prefs?.spells ?? [];
    const cantrips = pickNames(fresh(0, 0), needs.cantrips, [...favourites, ...CANTRIP_PREF]);
    const spells = pickNames(fresh(1, needs.maxSpellLevel), needs.spells, [...favourites, ...SPELL_PREF]);
    let prepared: string[] = [];
    if (needs.isWizard && needs.prepared > 0) {
      const unprepared = [
        ...knownClassSpells(sheet, classId).filter((sp) => sp.level > 0 && !sp.prepared).map((sp) => sp.name),
        ...spells,
      ];
      prepared = unprepared.slice(0, needs.prepared);
    }
    choice.spells = { cantrips, spells, prepared };
  }
  return choice;
}

/** Levels a companion up to `target`, one level at a time, using the preferences when they are legal. */
export function levelCompanionTo(
  sheet: PlaySheet,
  target: number,
  prefs?: ProgressionPrefs,
): { sheet: PlaySheet; summary: string[] } {
  let cur = sheet;
  const summary: string[] = [];
  const goal = Math.max(1, Math.min(20, Math.trunc(target)));
  while (cur.level < goal) {
    // applyLevelUp requires enough XP for the next level
    const ready: PlaySheet = { ...cur, xp: Math.max(cur.xp, xpForLevel(cur.level + 1) ?? cur.xp) };
    const classId = getClassLevels(ready)[0].classId;
    let result;
    try {
      result = applyLevelUp(ready, autoLevelChoice(ready, classId, prefs));
    } catch {
      result = applyLevelUp(ready, autoLevelChoice(ready, classId));
    }
    cur = result.sheet;
    summary.push(...result.summary);
  }
  return { sheet: cur, summary };
}

/** A Rogue's Expertise: the two best of their trained skills for scouting and sneaking are doubled. */
function withRogueExpertise(sheet: PlaySheet): PlaySheet {
  if (sheet.classId !== "rogue") return sheet;
  if (Object.values(sheet.skills).some((sk) => sk.expertise)) return sheet;
  const order = ["perception", "stealth", "sleightOfHand", "investigation", "acrobatics", "insight", "deception"] as const;
  const picks = order.filter((k) => sheet.skills[k]?.proficient).slice(0, 2);
  if (picks.length === 0) return sheet;
  const skills = { ...sheet.skills };
  for (const k of picks) skills[k] = { ...skills[k], expertise: true, bonus: skills[k].bonus + sheet.proficiencyBonus };
  const names = picks.map((k) => k.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase()));
  return {
    ...sheet,
    skills,
    classFeatures: sheet.classFeatures.map((f) =>
      f.name === "Expertise" ? { ...f, description: `Double your proficiency bonus for two chosen skills: ${names.join(" and ")}.` } : f,
    ),
    passivePerception: picks.includes("perception") ? sheet.passivePerception + sheet.proficiencyBonus : sheet.passivePerception,
    passiveInvestigation: picks.includes("investigation") ? sheet.passiveInvestigation + sheet.proficiencyBonus : sheet.passiveInvestigation,
  };
}

/** Builds a companion's sheet at the wanted level. Returns null if creation fails. */
export function buildCompanion(spec: CompanionSpec, id: string): Companion | null {
  const state = autoWizardState(spec);
  if (!state) return null;
  const base = buildCharacterSheet(state);
  if (!base) return null;
  let sheet = base as PlaySheet;
  try {
    sheet = levelCompanionTo(sheet, spec.level).sheet;
  } catch {
    return null;
  }
  sheet.xp = xpForLevel(sheet.level) ?? 0;
  sheet = withRogueExpertise(sheet);
  if (spec.gearTaken) {
    const stripped = takeGear(sheet, spec.gearWhere ?? "somewhere nearby");
    return { id, sheet: stripped.sheet, temperament: spec.temperament, inParty: true, heldGear: stripped.held };
  }
  return { id, sheet, temperament: spec.temperament, inParty: true };
}

const KEEP_CLOTHES = /^(robe|clothes|common clothes|traveler's clothes|fine clothes|costume)/i;

/** Removes a companion's weapons, armor, shield, coins and kit, leaving only their clothes. Returns what was taken. */
export function takeGear(sheet: PlaySheet, where: string): { sheet: PlaySheet; held: HeldGear } {
  const held: HeldGear = {
    equipment: sheet.equipment,
    attacks: sheet.attacks,
    armorClass: sheet.armorClass,
    shieldEquipped: sheet.shieldEquipped,
    coins: sheet.coins,
    where,
  };
  const clothes = sheet.equipment.filter((e) => KEEP_CLOTHES.test(e.name.trim()));
  const unarmored =
    sheet.classId === "barbarian" ? sheet.abilities.con.modifier : sheet.classId === "monk" ? sheet.abilities.wis.modifier : undefined;
  return {
    held,
    sheet: {
      ...sheet,
      equipment: clothes.length > 0 ? clothes : [{ name: "Clothes", quantity: 1 }],
      attacks: sheet.attacks.filter((a) => a.name === "Unarmed Strike"),
      armorClass: computeArmorClass([], sheet.abilities.dex.modifier, unarmored),
      shieldEquipped: false,
      coins: { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 },
      startingGearGranted: true,
    },
  };
}

/** Gives a companion back what was taken from them. */
export function returnGear(sheet: PlaySheet, held: HeldGear): PlaySheet {
  const have = new Set(sheet.equipment.map((e) => e.name.toLowerCase()));
  const back = held.equipment.filter((e) => !have.has(e.name.toLowerCase()));
  const coins = { ...sheet.coins };
  for (const k of ["cp", "sp", "ep", "gp", "pp"] as const) coins[k] = (coins[k] ?? 0) + (held.coins?.[k] ?? 0);
  return {
    ...sheet,
    equipment: [...sheet.equipment, ...back],
    attacks: [...sheet.attacks.filter((a) => a.name === "Unarmed Strike"), ...held.attacks.filter((a) => a.name !== "Unarmed Strike")],
    armorClass: Math.max(sheet.armorClass, held.armorClass),
    shieldEquipped: held.shieldEquipped,
    coins,
  };
}
