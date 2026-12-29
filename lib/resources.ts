/**
 * lib/resources.ts
 *
 * Class features with a limited number of uses (Rage, Channel Divinity, Focus Points...)
 * that are spent and recovered during play. Numbers are from the SRD 5.2.1 class tables.
 * The maximum is always worked out from the character's class levels and ability scores,
 * so it stays correct after leveling up. Only how many are used is stored on the sheet.
 *
 * To add another resource, add one entry to DEFS. Subclass features are not tracked yet.
 */

import type { PlaySheet } from "@/lib/campaign";
import { SPECIES, type AbilityKey } from "@/lib/srd-data";
import { getClassLevels } from "@/lib/leveling";
import { HYBRID_TRAITS } from "@/lib/hybrid-traits";
import { dragonResourceDefs } from "@/lib/dragon";

/**
 * How a resource comes back:
 * - "long": all on a Long Rest.
 * - "short": all on a Short or Long Rest.
 * - "short-one": one use on a Short Rest, all on a Long Rest.
 * - "short-pb": Monster Hybrid traits: one use on a Short Rest through level 9, two from level 10, all on a Long Rest.
 */
export type Recharge = "long" | "short" | "short-one" | "short-pb";

export interface ResourceDef {
  id: string;
  name: string;
  recharge: Recharge | ((sheet: PlaySheet) => Recharge);
  max: (sheet: PlaySheet) => number;
}

export interface ResourceStatus {
  id: string;
  name: string;
  max: number;
  used: number;
  recharge: Recharge;
}

function lv(sheet: PlaySheet, classId: string): number {
  return getClassLevels(sheet)
    .filter((c) => c.classId === classId)
    .reduce((sum, c) => sum + c.level, 0);
}

function mod(sheet: PlaySheet, ability: AbilityKey): number {
  return sheet.abilities[ability]?.modifier ?? 0;
}

/** Uses by class level: the last step whose level has been reached, or 0 if none. */
function steps(level: number, table: [number, number][]): number {
  let out = 0;
  for (const [from, uses] of table) if (level >= from) out = uses;
  return out;
}

const isSpecies = (s: PlaySheet, id: string) => s.speciesId === id;
const pb = (s: PlaySheet) => s.proficiencyBonus;

/** Elf and Tiefling lineage spells: each can be cast once without a slot per Long Rest, from level 3 and 5. */
function lineageSpellDefs(sheet: PlaySheet): ResourceDef[] {
  if (sheet.speciesId !== "elf" && sheet.speciesId !== "tiefling") return [];
  const option = SPECIES[sheet.speciesId].optionGroup?.options.find((o) => o.id === sheet.speciesOptionId);
  return (option?.grantedSpells ?? []).map((g) => ({
    id: `lineage-${g.spell.toLowerCase().replace(/[^a-z]+/g, "-")}`,
    name: `${g.spell} (lineage, free cast)`,
    recharge: "long" as const,
    max: (s: PlaySheet) => (s.level >= g.level ? 1 : 0),
  }));
}

const SPECIES_DEFS: ResourceDef[] = [
  // SRD 5.2.1 species traits with limited uses
  { id: "breath-weapon", name: "Breath Weapon", recharge: "long", max: (s) => (isSpecies(s, "dragonborn") ? pb(s) : 0) },
  { id: "draconic-flight", name: "Draconic Flight", recharge: "long", max: (s) => (isSpecies(s, "dragonborn") && s.level >= 5 ? 1 : 0) },
  { id: "stonecunning", name: "Stonecunning", recharge: "long", max: (s) => (isSpecies(s, "dwarf") ? pb(s) : 0) },
  {
    id: "speak-with-animals",
    name: "Speak with Animals (Forest Gnome, free cast)",
    recharge: "long",
    max: (s) => (isSpecies(s, "gnome") && s.speciesOptionId === "forest-gnome" ? pb(s) : 0),
  },
  { id: "giant-ancestry", name: "Giant Ancestry", recharge: "long", max: (s) => (isSpecies(s, "goliath") ? pb(s) : 0) },
  { id: "large-form", name: "Large Form", recharge: "long", max: (s) => (isSpecies(s, "goliath") && s.level >= 5 ? 1 : 0) },
  { id: "adrenaline-rush", name: "Adrenaline Rush", recharge: "short", max: (s) => (isSpecies(s, "orc") ? pb(s) : 0) },
  { id: "relentless-endurance", name: "Relentless Endurance", recharge: "long", max: (s) => (isSpecies(s, "orc") ? 1 : 0) },
];

