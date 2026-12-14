/**
 * lib/hero-import.ts
 *
 * Import A Hero: a player copies a hero they already have onto a PocketQuest sheet.
 * The game builds a legal sheet from the identity choices (species, class, level, subclass),
 * then lays the player's own numbers on top, and checks the math so mistakes can be fixed or kept.
 */

import { attacksFor, computeArmorClass } from "@/lib/class-gear";
import { autoWizardState, levelCompanionTo, type CompanionSpec } from "@/lib/companions";
import { buildCharacterSheet, sanitize, SKILL_KEYS, type Gender, type SavedSheet } from "@/lib/character-builder";
import { customSubclassesFor } from "@/lib/custom-subclasses";
import { xpForLevel } from "@/lib/leveling";
import type { PlaySheet } from "@/lib/campaign";
import { findSpell, SPELLS_LOADED } from "@/lib/srd-spells";
import { spellPlan } from "@/lib/spellcasting";
import {
  ABILITY_KEYS,
  CLASSES,
  SKILLS,
  SPECIES,
  abilityModifier,
  proficiencyBonus,
  type AbilityKey,
  type BackgroundId,
  type ClassId,
  type EquipmentItem,
  type SkillKey,
  type SpeciesId,
  type SpellEntry,
} from "@/lib/srd-data";

export interface ImportInput {
  name: string;
  gender: Gender;
  speciesId: SpeciesId;
  /** Lineage, ancestry or legacy for species that have one. */
  speciesOptionId: string;
  classId: ClassId;
  subclass: string;
  level: string;
  backgroundId: BackgroundId;
  alignment: string;
  appearance: string;
  deeds: string;
  backstory: string;
  scores: Record<AbilityKey, string>;
  /** Saving throw bonuses as written on the player's sheet. Blank means "work it out for me". */
  saves: Record<AbilityKey, string>;
  skillProf: Record<SkillKey, boolean>;
  skillExpertise: Record<SkillKey, boolean>;
  skillBonus: Record<SkillKey, string>;
  profBonus: string;
  xp: string;
  maxHp: string;
  armorClass: string;
  initiative: string;
  coins: { cp: string; sp: string; ep: string; gp: string; pp: string };
  /** One item per line. "2 Torch", "Longsword (equipped)". */
  items: string;
  /** Spell names, separated by commas or lines. */
  spells: string;
}

const blankSkills = <T,>(v: T) => Object.fromEntries(SKILL_KEYS.map((k) => [k, v])) as Record<SkillKey, T>;
const blankAbilities = <T,>(v: T) => Object.fromEntries(ABILITY_KEYS.map((k) => [k, v])) as Record<AbilityKey, T>;

export const EMPTY_IMPORT: ImportInput = {
  name: "",
  gender: "Male",
  speciesId: "human",
  speciesOptionId: "",
  classId: "fighter",
  subclass: "",
  level: "1",
  backgroundId: "soldier",
  alignment: "Neutral Good",
  appearance: "",
  deeds: "",
  backstory: "",
  scores: blankAbilities("10"),
  saves: blankAbilities(""),
  skillProf: blankSkills(false),
  skillExpertise: blankSkills(false),
  skillBonus: blankSkills(""),
  profBonus: "",
  xp: "",
  maxHp: "",
  armorClass: "",
  initiative: "",
  coins: { cp: "", sp: "", ep: "", gp: "", pp: "" },
  items: "",
  spells: "",
};

/** A whole number from text such as "+5", "-1" or "12". Null when blank or not a number. */
export function whole(text: string): number | null {
  const t = text.trim().replace(/^\+/, "");
  if (!/^-?\d+$/.test(t)) return null;
  return Number(t);
}

const signed = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

export function validSubclasses(classId: ClassId): string[] {
  return [CLASSES[classId].srdSubclass, ...customSubclassesFor(classId).map((c) => c.name)];
}

