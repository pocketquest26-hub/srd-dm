/**
 * lib/spell-prep.ts
 *
 * Changing prepared spells (SRD 5.2.1):
 * - Cleric, Druid, Wizard: after a Long Rest, change the whole list (a Wizard chooses from the spellbook).
 * - Paladin, Ranger: after a Long Rest, replace one spell.
 * - Wizard level 5+: Memorize Spell, after a Short Rest, replace one spell.
 * - Bard, Sorcerer, Warlock: replace one spell when you gain a level in the class (set in leveling.ts).
 * - Cantrips: Bard, Cleric, Druid, Sorcerer, Warlock replace one when they gain a level in the class (Paladin and Ranger
 *   replace a Blessed/Druidic Warrior cantrip the same way); a Wizard replaces one after a Long Rest.
 */

import type { PlaySheet, PrepChance } from "@/lib/campaign";
import { CLASSES, type ClassId } from "@/lib/srd-data";
import { getClassLevels, knownClassSpells } from "@/lib/leveling";
import { SPELLS_LOADED, findSpell, spellsForClass, type SrdSpell } from "@/lib/srd-spells";
import { makeSpellEntries, spellPlan } from "@/lib/spellcasting";

export interface PrepInfo {
  /** How many spells must be prepared. */
  count: number;
  /** Spells the character may pick from (a Wizard's spellbook, or the class list up to their spell level). */
  options: SrdSpell[];
  /** Names prepared right now. */
  current: string[];
}

function classLevel(sheet: PlaySheet, classId: ClassId): number {
  return getClassLevels(sheet)
    .filter((c) => c.classId === classId)
    .reduce((sum, c) => sum + c.level, 0);
}

export function prepInfo(sheet: PlaySheet, classId: ClassId): PrepInfo {
  const plan = spellPlan(classId, classLevel(sheet, classId));
  const mine = knownClassSpells(sheet, classId).filter((sp) => sp.level > 0);
  const options =
    classId === "wizard"
      ? mine.map((sp) => findSpell(sp.name)).filter((sp): sp is SrdSpell => Boolean(sp))
      : spellsForClass(classId, 1, plan.maxSpellLevel);
  const current = (classId === "wizard" ? mine.filter((sp) => sp.prepared) : mine).map((sp) => sp.name);
  return { count: Math.min(plan.prepared, options.length), options, current };
}

/** Chances that open up when the character finishes a rest. */
export function prepChancesAfterRest(sheet: PlaySheet, rest: "short" | "long"): PrepChance[] {
  if (!SPELLS_LOADED || !sheet.spellcasting) return [];
  const out: PrepChance[] = [];
  for (const l of getClassLevels(sheet)) {
    if (rest === "long") {
      if (l.classId === "cleric" || l.classId === "druid" || l.classId === "wizard") {
        // SRD: a Wizard may also replace one cantrip after a Long Rest.
        out.push({ classId: l.classId, mode: "all", reason: "after a Long Rest", ...(l.classId === "wizard" ? { cantrip: true } : {}) });
      } else if (l.classId === "paladin" || l.classId === "ranger") {
        out.push({ classId: l.classId, mode: "one", reason: "after a Long Rest" });
      }
    } else if (l.classId === "wizard" && l.level >= 5) {
      out.push({ classId: "wizard", mode: "one", reason: "Memorize Spell, after a Short Rest" });
    }
  }
  return out;
}

/** The cantrips a character could replace for a class, and the cantrips they could replace them with. */
export function cantripSwapInfo(sheet: PlaySheet, classId: ClassId): { from: string[]; options: SrdSpell[] } {
  const className = CLASSES[classId].name;
  const warrior = classId === "paladin" || classId === "ranger";
  const list: ClassId = classId === "paladin" ? "cleric" : classId === "ranger" ? "druid" : classId;
  const all = sheet.spellcasting?.spells ?? [];
  const from = all
    .filter((sp) => sp.level === 0 && (warrior ? /^(Blessed|Druidic) Warrior/.test(sp.notes ?? "") : sp.notes === className))
    .map((sp) => sp.name);
  const have = new Set(all.map((sp) => sp.name.toLowerCase()));
  const options = spellsForClass(list, 0, 0).filter((sp) => !have.has(sp.name.toLowerCase()));
  return { from, options };
}