/** Monster Hybrid traits with limited uses (Proficiency Bonus uses; Stubborn Life and Radiant Awakening once per Long Rest). */
function hybridDefs(sheet: PlaySheet): ResourceDef[] {
  const picked = sheet.hybridTraits ?? [];
  if (picked.length === 0) return [];
  const out: ResourceDef[] = [];
  for (const t of HYBRID_TRAITS) {
    if (!t.uses || !picked.includes(t.id)) continue;
    const id = `hybrid-${t.id}`;
    if (t.uses === "long") {
      out.push({ id, name: t.name, recharge: "long", max: (s) => (t.id === "radiant-awakening" && s.level < 6 ? 0 : 1) });
    } else if (t.id === "feed-to-heal") {
      out.push({ id, name: "Feed to Heal (in combat)", recharge: "short-pb", max: (s) => pb(s) });
      out.push({ id: `${id}-out`, name: "Feed to Heal (outside combat)", recharge: "short-pb", max: (s) => pb(s) * 2 });
    } else {
      out.push({ id, name: t.name, recharge: "short-pb", max: (s) => pb(s) });
    }
  }
  return out;
}

const DEFS: ResourceDef[] = [
  // Barbarian
  {
    id: "rage",
    name: "Rage",
    recharge: "short-one",
    max: (s) => steps(lv(s, "barbarian"), [[1, 2], [3, 3], [6, 4], [12, 5], [17, 6]]),
  },

  // Bard (from level 5, Font of Inspiration returns them on a Short Rest too)
  {
    id: "bardic-inspiration",
    name: "Bardic Inspiration",
    recharge: (s) => (lv(s, "bard") >= 5 ? "short" : "long"),
    max: (s) => (lv(s, "bard") >= 1 ? Math.max(1, mod(s, "cha")) : 0),
  },

  // Cleric
  {
    id: "channel-divinity-cleric",
    name: "Channel Divinity",
    recharge: "short-one",
    max: (s) => steps(lv(s, "cleric"), [[2, 2], [6, 3], [18, 4]]),
  },
  {
    id: "divine-intervention",
    name: "Divine Intervention",
    recharge: "long",
    max: (s) => (lv(s, "cleric") >= 10 ? 1 : 0),
  },

  // Druid
  {
    id: "wild-shape",
    name: "Wild Shape",
    recharge: "short-one",
    max: (s) => steps(lv(s, "druid"), [[2, 2], [6, 3], [17, 4]]),
  },

  // Fighter
  {
    id: "second-wind",
    name: "Second Wind",
    recharge: "short-one",
    max: (s) => steps(lv(s, "fighter"), [[1, 2], [4, 3], [10, 4]]),
  },
  {
    id: "action-surge",
    name: "Action Surge",
    recharge: "short",
    max: (s) => steps(lv(s, "fighter"), [[2, 1], [17, 2]]),
  },
  {
    id: "indomitable",
    name: "Indomitable",
    recharge: "long",
    max: (s) => steps(lv(s, "fighter"), [[9, 1], [13, 2], [17, 3]]),
  },

  // Monk (Focus Points were called ki in older editions)
  {
    id: "focus",
    name: "Focus Points (ki)",
    recharge: "short",
    max: (s) => (lv(s, "monk") >= 2 ? lv(s, "monk") : 0),
  },
  {
    id: "uncanny-metabolism",
    name: "Uncanny Metabolism",
    recharge: "long",
    max: (s) => (lv(s, "monk") >= 2 ? 1 : 0),
  },
  {
    id: "wholeness-of-body",
    name: "Wholeness of Body",
    recharge: "long",
    max: (s) => (lv(s, "monk") >= 6 ? Math.max(1, mod(s, "wis")) : 0),
  },

  // Paladin (Divine Sense is a Channel Divinity option, so it spends a Channel Divinity use)
  {
    id: "lay-on-hands",
    name: "Lay on Hands (HP pool)",
    recharge: "long",
    max: (s) => 5 * lv(s, "paladin"),
  },
  {
    id: "paladins-smite",
    name: "Paladin's Smite (free Divine Smite)",
    recharge: "long",
    max: (s) => (lv(s, "paladin") >= 2 ? 1 : 0),
  },
  {
    id: "channel-divinity-paladin",
    name: "Channel Divinity (Paladin)",
    recharge: "short-one",
    max: (s) => steps(lv(s, "paladin"), [[3, 2], [11, 3]]),
  },
  {
    id: "faithful-steed",
    name: "Faithful Steed (free Find Steed)",
    recharge: "long",
    max: (s) => (lv(s, "paladin") >= 5 ? 1 : 0),
  },

  // Ranger
  {
    id: "favored-enemy",
    name: "Favored Enemy (free Hunter's Mark)",
    recharge: "long",
    max: (s) => steps(lv(s, "ranger"), [[1, 2], [5, 3], [9, 4], [13, 5], [17, 6]]),
  },
  {
    id: "tireless",
    name: "Tireless",
    recharge: "long",
    max: (s) => (lv(s, "ranger") >= 10 ? Math.max(1, mod(s, "wis")) : 0),
  },
  {
    id: "natures-veil",
    name: "Nature's Veil",
    recharge: "long",
    max: (s) => (lv(s, "ranger") >= 14 ? Math.max(1, mod(s, "wis")) : 0),
  },

  // Rogue
  {
    id: "tormented-souls",
    name: "Tormented Souls (Ghostblade)",
    recharge: "short-one",
    max: (s) => {
      const has = (s.classFeatures ?? []).some((f) => f.name.startsWith("Tormented Souls"));
      const rogue = lv(s, "rogue");
      return has && rogue >= 3 ? Math.min(10, 3 + Math.floor((rogue - 3) / 2)) : 0;
    },
  },
  {
    id: "stroke-of-luck",
    name: "Stroke of Luck",
    recharge: "short",
    max: (s) => (lv(s, "rogue") >= 20 ? 1 : 0),
  },

  // Sorcerer
  {
    id: "innate-sorcery",
    name: "Innate Sorcery",
    recharge: "long",
    max: (s) => (lv(s, "sorcerer") >= 1 ? 2 : 0),
  },
  {
    id: "sorcery-points",
    name: "Sorcery Points",
    recharge: "long",
    max: (s) => (lv(s, "sorcerer") >= 2 ? lv(s, "sorcerer") : 0),
  },
  {
    id: "sorcerous-restoration",
    name: "Sorcerous Restoration",
    recharge: "long",
    max: (s) => (lv(s, "sorcerer") >= 5 ? 1 : 0),
  },

  // Warlock (Pact Magic slots are tracked with the spell slots)
  {
    id: "magical-cunning",
    name: "Magical Cunning",
    recharge: "long",
    max: (s) => (lv(s, "warlock") >= 2 ? 1 : 0),
  },
  {
    id: "contact-patron",
    name: "Contact Patron (free Contact Other Plane)",
    recharge: "long",
    max: (s) => (lv(s, "warlock") >= 9 ? 1 : 0),
  },
  { id: "arcanum-6", name: "Mystic Arcanum (level 6 spell)", recharge: "long", max: (s) => (lv(s, "warlock") >= 11 ? 1 : 0) },
  { id: "arcanum-7", name: "Mystic Arcanum (level 7 spell)", recharge: "long", max: (s) => (lv(s, "warlock") >= 13 ? 1 : 0) },
  { id: "arcanum-8", name: "Mystic Arcanum (level 8 spell)", recharge: "long", max: (s) => (lv(s, "warlock") >= 15 ? 1 : 0) },
  { id: "arcanum-9", name: "Mystic Arcanum (level 9 spell)", recharge: "long", max: (s) => (lv(s, "warlock") >= 17 ? 1 : 0) },

  // Wizard
  {
    id: "arcane-recovery",
    name: "Arcane Recovery",
    recharge: "long",
    max: (s) => (lv(s, "wizard") >= 1 ? 1 : 0),
  },
  {
    id: "signature-spells",
    name: "Signature Spells (free level 3 casts)",
    recharge: "short",
    max: (s) => (lv(s, "wizard") >= 20 ? 2 : 0),
  },
];