/** What a hero needs filled in before the sheet can be built. Empty when ready. */
export function missingFields(i: ImportInput): string[] {
  const out: string[] = [];
  if (!i.name.trim()) out.push("a name");
  const level = whole(i.level);
  if (level === null || level < 1 || level > 20) out.push("a level from 1 to 20");
  else if (level >= 3 && !validSubclasses(i.classId).includes(i.subclass)) out.push("a subclass (every class chooses one by level 3)");
  for (const k of ABILITY_KEYS) if (whole(i.scores[k]) === null) out.push(`a ${k.toUpperCase()} score`);
  return out;
}

/** The levels at which a class gains an Ability Score Improvement, up to the given level. */
function asiCount(classId: ClassId, level: number): number {
  const levels = [4, 8, 12, 16];
  if (classId === "fighter") levels.push(6, 14);
  if (classId === "rogue") levels.push(10);
  return levels.filter((l) => l <= level).length;
}

/** The highest ability score a hero of this class and level could normally have. */
export function scoreCeiling(classId: ClassId, level: number): number {
  return Math.min(level >= 19 ? 21 : 20, 17 + 2 * asiCount(classId, level));
}

/** Average hit points for a class at a level (fixed values, as the game's Level Up uses). */
export function averageHp(classId: ClassId, level: number, conMod: number): number {
  const die = CLASSES[classId].hitDie;
  const first = die + conMod;
  const each = Math.max(1, Math.floor(die / 2) + 1 + conMod);
  return Math.max(1, first) + (level - 1) * each;
}

export interface ImportProblem {
  id: string;
  /** "fix": the numbers disagree. "note": worth a look, but may be right. */
  kind: "fix" | "note";
  message: string;
  fix?: { label: string; patch: Partial<ImportInput> };
}

