/**
 * lib/magic-initiate.ts
 *
 * The Magic Initiate origin feat: two cantrips and one level 1 spell from the Cleric, Druid or Wizard list, plus the
 * ability (Intelligence, Wisdom or Charisma) used for them. The picks become spell entries on the sheet, marked
 * with where they came from. A feat whose text still says the choices are to come is "pending".
 */

import type { AbilityKey, CharacterSheet, FeatureEntry, SpellEntry, SpellLevel } from "@/lib/srd-data";
import { ALL_SPELLS, type SrdSpell } from "@/lib/srd-spells";

export type MiList = "Cleric" | "Druid" | "Wizard";
export const MI_LISTS: MiList[] = ["Cleric", "Druid", "Wizard"];
export const MI_ABILITIES: AbilityKey[] = ["int", "wis", "cha"];
export const MI_ABILITY_NAME: Record<string, string> = { int: "Intelligence", wis: "Wisdom", cha: "Charisma" };
const PENDING_TEXT = "(Your spell choices come in a later phase.)";

export interface MiPick {
  list: MiList;
  ability: AbilityKey;
  cantrips: string[];
  spell: string;
}

export function isMiFeat(name: string): boolean {
  return name.startsWith("Magic Initiate");
}

/** The spell list a feat name fixes, or null when the player still chooses it ("Magic Initiate" alone). */
export function miListOfName(name: string): MiList | null {
  const m = /Magic Initiate \((Cleric|Druid|Wizard)\)/.exec(name);
  return m ? (m[1] as MiList) : null;
}

/** Magic Initiate feats on the sheet whose spell choices were never made. */
export function pendingMiFeats(sheet: Pick<CharacterSheet, "feats">): FeatureEntry[] {
  return (sheet.feats ?? []).filter((f) => isMiFeat(f.name) && f.description.includes(PENDING_TEXT));
}

/** Spells the player may pick from: the list's cantrips or level 1 spells, minus any the character already knows. */
export function miOptions(list: MiList, level: 0 | 1, known: string[]): SrdSpell[] {
  const id = list.toLowerCase();
  const have = new Set(known.map((n) => n.toLowerCase()));
  return ALL_SPELLS.filter((s) => s.level === level && s.classes.includes(id) && !have.has(s.name.toLowerCase()));
}

export function miIsComplete(p: Partial<MiPick> | null | undefined): p is MiPick {
  return Boolean(p && p.list && p.ability && p.cantrips && p.cantrips.length === 2 && p.spell);
}

function abilityScoreMod(sheet: CharacterSheet, k: AbilityKey): number {
  return sheet.abilities[k].modifier;
}

/** The spell entries a pick adds to the sheet, each noting its source, the ability used and its save DC and attack bonus. */
export function miEntries(pick: MiPick, mod: number, pb: number): SpellEntry[] {
  const tag = `Magic Initiate (${pick.list}); ${pick.ability.toUpperCase()}: save DC ${8 + pb + mod}, attack ${mod + pb >= 0 ? "+" : ""}${mod + pb}`;
  const entries: SpellEntry[] = pick.cantrips.map((name) => {
    const sp = ALL_SPELLS.find((s) => s.name.toLowerCase() === name.toLowerCase());
    return { level: 0, name, notes: tag, ...(sp?.concentration ? { concentration: true } : {}) };
  });
  const sp1 = ALL_SPELLS.find((s) => s.name.toLowerCase() === pick.spell.toLowerCase());
  entries.push({
    level: 1 as SpellLevel,
    name: pick.spell,
    prepared: true,
    ...(sp1?.concentration ? { concentration: true } : {}),
    ...(sp1?.ritual ? { ritual: true } : {}),
    notes: `${tag}; always prepared; cast once per Long Rest without a slot, or with a slot`,
  });
  return entries;
}

/** Adds a pick to a sheet: the spells, a spellcasting section if the character had none, and the feat text. */
export function applyMagicInitiate(sheet: CharacterSheet, featName: string, pick: MiPick): CharacterSheet {
  const next: CharacterSheet = structuredClone(sheet);
  const mod = abilityScoreMod(next, pick.ability);
  const pb = next.proficiencyBonus;
  const entries = miEntries(pick, mod, pb);
  const known = new Set((next.spellcasting?.spells ?? []).map((s) => s.name.toLowerCase()));
  const fresh = entries.filter((e) => !known.has(e.name.toLowerCase()));

  if (next.spellcasting) {
    next.spellcasting.spells = [...next.spellcasting.spells, ...fresh];
  } else {
    const slots = {} as NonNullable<CharacterSheet["spellcasting"]>["slots"];
    for (const l of [1, 2, 3, 4, 5, 6, 7, 8, 9] as SpellLevel[]) slots[l] = { total: 0, expended: 0 };
    next.spellcasting = { ability: pick.ability, modifier: mod, saveDC: 8 + pb + mod, attackBonus: pb + mod, slots, spells: fresh };
  }

  const summary = `Chosen (${pick.list} list, ${MI_ABILITY_NAME[pick.ability]}): ${pick.cantrips.join(", ")}; ${pick.spell}.`;
  next.feats = next.feats.map((f) =>
    f.name === featName
      ? {
          ...f,
          name: `Magic Initiate (${pick.list})`,
          description: f.description.includes(PENDING_TEXT) ? f.description.replace(PENDING_TEXT, summary) : `${f.description} ${summary}`,
        }
      : f,
  );
  return next;
}

