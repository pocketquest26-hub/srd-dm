/**
 * SRD 5.2.1 spell data.
 *
 * The spells themselves live in lib/srd-spells.json, which you download once with
 * `node scripts/fetch-spells.mjs`. Until then the file is an empty list and the game
 * simply skips spell picking.
 */

import raw from "./srd-spells.json";
import { CLASSES, type ClassId } from "@/lib/srd-data";

export interface SrdSpell {
  name: string;
  /** 0 for cantrips. */
  level: number;
  school: string;
  /** Lowercase class ids such as "wizard". */
  classes: string[];
  castingTime: string;
  range: string;
  components: string;
  duration: string;
  concentration: boolean;
  ritual: boolean;
  description: string;
  higherLevel: string;
}

export const ALL_SPELLS: SrdSpell[] = (raw as SrdSpell[])
  .filter((s) => s && typeof s.name === "string")
  .sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));

export const SPELLS_LOADED = ALL_SPELLS.length > 0;

const BY_NAME = new Map(ALL_SPELLS.map((s) => [s.name.toLowerCase(), s]));

export function findSpell(name: string): SrdSpell | undefined {
  return BY_NAME.get(name.toLowerCase());
}

/** Spells on a class's list, for the given spell levels. */
export function spellsForClass(classId: ClassId, minLevel: number, maxLevel: number): SrdSpell[] {
  return ALL_SPELLS.filter(
    (s) => s.classes.includes(classId) && s.level >= minLevel && s.level <= maxLevel,
  );
}

export function className(classId: ClassId): string {
  return CLASSES[classId].name;
}