/** Looks over what the player typed and lists everything that does not add up. */
export function checkImport(i: ImportInput): ImportProblem[] {
  const out: ImportProblem[] = [];
  const level = whole(i.level);
  if (level === null || level < 1 || level > 20) {
    out.push({
      id: "level",
      kind: "fix",
      message: "Level must be a whole number from 1 to 20.",
      fix: { label: "Use level 1", patch: { level: "1" } },
    });
    return out;
  }
  const pb = proficiencyBonus(level);
  const cls = CLASSES[i.classId];
  const cap = level >= 19 ? 21 : 20;
  const ceiling = scoreCeiling(i.classId, level);
  const scores = {} as Record<AbilityKey, number>;
  for (const k of ABILITY_KEYS) {
    const n = whole(i.scores[k]);
    if (n === null) return out;
    scores[k] = n;
  }

  // Ability scores
  for (const k of ABILITY_KEYS) {
    const n = scores[k];
    const name = k.toUpperCase();
    if (n < 1 || n > 30) {
      out.push({
        id: `score:${k}`,
        kind: "fix",
        message: `${name} ${n} is not possible. Scores run from 1 to 20 in normal play.`,
        fix: { label: `Use ${Math.max(8, Math.min(cap, n))}`, patch: { scores: { ...i.scores, [k]: String(Math.max(8, Math.min(cap, n))) } } },
      });
    } else if (n > cap) {
      out.push({
        id: `score:${k}`,
        kind: "fix",
        message: `${name} ${n} is above the ${cap} limit for a hero of level ${level}. Only special magic items and boons go higher, and the game tracks those separately.`,
        fix: { label: `Use ${cap}`, patch: { scores: { ...i.scores, [k]: String(cap) } } },
      });
    } else if (n > ceiling) {
      out.push({
        id: `score:${k}`,
        kind: "note",
        message: `${name} ${n} is higher than a level ${level} ${cls.name} normally reaches (${ceiling}) from a starting 15 plus a background bonus and the level-ups so far. That can be right if you rolled your scores or wear an item that raises it.`,
        fix: { label: `Use ${ceiling}`, patch: { scores: { ...i.scores, [k]: String(ceiling) } } },
      });
    }
  }
  const mods = {} as Record<AbilityKey, number>;
  for (const k of ABILITY_KEYS) mods[k] = abilityModifier(scores[k]);

  // Proficiency bonus
  const enteredPb = whole(i.profBonus);
  if (enteredPb !== null && enteredPb !== pb) {
    out.push({
      id: "pb",
      kind: "fix",
      message: `Proficiency bonus at level ${level} is ${signed(pb)}, not ${signed(enteredPb)}.`,
      fix: { label: `Use ${signed(pb)}`, patch: { profBonus: String(pb) } },
    });
  }

  // Saving throws
  for (const k of ABILITY_KEYS) {
    const text = i.saves[k];
    if (!text.trim()) continue;
    const n = whole(text);
    const proficient = cls.savingThrows.includes(k);
    const right = mods[k] + (proficient ? pb : 0);
    const name = k.toUpperCase();
    if (n === null) {
      out.push({ id: `save:${k}`, kind: "fix", message: `The ${name} saving throw is not a number.`, fix: { label: `Use ${signed(right)}`, patch: { saves: { ...i.saves, [k]: String(right) } } } });
    } else if (n !== mods[k] && n !== mods[k] + pb) {
      out.push({
        id: `save:${k}`,
        kind: "fix",
        message: `${name} saving throw ${signed(n)} does not add up. ${name} ${scores[k]} gives ${signed(mods[k])}${proficient ? `, plus ${signed(pb)} because ${cls.name}s are proficient in it` : ""}, which is ${signed(right)}.`,
        fix: { label: `Use ${signed(right)}`, patch: { saves: { ...i.saves, [k]: String(right) } } },
      });
    } else if (n !== right) {
      out.push({
        id: `save:${k}`,
        kind: "note",
        message: proficient
          ? `${name} saving throw is ${signed(n)}, but ${cls.name}s are proficient in it, so it should be ${signed(right)}.`
          : `${name} saving throw is ${signed(n)}, which counts the proficiency bonus. ${cls.name}s are not proficient in ${name} saves unless a feat such as Resilient gives it. If you have one, keep it.`,
        fix: { label: `Use ${signed(right)}`, patch: { saves: { ...i.saves, [k]: String(right) } } },
      });
    }
  }

  // Skills
  for (const k of SKILL_KEYS) {
    const text = i.skillBonus[k];
    const mod = mods[SKILLS[k].ability];
    const expected = mod + (i.skillProf[k] || i.skillExpertise[k] ? pb : 0) + (i.skillExpertise[k] ? pb : 0);
    const label = SKILLS[k].name;
    if (!text.trim()) continue;
    const n = whole(text);
    if (n === null) {
      out.push({ id: `skill:${k}`, kind: "fix", message: `${label} is not a number.`, fix: { label: `Use ${signed(expected)}`, patch: { skillBonus: { ...i.skillBonus, [k]: String(expected) } } } });
    } else if (n !== expected) {
      const reason = i.skillExpertise[k]
        ? `${SKILLS[k].ability.toUpperCase()} ${signed(mod)} plus double the proficiency bonus (${signed(pb * 2)})`
        : i.skillProf[k]
          ? `${SKILLS[k].ability.toUpperCase()} ${signed(mod)} plus the proficiency bonus (${signed(pb)})`
          : `${SKILLS[k].ability.toUpperCase()} ${signed(mod)} alone, since you are not marked proficient`;
      out.push({
        id: `skill:${k}`,
        kind: "fix",
        message: `${label} ${signed(n)} does not match. ${reason} is ${signed(expected)}.`,
        fix: { label: `Use ${signed(expected)}`, patch: { skillBonus: { ...i.skillBonus, [k]: String(expected) } } },
      });
    }
  }

  // Hit points
  const hp = whole(i.maxHp);
  if (hp !== null) {
    const die = cls.hitDie;
    const minimum = Math.max(1, die + mods.con) + (level - 1) * Math.max(1, 1 + mods.con);
    const maximum = die + mods.con + (level - 1) * (die + mods.con) + level * 2; // a little room for Tough or Dwarven Toughness
    const avg = averageHp(i.classId, level, mods.con);
    if (hp < minimum || hp > maximum) {
      out.push({
        id: "hp",
        kind: "fix",
        message: `Hit points ${hp} cannot happen for a level ${level} ${cls.name} with CON ${scores.con}. The possible range is ${Math.max(1, minimum)} to ${maximum}. The usual (average) total is ${avg}.`,
        fix: { label: `Use ${avg}`, patch: { maxHp: String(avg) } },
      });
    }
  }

  // Armor class
  const ac = whole(i.armorClass);
  if (ac !== null) {
    if (ac < 5 || ac > 29) {
      out.push({
        id: "ac",
        kind: "fix",
        message: `Armor Class ${ac} is outside what the rules allow (about 8 to 29).`,
        fix: { label: `Use ${10 + mods.dex}`, patch: { armorClass: String(10 + mods.dex) } },
      });
    } else {
      const items = parseItems(i.items);
      const unarmored = i.classId === "barbarian" ? mods.con : i.classId === "monk" ? mods.wis : undefined;
      const worn = computeArmorClass(items, mods.dex, unarmored);
      const hasArmor = items.some((e) => e.equipped);
      if (hasArmor && ac < worn) {
        out.push({
          id: "ac",
          kind: "note",
          message: `Your equipped armor and shield come to Armor Class ${worn} (counting your DEX), and you wrote ${ac}. Magic bonuses can only raise it, so this looks too low.`,
          fix: { label: `Use ${worn}`, patch: { armorClass: String(worn) } },
        });
      }
    }
  }

  // Initiative
  const init = whole(i.initiative);
  if (init !== null && init !== mods.dex && init !== mods.dex + pb) {
    out.push({
      id: "init",
      kind: "fix",
      message: `Initiative ${signed(init)} does not match your DEX modifier (${signed(mods.dex)}). Only a feat like Alert adds more.`,
      fix: { label: `Use ${signed(mods.dex)}`, patch: { initiative: String(mods.dex) } },
    });
  }

  // Experience
  const xp = whole(i.xp);
  if (xp !== null) {
    const floor = xpForLevel(level) ?? 0;
    const next = level < 20 ? xpForLevel(level + 1) : null;
    if (xp < floor) {
      out.push({
        id: "xp",
        kind: "fix",
        message: `Level ${level} starts at ${floor.toLocaleString()} XP, and you wrote ${xp.toLocaleString()}.`,
        fix: { label: `Use ${floor.toLocaleString()}`, patch: { xp: String(floor) } },
      });
    } else if (next !== null && xp >= next) {
      out.push({
        id: "xp",
        kind: "note",
        message: `${xp.toLocaleString()} XP is enough for level ${level + 1} (${next.toLocaleString()}). You can import at level ${level} and use the Level Up button, or set the level to ${level + 1} here.`,
        fix: { label: `Set level ${level + 1}`, patch: { level: String(level + 1) } },
      });
    }
  }

  // Spells
  const spellNames = splitNames(i.spells);
  if (spellNames.length > 0) {
    if (cls.caster === "none") {
      out.push({ id: "spells", kind: "note", message: `${cls.name}s do not cast spells on their own, so these spells will be kept as notes only.` });
    } else if (SPELLS_LOADED) {
      const unknown = spellNames.filter((n) => !findSpell(n));
      if (unknown.length > 0) {
        out.push({ id: "spells:unknown", kind: "note", message: `These are not in the SRD, so they will be kept as notes the Dungeon Master knows about, not as spells on the sheet: ${unknown.join(", ")}.` });
      }
      const plan = spellPlan(i.classId, level);
      const cantrips = spellNames.map((n) => findSpell(n)).filter((s) => s && s.level === 0).length;
      if (cantrips > plan.cantrips) {
        out.push({ id: "spells:cantrips", kind: "note", message: `A level ${level} ${cls.name} knows ${plan.cantrips} cantrips, and you listed ${cantrips}.` });
      }
    }
  }

  return out;
}