/** The character's resources that apply right now, with how many are used. */
export function resourcesFor(sheet: PlaySheet): ResourceStatus[] {
  const out: ResourceStatus[] = [];
  if (sheet.dragon) {
    for (const d of dragonResourceDefs(sheet.dragon)) {
      const used = Math.min(d.max, Math.max(0, sheet.resourceUsed?.[d.id] ?? 0));
      out.push({ id: d.id, name: d.name, max: d.max, used, recharge: d.recharge });
    }
    return out;
  }
  for (const d of [...DEFS, ...SPECIES_DEFS, ...lineageSpellDefs(sheet), ...hybridDefs(sheet)]) {
    const max = d.max(sheet);
    if (max <= 0) continue;
    const used = Math.min(max, Math.max(0, sheet.resourceUsed?.[d.id] ?? 0));
    out.push({
      id: d.id,
      name: d.name,
      max,
      used,
      recharge: typeof d.recharge === "function" ? d.recharge(sheet) : d.recharge,
    });
  }
  return out;
}

/** What a rest gives back, as a new resourceUsed record (the same rules the player's sheet follows). */
export function usedAfterRest(sheet: PlaySheet, kind: "short" | "long"): Record<string, number> {
  const used = { ...(sheet.resourceUsed ?? {}) };
  for (const r of resourcesFor(sheet)) {
    if (kind === "long" || r.recharge === "short") used[r.id] = 0;
    else if (r.recharge === "short-one") used[r.id] = Math.max(0, r.used - 1);
    else if (r.recharge === "short-pb") used[r.id] = Math.max(0, r.used - (sheet.level >= 10 ? 2 : 1));
  }
  return used;
}

