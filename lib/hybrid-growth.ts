/**
 * lib/hybrid-growth.ts
 *
 * Monster Hybrids earn Trait Points as they level up. A point can be spent on a new trait, or saved
 * for a stronger one later. A trait that costs 2 or 3 points needs that many saved up.
 */

import type { PlaySheet } from "@/lib/campaign";
import { SKILLS, type SkillKey } from "@/lib/srd-data";
import {
  HYBRID_TRAITS,
  choiceOf,
  hybridBlockReason,
  hybridSheetEntry,
  naturalWeaponDie,
  upgradeBlockReason,
  upgradeId,
  weaponDamageType,
  type HybridTrait,
} from "@/lib/hybrid-traits";

/** The levels at which a hybrid earns one Trait Point (the same levels most classes gain a feat). */
export const TRAIT_POINT_LEVELS = [4, 8, 12, 16, 19];

/** These need extra choices elsewhere (a feat, spells, a look change), so they cannot be taken later yet. */
export const NOT_FOR_GROWTH = ["versatile", "inner-magic", "passable-looks"];

const BIG = 1_000_000;
const sign = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

export function isHybridSheet(sheet: PlaySheet): boolean {
  return sheet.speciesId === "hybrid" && Array.isArray(sheet.hybridTraits);
}

export function traitPoints(sheet: PlaySheet): number {
  return Math.max(0, Math.trunc(sheet.traitPoints ?? 0));
}

/** Traits (and upgrades) a hybrid can take now, with the points each costs. */
export interface GrowthOption {
  id: string;
  trait: HybridTrait;
  isUpgrade: boolean;
  cost: number;
  /** Why it cannot be taken right now, or null. */
  blocked: string | null;
}

export function growthOptions(sheet: PlaySheet): GrowthOption[] {
  const ids = sheet.hybridTraits ?? [];
  const have = traitPoints(sheet);
  const out: GrowthOption[] = [];
  for (const t of HYBRID_TRAITS) {
    if (NOT_FOR_GROWTH.includes(t.id)) continue;
    if (ids.includes(t.id)) {
      if (t.upgrade && !ids.includes(upgradeId(t.id))) {
        const block = upgradeBlockReason(ids, t.id, BIG) ?? (have < 1 ? "Needs 1 Trait Point." : null);
        out.push({ id: upgradeId(t.id), trait: t, isUpgrade: true, cost: 1, blocked: block });
      }
      continue;
    }
    const block = hybridBlockReason(ids, t.id, BIG) ?? (have < t.cost ? `Needs ${t.cost} Trait ${t.cost === 1 ? "Point" : "Points"} (you have ${have}).` : null);
    out.push({ id: t.id, trait: t, isUpgrade: false, cost: t.cost, blocked: block });
  }
  return out;
}

/** Checks the choices a trait needs. Returns a message if something is missing. */
export function growthChoiceProblem(trait: HybridTrait, choices: Record<string, string[]>): string | null {
  for (const c of trait.choices ?? []) {
    const picked = choices[c.key] ?? [];
    if (picked.length !== (c.count ?? 1)) return `Choose ${c.label.toLowerCase()}.`;
  }
  if (trait.id === "natural-weapon") {
    const type = (choices.type ?? [])[0];
    const mastery = (choices.mastery ?? [])[0];
    const m = trait.choices?.[1].options.find((o) => o.id === mastery);
    if (type && m?.only && !m.only.includes(type)) return "The mastery property doesn't match the weapon.";
  }
  return null;
}

/**
 * Adds a trait (or an upgrade) and pays for it. Returns the new sheet and a one-line summary, or null if it
 * is not allowed. `choices` are keyed by the choice key, such as { type: ["claws"] }.
 */