export function splitNames(text: string): string[] {
  return text
    .split(/[\n,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** One item per line. "2 Torch", "Torch x2" and "Longsword (equipped)" all work. */
export function parseItems(text: string): EquipmentItem[] {
  const out: EquipmentItem[] = [];
  for (const raw of text.split("\n")) {
    let line = raw.trim();
    if (!line) continue;
    let equipped = false;
    if (/\((equipped|worn|wielded)\)\s*$/i.test(line) || /\*\s*$/.test(line)) {
      equipped = true;
      line = line.replace(/\((equipped|worn|wielded)\)\s*$/i, "").replace(/\*\s*$/, "").trim();
    }
    let quantity = 1;
    const lead = line.match(/^(\d{1,4})\s*x?\s+(.+)$/i);
    const trail = line.match(/^(.+?)\s*x\s*(\d{1,4})$/i);
    if (lead) {
      quantity = Number(lead[1]);
      line = lead[2].trim();
    } else if (trail) {
      quantity = Number(trail[2]);
      line = trail[1].trim();
    }
    if (!line) continue;
    out.push({ name: line.slice(0, 80), quantity: Math.max(1, quantity), ...(equipped ? { equipped: true } : {}) });
  }
  return out.slice(0, 120);
}

export type ImportResult = { ok: true; sheet: SavedSheet; notes: string[] } | { ok: false; error: string };

/** Builds the sheet: a legal hero of this class and level, with the player's own numbers on top. */
export function buildImportedSheet(i: ImportInput): ImportResult {
  const missing = missingFields(i);
  if (missing.length > 0) return { ok: false, error: `Still needed: ${missing.join(", ")}.` };
  if (i.speciesId === ("hybrid" as SpeciesId)) return { ok: false, error: "Monster Hybrid heroes cannot be imported yet." };
  const level = whole(i.level) as number;

  const spec: CompanionSpec = {
    name: i.name.trim(),
    classId: i.classId,
    speciesId: i.speciesId,
    backgroundId: i.backgroundId,
    gender: i.gender,
    level,
    alignment: i.alignment,
    backstory: i.backstory,
    appearance: i.appearance,
    temperament: "",
  };
  let state = autoWizardState(spec);
  if (state && i.speciesOptionId && SPECIES[i.speciesId].optionGroup?.options.some((o) => o.id === i.speciesOptionId)) {
    state = sanitize({ ...state, speciesOptionId: i.speciesOptionId });
  }
  if (!state) return { ok: false, error: "That species, class and background could not be put together. Try another background." };
  const base = buildCharacterSheet(state);
  if (!base) return { ok: false, error: "The sheet could not be built from those choices." };
  let sheet: PlaySheet;
  try {
    sheet = levelCompanionTo(base as PlaySheet, level, { subclass: level >= 3 ? i.subclass : undefined }).sheet;
  } catch {
    return { ok: false, error: "The level-ups for that class could not be worked out." };
  }

  const notes: string[] = [];
  const pb = proficiencyBonus(level);
  sheet.proficiencyBonus = pb;

  // Ability scores
  for (const k of ABILITY_KEYS) {
    const score = whole(i.scores[k]) as number;
    sheet.abilities[k].score = score;
    sheet.abilities[k].modifier = abilityModifier(score);
  }
  const mods = Object.fromEntries(ABILITY_KEYS.map((k) => [k, sheet.abilities[k].modifier])) as Record<AbilityKey, number>;

  // Saving throws: proficiency comes from the class; a typed bonus is shown exactly as typed
  for (const k of ABILITY_KEYS) {
    const a = sheet.abilities[k];
    a.saveProficient = CLASSES[i.classId].savingThrows.includes(k);
    const typed = whole(i.saves[k]);
    a.saveBonus = typed ?? a.modifier + (a.saveProficient ? pb : 0);
    if (typed !== null && typed === a.modifier + pb) a.saveProficient = true;
  }

  // Skills: the player's own list when they gave one, otherwise the game's picks
  const touched = SKILL_KEYS.some((k) => i.skillProf[k] || i.skillExpertise[k] || i.skillBonus[k].trim());
  if (touched) {
    for (const k of SKILL_KEYS) {
      const s = sheet.skills[k];
      s.expertise = i.skillExpertise[k];
      s.proficient = i.skillProf[k] || i.skillExpertise[k];
    }
  } else {
    notes.push("No skills were marked, so the game picked skills that fit the class and background. Edit them if they differ.");
  }
  for (const k of SKILL_KEYS) {
    const s = sheet.skills[k];
    const typed = whole(i.skillBonus[k]);
    s.bonus = typed ?? mods[SKILLS[k].ability] + (s.proficient ? pb : 0) + (s.expertise ? pb : 0);
  }
  sheet.passivePerception = 10 + sheet.skills.perception.bonus;
  sheet.passiveInsight = 10 + sheet.skills.insight.bonus;
  sheet.passiveInvestigation = 10 + sheet.skills.investigation.bonus;
  sheet.initiative = whole(i.initiative) ?? mods.dex + (sheet.feats.some((f) => f.name === "Alert") ? pb : 0);

  // Experience, hit points, armor class
  const xp = whole(i.xp);
  sheet.xp = Math.max(0, xp ?? xpForLevel(level) ?? 0);
  const hp = whole(i.maxHp);
  const maxHp = hp !== null && hp >= 1 ? hp : averageHp(i.classId, level, mods.con);
  sheet.hitPoints = { max: maxHp, current: maxHp, temporary: 0 };
  sheet.hitDice = [{ die: CLASSES[i.classId].hitDie, total: level, spent: 0 }];

  // Items and coins
  const items = parseItems(i.items);
  sheet.equipment = items.length > 0 ? items : sheet.equipment;
  sheet.startingGearGranted = true;
  const coin = (t: string) => Math.max(0, whole(t) ?? 0);
  sheet.coins = { cp: coin(i.coins.cp), sp: coin(i.coins.sp), ep: coin(i.coins.ep), gp: coin(i.coins.gp), pp: coin(i.coins.pp) };
  const unarmored = i.classId === "barbarian" ? mods.con : i.classId === "monk" ? mods.wis : undefined;
  const computedAc = computeArmorClass(sheet.equipment, mods.dex, unarmored);
  sheet.armorClass = whole(i.armorClass) ?? computedAc;
  sheet.shieldEquipped = sheet.equipment.some((e) => e.equipped && e.name.trim().toLowerCase() === "shield");
  if (items.length > 0) {
    const weapons = attacksFor(sheet.equipment, mods.str, mods.dex, pb);
    const keep = sheet.attacks.filter((a) => a.name === "Unarmed Strike" || a.name.startsWith("Natural Weapon"));
    sheet.attacks = [...keep, ...weapons];
    const notRecognized = items.filter((e) => e.equipped).length;
    if (notRecognized > 0 && weapons.length === 0 && !sheet.equipment.some((e) => e.equipped && /armor|mail|plate|shield|breastplate|chain shirt/i.test(e.name))) {
      notes.push("None of the equipped items are SRD weapons, so no weapon attacks were added to the sheet.");
    }
  }

  // Spells
  const names = splitNames(i.spells);
  const unlisted: string[] = [];
  if (names.length > 0) {
    const entries: SpellEntry[] = [];
    for (const n of names) {
      const sp = SPELLS_LOADED ? findSpell(n) : undefined;
      if (sp && CLASSES[i.classId].caster !== "none") {
        entries.push({
          level: sp.level as SpellEntry["level"],
          name: sp.name,
          ...(sp.level > 0 ? { prepared: true } : {}),
          ...(sp.concentration ? { concentration: true } : {}),
          ...(sp.ritual ? { ritual: true } : {}),
        });
      } else {
        unlisted.push(n);
      }
    }
    if (sheet.spellcasting && entries.length > 0) sheet.spellcasting.spells = entries;
  }
  if (sheet.spellcasting) {
    const sc = sheet.spellcasting;
    sc.modifier = mods[sc.ability];
    sc.saveDC = 8 + pb + sc.modifier;
    sc.attackBonus = pb + sc.modifier;
  }
  if (unlisted.length > 0) notes.push(`Kept as notes (not SRD or not castable by this class): ${unlisted.join(", ")}.`);

  // Story
  sheet.deeds = i.deeds.trim() || undefined;
  sheet.importNotes = notes.length > 0 ? notes : undefined;
  sheet.alignment = i.alignment;
  sheet.appearance = i.appearance;
  sheet.backstoryAndPersonality = i.backstory;
  sheet.name = i.name.trim();

  return { ok: true, sheet: sheet as SavedSheet, notes };
}