/** Applies the player's new prepared list. Throws a readable error if it breaks the rules. */
export function applyPrep(
  sheet: PlaySheet,
  classId: ClassId,
  chosen: string[],
  cantripSwap?: { from: string; to: string } | null,
): PlaySheet {
  const chance = sheet.spellPrep?.find((c) => c.classId === classId);
  if (!chance || !sheet.spellcasting) throw new Error("There is nothing to change right now.");
  if (chance.mode === "none") return applyCantripSwap(sheet, classId, cantripSwap);
  const info = prepInfo(sheet, classId);
  const allowed = new Map(info.options.map((o) => [o.name.toLowerCase(), o.name]));

  const names = chosen.map((n) => allowed.get(n.toLowerCase()));
  if (names.some((n) => !n)) throw new Error("One of those spells is not available to you.");
  const picked = names as string[];
  if (new Set(picked).size !== picked.length) throw new Error("Each spell can only be chosen once.");
  if (picked.length !== info.count) throw new Error(`Prepare exactly ${info.count} spells.`);
  if (chance.mode === "one") {
    const kept = picked.filter((n) => info.current.includes(n)).length;
    if (picked.length - kept > 1) throw new Error("You can replace only one spell this time.");
  }

  const next: PlaySheet = structuredClone(sheet);
  const className = CLASSES[classId].name;
  const sc = next.spellcasting!;
  if (classId === "wizard") {
    sc.spells = sc.spells.map((sp) =>
      sp.notes === className && sp.level > 0 ? { ...sp, prepared: picked.includes(sp.name) } : sp,
    );
  } else {
    sc.spells = [
      ...sc.spells.filter((sp) => !(sp.notes === className && sp.level > 0)),
      ...makeSpellEntries(classId, [], picked, []),
    ];
  }
  const rest = (next.spellPrep ?? []).filter((c) => c.classId !== classId);
  if (rest.length > 0) next.spellPrep = rest;
  else delete next.spellPrep;
  return cantripSwap && chance.cantrip ? swapCantrip(next, classId, cantripSwap) : next;
}

function swapCantrip(sheet: PlaySheet, classId: ClassId, swap: { from: string; to: string }): PlaySheet {
  const info = cantripSwapInfo(sheet, classId);
  if (!info.from.includes(swap.from)) throw new Error("That is not one of your cantrips to replace.");
  const target = info.options.find((o) => o.name.toLowerCase() === swap.to.toLowerCase());
  if (!target) throw new Error("That cantrip is not available to you.");
  const next: PlaySheet = structuredClone(sheet);
  const sc = next.spellcasting!;
  const list: ClassId = classId === "paladin" ? "cleric" : classId === "ranger" ? "druid" : classId;
  const fresh = makeSpellEntries(list, [target.name], [], [])[0];
  sc.spells = sc.spells.map((sp) => (sp.level === 0 && sp.name === swap.from ? { ...fresh, notes: sp.notes } : sp));
  return next;
}

/** A chance that only offers a cantrip swap: applies it (or keeps everything when none was chosen) and clears the chance. */
function applyCantripSwap(sheet: PlaySheet, classId: ClassId, swap?: { from: string; to: string } | null): PlaySheet {
  const next: PlaySheet = swap ? swapCantrip(sheet, classId, swap) : structuredClone(sheet);
  const rest = (next.spellPrep ?? []).filter((c) => c.classId !== classId);
  if (rest.length > 0) next.spellPrep = rest;
  else delete next.spellPrep;
  return next;
}

/** The player decided to keep their current spells. */
export function skipPrep(sheet: PlaySheet, classId: ClassId): PlaySheet {
  const next: PlaySheet = structuredClone(sheet);
  const rest = (next.spellPrep ?? []).filter((c) => c.classId !== classId);
  if (rest.length > 0) next.spellPrep = rest;
  else delete next.spellPrep;
  return next;
}