export function addGrowthTrait(
  sheet: PlaySheet,
  id: string,
  choices: Record<string, string[]> = {},
): { sheet: PlaySheet; summary: string } | null {
  const opt = growthOptions(sheet).find((o) => o.id === id);
  if (!opt || opt.blocked) return null;
  const trait = opt.trait;
  if (!opt.isUpgrade && growthChoiceProblem(trait, choices)) return null;

  const next: PlaySheet = structuredClone(sheet);
  const ids = [...(next.hybridTraits ?? []), id];
  next.hybridTraits = ids;
  const allChoices = { ...(next.hybridChoices ?? {}) };
  if (!opt.isUpgrade) {
    for (const c of trait.choices ?? []) allChoices[`${trait.id}:${c.key}`] = choices[c.key] ?? [];
  }
  next.hybridChoices = allChoices;
  next.traitPoints = traitPoints(sheet) - opt.cost;

  const build = { hybridTraits: ids, hybridChoices: allChoices };
  const pb = next.proficiencyBonus;

  // The sheet entry: new, or rewritten with its upgrade
  const entry = hybridSheetEntry(build, trait.id);
  if (entry) {
    const at = next.speciesTraits.findIndex((t) => t.source === "Monster Hybrid" && (t.name === trait.name || t.name.startsWith(`${trait.name} `)));
    const row = { name: entry.name, description: entry.description, source: "Monster Hybrid" };
    if (at >= 0) next.speciesTraits[at] = row;
    else next.speciesTraits.push(row);
  }

  const has = (x: string) => ids.includes(x);
  const sizes = () => {
    // Climbing and swimming speeds follow the walking speed
    next.otherSpeeds = { ...(next.otherSpeeds ?? {}) };
    if (has("wall-crawler")) next.otherSpeeds.climb = next.speed;
    if (has("swimmer")) next.otherSpeeds.swim = next.speed;
  };

  if (!opt.isUpgrade) {
    switch (trait.id) {
      case "night-eyes":
        next.senses = [...next.senses.filter((s) => !s.startsWith("Darkvision")), "Darkvision 60 ft"];
        break;
      case "wings":
        next.otherSpeeds = { ...(next.otherSpeeds ?? {}), fly: 50 };
        break;
      case "wall-crawler":
      case "swimmer":
        sizes();
        break;
      case "long-stride":
        next.speed += 10;
        sizes();
        break;
      case "towering-build":
        next.speed += 5;
        next.size = "Large";
        sizes();
        break;
      case "toughness":
        next.hitPoints.max += next.level;
        next.hitPoints.current += next.level;
        break;
      case "venom-blood":
        next.resistances = [...next.resistances, "Poison"];
        break;
      case "elemental-skin":
        for (const t of choiceOf(build, "elemental-skin", "type")) next.resistances.push(t.charAt(0).toUpperCase() + t.slice(1));
        break;
      case "celestial-ward":
        next.resistances = [...next.resistances, "Necrotic", "Radiant"];
        break;
      case "quick-reflexes":
        next.initiative += pb;
        break;
      case "natural-plating":
        next.armorClass += 3;
        break;
      case "resourceful":
        next.heroicInspiration = true;
        break;
      case "natural-weapon": {
        const type = choiceOf(build, "natural-weapon", "type")[0] ?? "claws";
        const m = Math.max(next.abilities.str.modifier, next.abilities.dex.modifier);
        const attack = {
          name: `Natural Weapon (${type})`,
          attackBonusOrSaveDC: sign(m + pb),
          damage: `${naturalWeaponDie(next.level)}${m === 0 ? "" : sign(m)}`,
          damageType: weaponDamageType(type),
        };
        const at = next.attacks.findIndex((a) => a.name === "Unarmed Strike");
        if (at >= 0) next.attacks[at] = attack;
        else next.attacks.push(attack);
        break;
      }
      case "merry-heart":
        for (const i of choiceOf(build, "merry-heart", "instrument")) {
          if (!next.toolProficiencies.some((x) => x.toLowerCase() === i.toLowerCase())) next.toolProficiencies.push(i);
        }
        break;
      default:
        break;
    }
    // Skill proficiencies from the trait
    const newSkills: string[] = [];
    if (trait.id === "quiet-step") newSkills.push("stealth");
    if (trait.id === "trackers-instinct") newSkills.push(...choiceOf(build, "trackers-instinct", "skill"));
    if (trait.id === "silver-tongue") newSkills.push(...choiceOf(build, "silver-tongue", "skills"));
    if (trait.id === "merry-heart") newSkills.push("performance", "persuasion");
    for (const k of newSkills) {
      if (!(k in SKILLS)) continue;
      const sk = next.skills[k as SkillKey];
      if (!sk.proficient) {
        sk.proficient = true;
        sk.bonus += pb;
      }
    }
  } else if (trait.id === "night-eyes") {
    next.senses = [...next.senses.filter((s) => !s.startsWith("Darkvision")), "Darkvision 120 ft"];
  }
  next.passivePerception = 10 + next.skills.perception.bonus;
  next.passiveInsight = 10 + next.skills.insight.bonus;
  next.passiveInvestigation = 10 + next.skills.investigation.bonus;

  const label = opt.isUpgrade ? `${trait.name} upgrade (${trait.upgrade?.name})` : trait.name;
  return { sheet: next, summary: `New trait: ${label} (${opt.cost} Trait ${opt.cost === 1 ? "Point" : "Points"}).` };
}

/** Called when a hybrid levels up: grants a Trait Point at the right levels. */
export function grantTraitPoint(sheet: PlaySheet): string | null {
  if (!isHybridSheet(sheet) || !TRAIT_POINT_LEVELS.includes(sheet.level)) return null;
  sheet.traitPoints = traitPoints(sheet) + 1;
  return `You earned a Trait Point (you have ${sheet.traitPoints}). Spend it on a new trait with the Trait button, or save up for a stronger one.`;
}