/** The short label shown on a spell's row; long notes (such as Magic Initiate's) are kept for the opened description. */
export function rowNote(notes: string | undefined): string {
  if (!notes) return "";
  if (notes.startsWith("Magic Initiate")) return "Magic Initiate";
  return notes.length > 28 ? "" : notes;
}

/** The full note to show inside the opened description, when the row only shows a short label. */
export function longNote(notes: string | undefined): string {
  if (!notes) return "";
  return notes.startsWith("Magic Initiate") || notes.length > 28 ? notes : "";
}

/* ------------------------------------------------------------------ */
/* Spell Change: whenever you gain a level, replace one spell of a Magic Initiate feat */
/* ------------------------------------------------------------------ */

export interface MiGroup {
  list: MiList;
  /** The feat's current cantrips and level 1 spell, as shown on the sheet. */
  cantrips: string[];
  spell: string | null;
}

export interface MiSwap {
  list: MiList;
  /** The spell given up and the spell taken in its place (the same spell level, from the same list). */
  out: string;
  in: string;
}

/** The spells each finished Magic Initiate feat on the sheet gave, found by the note on each spell entry. */
export function miGroups(sheet: Pick<CharacterSheet, "spellcasting">): MiGroup[] {
  const out: MiGroup[] = [];
  for (const list of MI_LISTS) {
    const prefix = `Magic Initiate (${list})`;
    const mine = (sheet.spellcasting?.spells ?? []).filter((sp) => (sp.notes ?? "").startsWith(prefix));
    if (mine.length === 0) continue;
    out.push({
      list,
      cantrips: mine.filter((sp) => sp.level === 0).map((sp) => sp.name),
      spell: mine.find((sp) => sp.level === 1)?.name ?? null,
    });
  }
  return out;
}

/** What can replace a spell: another spell of the same level on the feat's list that the character does not already have. */
export function miSwapOptions(sheet: Pick<CharacterSheet, "spellcasting">, list: MiList, out: string): SrdSpell[] {
  const entry = (sheet.spellcasting?.spells ?? []).find(
    (sp) => sp.name === out && (sp.notes ?? "").startsWith(`Magic Initiate (${list})`),
  );
  if (!entry || (entry.level !== 0 && entry.level !== 1)) return [];
  const known = (sheet.spellcasting?.spells ?? []).map((sp) => sp.name);
  return miOptions(list, entry.level, known);
}

/** Replaces one Magic Initiate spell with another, keeping the note, ability, DC and always-prepared setting. */
export function applyMiSwap(sheet: CharacterSheet, swap: MiSwap): CharacterSheet {
  const next: CharacterSheet = structuredClone(sheet);
  const spells = next.spellcasting?.spells ?? [];
  const idx = spells.findIndex((sp) => sp.name === swap.out && (sp.notes ?? "").startsWith(`Magic Initiate (${swap.list})`));
  if (idx < 0) throw new Error(`${swap.out} is not one of your Magic Initiate (${swap.list}) spells.`);
  const old = spells[idx];
  const allowed = miSwapOptions(sheet, swap.list, swap.out).some((sp) => sp.name.toLowerCase() === swap.in.toLowerCase());
  if (!allowed) throw new Error(`${swap.in} cannot replace ${swap.out}.`);
  const sp = ALL_SPELLS.find((s) => s.name.toLowerCase() === swap.in.toLowerCase());
  const fresh: SpellEntry = {
    level: old.level,
    name: sp?.name ?? swap.in,
    ...(old.prepared ? { prepared: true } : {}),
    ...(sp?.concentration ? { concentration: true } : {}),
    ...(sp?.ritual && old.level > 0 ? { ritual: true } : {}),
    notes: old.notes,
  };
  spells[idx] = fresh;
  next.feats = next.feats.map((f) =>
    f.name === `Magic Initiate (${swap.list})` && f.description.includes(swap.out)
      ? { ...f, description: f.description.replace(swap.out, fresh.name) }
      : f,
  );
  return next;
}