/** Finds a resource by id or by name, so the AI does not have to use the exact words. */
export function findResource(sheet: PlaySheet, key: string): ResourceStatus | null {
  const k = key.trim().toLowerCase();
  if (!k) return null;
  const all = resourcesFor(sheet);
  return (
    all.find((r) => r.id === k) ??
    all.find((r) => r.name.toLowerCase() === k) ??
    all.find((r) => r.name.toLowerCase().includes(k)) ??
    all.find((r) => k.includes(r.name.toLowerCase().split(" (")[0])) ??
    (k === "ki" || k.includes("focus") ? (all.find((r) => r.id === "focus") ?? null) : null)
  );
}

export function rechargeLabel(r: Recharge): string {
  if (r === "short") return "Short or Long Rest";
  if (r === "short-one") return "1 per Short Rest, all on a Long Rest";
  if (r === "short-pb") return "1 per Short Rest (2 from level 10), all on a Long Rest";
  return "Long Rest";
}

/** A short line for the AI's prompt: what is available now. */
export function companionResourcesLine(name: string, sheet: PlaySheet): string | null {
  const all = resourcesFor(sheet);
  if (all.length === 0) return null;
  return `    Limited-use resources (${name}; report with resources_used and character "${name}"): ${all.map((r) => `${r.name} ${r.max - r.used}/${r.max}`).join("; ")}`;
}

export function resourcesPromptLine(sheet: PlaySheet): string | null {
  const all = resourcesFor(sheet);
  if (all.length === 0) return null;
  return (
    "CLASS AND SPECIES RESOURCES (available / maximum; use these exact names in resources_used): " +
    all.map((r) => `${r.name} ${r.max - r.used}/${r.max}`).join("; ")
  );
}
