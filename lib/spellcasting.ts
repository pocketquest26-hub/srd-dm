/**
 * How many cantrips and spells each class gets, from the SRD 5.2.1 class tables,
 * and helpers for turning chosen spell names into sheet entries.
 */

import { CLASSES, type ClassId, type SpellEntry } from "@/lib/srd-data";
import { findSpell } from "@/lib/srd-spells";

/** Index 0 is class level 1. */
const T = (arr: number[]) => arr;

const FULL_PREPARED = T([4, 5, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 17, 18, 18, 19, 20, 21, 22]);
const HALF_PREPARED = T([2, 3, 4, 5, 6, 6, 7, 7, 9, 9, 10, 10, 11, 11, 12, 12, 14, 14, 15, 15]);

const CANTRIPS: Partial<Record<ClassId, number[]>> = {
  bard: T([2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4]),
  cleric: T([3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5]),
  druid: T([2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4]),
  sorcerer: T([4, 4, 4, 5, 5, 5, 5, 5, 5, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6]),
  warlock: T([2, 2, 2, 3, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4]),
  wizard: T([3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5]),
};

const PREPARED: Partial<Record<ClassId, number[]>> = {
  bard: FULL_PREPARED,
  cleric: FULL_PREPARED,
  druid: FULL_PREPARED,
  sorcerer: [2, 4, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 17, 18, 18, 19, 20, 21, 22],
  paladin: HALF_PREPARED,
  ranger: HALF_PREPARED,
  warlock: [2, 3, 4, 5, 6, 7, 8, 9, 10, 10, 11, 11, 12, 12, 13, 13, 14, 14, 15, 15],
  wizard: [4, 5, 6, 7, 9, 10, 11, 12, 14, 15, 16, 16, 17, 18, 19, 21, 22, 23, 24, 25],
};

export interface SpellPlan {
  cantrips: number;
  /** Spells prepared (for a Wizard, chosen from the spellbook). */
  prepared: number;
  /** Wizard spellbook size, otherwise 0. */
  spellbook: number;
  /** Highest spell level the class can cast at this level. */
  maxSpellLevel: number;
}

/** Highest spell level a class can cast at a class level (0 for non-casters). */
export function maxSpellLevel(classId: ClassId, classLevel: number): number {
  const lvl = Math.max(0, Math.min(20, classLevel));
  if (lvl < 1) return 0;
  switch (CLASSES[classId].caster) {
    case "full":
      return Math.min(9, Math.ceil(lvl / 2));
    case "half":
      return Math.min(5, 1 + Math.floor((lvl - 1) / 4));
    case "pact":
      return Math.min(5, Math.ceil(lvl / 2));
    default:
      return 0;
  }
}

export function spellPlan(classId: ClassId, classLevel: number): SpellPlan {
  const i = Math.max(0, Math.min(19, classLevel - 1));
  if (classLevel < 1 || !PREPARED[classId]) {
    return { cantrips: 0, prepared: 0, spellbook: 0, maxSpellLevel: 0 };
  }
  return {
    cantrips: CANTRIPS[classId]?.[i] ?? 0,
    prepared: PREPARED[classId]![i],
    spellbook: classId === "wizard" ? 6 + 2 * (classLevel - 1) : 0,
    maxSpellLevel: maxSpellLevel(classId, classLevel),
  };
}

export const NO_PLAN: SpellPlan = { cantrips: 0, prepared: 0, spellbook: 0, maxSpellLevel: 0 };

/**
 * Sheet entries for chosen spells. `known` is the list the player picked (the spellbook for a
 * Wizard, the prepared spells for everyone else); `prepared` only matters for a Wizard.
 */
export function makeSpellEntries(
  classId: ClassId,
  cantrips: string[],
  known: string[],
  prepared: string[],
): SpellEntry[] {
  const cls = CLASSES[classId].name;
  const entries: SpellEntry[] = [];
  for (const name of cantrips) entries.push(entry(name, 0, true, cls));
  for (const name of known) {
    const isPrepared = classId === "wizard" ? prepared.includes(name) : true;
    const spell = findSpell(name);
    entries.push(entry(name, spell?.level ?? 1, isPrepared, cls));
  }
  return entries;
}

function entry(name: string, fallbackLevel: number, prepared: boolean, cls: string): SpellEntry {
  const spell = findSpell(name);
  const level = (spell ? spell.level : fallbackLevel) as SpellEntry["level"];
  return {
    level,
    name: spell?.name ?? name,
    prepared: level === 0 ? undefined : prepared,
    concentration: spell?.concentration || undefined,
    ritual: spell?.ritual || undefined,
    material: spell ? /\bM\b/.test(spell.components) || undefined : undefined,
    notes: cls,
  };
}
