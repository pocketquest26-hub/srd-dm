/**
 * lib/feats.ts
 *
 * Feats from the SRD 5.2.1 that a character can pick during play:
 * Fighting Style feats, the General feats offered at Ability Score
 * Improvement levels, and Epic Boon feats. Descriptions are short summaries.
 */

import type { AbilityKey, ClassId } from "@/lib/srd-data";

export interface FeatDef {
  name: string;
  description: string;
}

/* ------------------------------------------------------------------ */
/* Fighting Style feats                                                */
/* ------------------------------------------------------------------ */

export const FIGHTING_STYLES: FeatDef[] = [
  {
    name: "Archery",
    description: "You gain a +2 bonus to attack rolls you make with Ranged weapons.",
  },
  {
    name: "Defense",
    description: "While you are wearing Light, Medium, or Heavy armor, you gain a +1 bonus to Armor Class.",
  },
  {
    name: "Great Weapon Fighting",
    description:
      "When you roll a 1 or 2 on a damage die for an attack with a Melee weapon that you are wielding with two hands, you can treat the roll as a 3. The weapon must have the Two-Handed or Versatile property.",
  },
  {
    name: "Two-Weapon Fighting",
    description:
      "When you make the extra attack of the Light weapon property, you can add your ability modifier to the damage of that attack if you are not already adding it.",
  },
];

/** The Paladin and Ranger can take a spell option instead of a Fighting Style feat. */
export interface WarriorOption {
  name: string;
  list: "cleric" | "druid";
  ability: "Charisma" | "Wisdom";
  description: string;
}

export function warriorOption(classId: ClassId): WarriorOption | null {
  if (classId === "paladin") {
    return {
      name: "Blessed Warrior",
      list: "cleric",
      ability: "Charisma",
      description:
        "Instead of a Fighting Style feat, you learn two Cleric cantrips of your choice. They count as Paladin spells for you, and Charisma is your spellcasting ability for them. Whenever you gain a Paladin level, you can replace one of these cantrips with another Cleric cantrip.",
    };
  }
  if (classId === "ranger") {
    return {
      name: "Druidic Warrior",
      list: "druid",
      ability: "Wisdom",
      description:
        "Instead of a Fighting Style feat, you learn two Druid cantrips of your choice. They count as Ranger spells for you, and Wisdom is your spellcasting ability for them. Whenever you gain a Ranger level, you can replace one of these cantrips with another Druid cantrip.",
    };
  }
  return null;
}

/** True when taking this level in this class grants a Fighting Style (Champion's Additional Fighting Style at Fighter 7). */
export function grantsFightingStyle(classId: ClassId, classLevel: number): boolean {
  if (classId === "fighter") return classLevel === 1 || classLevel === 7;
  if (classId === "paladin" || classId === "ranger") return classLevel === 2;
  return false;
}

/* ------------------------------------------------------------------ */
/* Feats you can take instead of an Ability Score Improvement          */
/* ------------------------------------------------------------------ */

export const GRAPPLER: FeatDef = {
  name: "Grappler",
  description:
    "Increase your Strength or Dexterity by 1 (maximum 20). Punch and Grab: when you hit with an Unarmed Strike as part of the Attack action, you can use both the Damage and Grapple options (once per turn). Attack Advantage: you have Advantage on attack rolls against a creature Grappled by you. Fast Wrestler: you do not spend extra movement to move a Grappled creature that is your size or smaller.",
};

/** Origin feats can also be taken at an Ability Score Improvement level. Magic Initiate needs spell choices that are not built yet. */
export const ASI_ORIGIN_FEATS: FeatDef[] = [
  {
    name: "Alert",
    description:
      "Initiative Proficiency: you add your Proficiency Bonus to Initiative rolls. Initiative Swap: right after you roll Initiative, you can swap Initiative with a willing ally in the same combat (neither of you can be Incapacitated).",
  },
  {
    name: "Savage Attacker",
    description:
      "Once per turn when you hit a target with a weapon, you can roll the weapon's damage dice twice and use either roll.",
  },
  {
    name: "Skilled",
    description:
      "You gain proficiency in any combination of three skills or tools of your choice. (You can take this feat more than once.)",
  },
];

export const REPEATABLE_FEATS = ["Skilled", "Ability Score Improvement"];

/* ------------------------------------------------------------------ */
/* Epic Boon feats (level 19)                                          */
/* ------------------------------------------------------------------ */

export interface EpicBoon extends FeatDef {
  /** Abilities the +1 can go to. */
  abilities: AbilityKey[];
  needsSpellcasting?: boolean;
}

const ALL_ABILITIES: AbilityKey[] = ["str", "dex", "con", "int", "wis", "cha"];

export const EPIC_BOONS: EpicBoon[] = [
  {
    name: "Boon of Combat Prowess",
    abilities: ALL_ABILITIES,
    description:
      "Increase one ability score by 1 (maximum 30). Peerless Aim: when you miss with an attack roll, you can hit instead. Once you use this, you can't do so again until the start of your next turn.",
  },
  {
    name: "Boon of Dimensional Travel",
    abilities: ALL_ABILITIES,
    description:
      "Increase one ability score by 1 (maximum 30). Blink Steps: immediately after you take the Attack action or the Magic action, you can teleport up to 30 feet to an unoccupied space you can see.",
  },
  {
    name: "Boon of Fate",
    abilities: ALL_ABILITIES,
    description:
      "Increase one ability score by 1 (maximum 30). Improve Fate: when you or another creature within 60 feet of you succeeds on or fails a D20 Test, you can roll 2d4 and apply the total as a bonus or penalty to the d20 roll. You regain this use when you roll Initiative or finish a Short or Long Rest.",
  },
  {
    name: "Boon of Irresistible Offense",
    abilities: ["str", "dex"],
    description:
      "Increase your Strength or Dexterity by 1 (maximum 30). Overcome Defenses: your Bludgeoning, Piercing, and Slashing damage ignores Resistance. Overwhelming Strike: when you roll a 20 on the d20 for an attack roll, you can deal extra damage equal to the ability score increase from this feat, of the same type as the attack.",
  },
  {
    name: "Boon of the Night Spirit",
    abilities: ALL_ABILITIES,
    description:
      "Increase one ability score by 1 (maximum 30). Merge with Shadows: while in Dim Light or Darkness, you can take a Bonus Action to give yourself the Invisible condition, which ends when you take an action, Bonus Action, or Reaction. Shadowy Form: while in Dim Light or Darkness, you have Resistance to all damage except Psychic and Radiant.",
  },
  {
    name: "Boon of Spell Recall",
    abilities: ["int", "wis", "cha"],
    needsSpellcasting: true,
    description:
      "Requires the Spellcasting feature. Increase your Intelligence, Wisdom, or Charisma by 1 (maximum 30). Free Casting: whenever you cast a spell with a level 1 to 4 spell slot, roll 1d4. If the roll equals the slot's level, the slot is not expended.",
  },
  {
    name: "Boon of Truesight",
    abilities: ALL_ABILITIES,
    description:
      "Increase one ability score by 1 (maximum 30). You have Truesight with a range of 60 feet.",
  },
];
