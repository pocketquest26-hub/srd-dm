/**
 * lib/srd-data.ts
 *
 * Types and data drawn from the D&D System Reference Document 5.2.1.
 *
 * ATTRIBUTION (required by the CC-BY 4.0 license; also show this somewhere
 * visible in the app, e.g. the footer):
 *
 * This work includes material taken from the System Reference Document 5.2.1
 * ("SRD 5.2.1") by Wizards of the Coast LLC, available at
 * https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the
 * Creative Commons Attribution 4.0 International License, available at
 * https://creativecommons.org/licenses/by/4.0/legalcode.
 *
 * Descriptions below are short paraphrases. Numbers (ranges, speeds, dice,
 * levels, costs) follow the SRD.
 */

/* ------------------------------------------------------------------ */
/* Core primitives                                                     */
/* ------------------------------------------------------------------ */

export const ABILITY_KEYS = ["str", "dex", "con", "int", "wis", "cha"] as const;
export type AbilityKey = (typeof ABILITY_KEYS)[number];

export const ABILITY_NAMES: Record<AbilityKey, string> = {
  str: "Strength",
  dex: "Dexterity",
  con: "Constitution",
  int: "Intelligence",
  wis: "Wisdom",
  cha: "Charisma",
};

export const SKILLS = {
  acrobatics: { name: "Acrobatics", ability: "dex" },
  animalHandling: { name: "Animal Handling", ability: "wis" },
  arcana: { name: "Arcana", ability: "int" },
  athletics: { name: "Athletics", ability: "str" },
  deception: { name: "Deception", ability: "cha" },
  history: { name: "History", ability: "int" },
  insight: { name: "Insight", ability: "wis" },
  intimidation: { name: "Intimidation", ability: "cha" },
  investigation: { name: "Investigation", ability: "int" },
  medicine: { name: "Medicine", ability: "wis" },
  nature: { name: "Nature", ability: "int" },
  perception: { name: "Perception", ability: "wis" },
  performance: { name: "Performance", ability: "cha" },
  persuasion: { name: "Persuasion", ability: "cha" },
  religion: { name: "Religion", ability: "int" },
  sleightOfHand: { name: "Sleight of Hand", ability: "dex" },
  stealth: { name: "Stealth", ability: "dex" },
  survival: { name: "Survival", ability: "wis" },
} as const satisfies Record<string, { name: string; ability: AbilityKey }>;
export type SkillKey = keyof typeof SKILLS;

export type Size = "Small" | "Medium" | "Large";

export function abilityModifier(score: number): number {
  return Math.floor((score - 10) / 2);
}

export function proficiencyBonus(level: number): number {
  return Math.floor((level - 1) / 4) + 2;
}

/* ------------------------------------------------------------------ */
/* Species                                                             */
/* ------------------------------------------------------------------ */

/** Plain explanation of Heroic Inspiration, shown on the Resourceful trait and the character sheet. */
export const HEROIC_INSPIRATION_TEXT =
  "Heroic Inspiration is a reward for acting heroically. While you have it, you can spend it right after you roll any die to reroll that die, and you must use the new roll. You can have only one at a time, so you can't gain another until you spend it. The DM can give it to you for brave deeds or great roleplaying.";

export const SPECIES_IDS = [
  "dragonborn",
  "dwarf",
  "elf",
  "gnome",
  "goliath",
  "halfling",
  "human",
  "orc",
  "tiefling",
  "hybrid",
] as const;
/** The species a player can pick from the classic list (the Monster Hybrid is built from traits instead). */
export const CLASSIC_SPECIES_IDS = SPECIES_IDS.filter((id) => id !== "hybrid");
export type SpeciesId = (typeof SPECIES_IDS)[number];

export interface SpeciesTrait {
  name: string;
  description: string;
  /** Character level at which the trait is gained (omit if level 1). */
  level?: number;
}

export interface SpeciesOption {
  id: string;
  name: string;
  description: string;
  damageType?: string;
  darkvision?: number;
  speed?: number;
  resistances?: string[];
  cantrips?: string[];
  /** Spells gained at higher character levels (always prepared, 1 free cast per Long Rest). */
  grantedSpells?: { level: number; spell: string }[];
}

export interface SpeciesOptionGroup {
  /** The trait on the species that asks for this choice. */
  traitName: string;
  prompt: string;
  options: SpeciesOption[];
}

export interface Species {
  id: SpeciesId;
  name: string;
  creatureType: "Humanoid";
  /** Human and Tiefling choose Medium or Small when selecting the species. */
  sizes: Size[];
  heightNote: string;
  speed: number;
  /** Base Darkvision range in feet, or null if none. */
  darkvision: number | null;
  traits: SpeciesTrait[];
  optionGroup?: SpeciesOptionGroup;
  /** Species whose lineage spells use a chosen casting ability (Int, Wis, or Cha). */
  spellcastingAbilityChoices?: AbilityKey[];
}

const DRAGON_ANCESTRY: [string, string][] = [
  ["Black", "Acid"],
  ["Blue", "Lightning"],
  ["Brass", "Fire"],
  ["Bronze", "Lightning"],
  ["Copper", "Acid"],
  ["Gold", "Fire"],
  ["Green", "Poison"],
  ["Red", "Fire"],
  ["Silver", "Cold"],
  ["White", "Cold"],
];

export const SPECIES: Record<SpeciesId, Species> = {
  hybrid: {
    id: "hybrid",
    name: "Monster Hybrid",
    creatureType: "Humanoid",
    sizes: ["Medium", "Small"],
    heightNote: "Small or Medium humanoid, built from traits borrowed from different monsters",
    speed: 30,
    darkvision: null,
    traits: [],
  },
  dragonborn: {
    id: "dragonborn",
    name: "Dragonborn",
    creatureType: "Humanoid",
    sizes: ["Medium"],
    heightNote: "about 5-7 feet tall",
    speed: 30,
    darkvision: 60,
    traits: [
      {
        name: "Draconic Ancestry",
        description:
          "Choose a dragon kind. It sets the damage type of your Breath Weapon and your Damage Resistance.",
      },
      {
        name: "Breath Weapon",
        description:
          "When you take the Attack action, you can replace one attack with a breath: a 15-foot Cone or a 30-foot Line that is 5 feet wide (choose each time). Creatures in the area make a Dexterity save (DC 8 + Con modifier + Proficiency Bonus). Failure: 1d10 damage of your ancestry type; success: half. Damage becomes 2d10 at level 5, 3d10 at level 11, 4d10 at level 17. Uses equal to your Proficiency Bonus; all regained on a Long Rest.",
      },
      {
        name: "Damage Resistance",
        description: "Resistance to the damage type of your Draconic Ancestry.",
      },
      { name: "Darkvision", description: "Darkvision with a range of 60 feet." },
      {
        name: "Draconic Flight",
        level: 5,
        description:
          "As a Bonus Action, sprout spectral wings for 10 minutes (or until retracted or Incapacitated), gaining a Fly Speed equal to your Speed. Once per Long Rest.",
      },
    ],
    optionGroup: {
      traitName: "Draconic Ancestry",
      prompt: "Choose your draconic ancestor.",
      options: DRAGON_ANCESTRY.map(([dragon, damageType]) => ({
        id: dragon.toLowerCase(),
        name: dragon,
        description: `${dragon} dragon ancestry: ${damageType} damage for Breath Weapon and Damage Resistance.`,
        damageType,
        resistances: [damageType],
      })),
    },
  },

  dwarf: {
    id: "dwarf",
    name: "Dwarf",
    creatureType: "Humanoid",
    sizes: ["Medium"],
    heightNote: "about 4-5 feet tall",
    speed: 30,
    darkvision: 120,
    traits: [
      { name: "Darkvision", description: "Darkvision with a range of 120 feet." },
      {
        name: "Dwarven Resilience",
        description:
          "Resistance to Poison damage, and Advantage on saving throws to avoid or end the Poisoned condition.",
      },
      {
        name: "Dwarven Toughness",
        description: "Hit Point maximum increases by 1, and by 1 again each time you gain a level.",
      },
      {
        name: "Stonecunning",
        description:
          "As a Bonus Action, gain Tremorsense (the ability to sense and pinpoint creatures and objects by the vibrations they make through the ground, as long as you and the source are touching the same stone surface, even in darkness or if you cannot see) with a range of 60 feet for 10 minutes, while on or touching a stone surface (natural or worked). Uses equal to your Proficiency Bonus; all regained on a Long Rest.",
      },
    ],
  },

  elf: {
    id: "elf",
    name: "Elf",
    creatureType: "Humanoid",
    sizes: ["Medium"],
    heightNote: "about 5-6 feet tall",
    speed: 30,
    darkvision: 60,
    spellcastingAbilityChoices: ["int", "wis", "cha"],
    traits: [
      { name: "Darkvision", description: "Darkvision with a range of 60 feet." },
      {
        name: "Elven Lineage",
        description:
          "Choose Drow, High Elf, or Wood Elf. You gain the level 1 benefit; at levels 3 and 5 you learn a higher-level spell that is always prepared, castable once per Long Rest without a slot (or with a slot). Spellcasting ability: Intelligence, Wisdom, or Charisma (chosen when you pick the lineage).",
      },
      {
        name: "Fey Ancestry",
        description: "Advantage on saving throws to avoid or end the Charmed condition.",
      },
      {
        name: "Keen Senses",
        description: "Proficiency in your choice of Insight, Perception, or Survival.",
      },
      {
        name: "Trance",
        description:
          "You don't need sleep and magic can't put you to sleep. You can finish a Long Rest in 4 hours of trancelike meditation while remaining conscious.",
      },
    ],
    optionGroup: {
      traitName: "Elven Lineage",
      prompt: "Choose your elven lineage.",
      options: [
        {
          id: "drow",
          name: "Drow",
          description:
            "Darkvision range increases to 120 feet. You know the Dancing Lights cantrip.",
          darkvision: 120,
          cantrips: ["Dancing Lights"],
          grantedSpells: [
            { level: 3, spell: "Faerie Fire" },
            { level: 5, spell: "Darkness" },
          ],
        },
        {
          id: "high-elf",
          name: "High Elf",
          description:
            "You know the Prestidigitation cantrip. After each Long Rest you can replace it with a different cantrip from the Wizard spell list.",
          cantrips: ["Prestidigitation"],
          grantedSpells: [
            { level: 3, spell: "Detect Magic" },
            { level: 5, spell: "Misty Step" },
          ],
        },
        {
          id: "wood-elf",
          name: "Wood Elf",
          description: "Your Speed increases to 35 feet. You know the Druidcraft cantrip.",
          speed: 35,
          cantrips: ["Druidcraft"],
          grantedSpells: [
            { level: 3, spell: "Longstrider" },
            { level: 5, spell: "Pass without Trace" },
          ],
        },
      ],
    },
  },

  gnome: {
    id: "gnome",
    name: "Gnome",
    creatureType: "Humanoid",
    sizes: ["Small"],
    heightNote: "about 3-4 feet tall",
    speed: 30,
    darkvision: 60,
    spellcastingAbilityChoices: ["int", "wis", "cha"],
    traits: [
      { name: "Darkvision", description: "Darkvision with a range of 60 feet." },
      {
        name: "Gnomish Cunning",
        description: "Advantage on Intelligence, Wisdom, and Charisma saving throws.",
      },
      {
        name: "Gnomish Lineage",
        description:
          "Choose Forest Gnome or Rock Gnome. Spellcasting ability: Intelligence, Wisdom, or Charisma (chosen when you pick the lineage).",
      },
    ],
    optionGroup: {
      traitName: "Gnomish Lineage",
      prompt: "Choose your gnomish lineage.",
      options: [
        {
          id: "forest-gnome",
          name: "Forest Gnome",
          description:
            "You know the Minor Illusion cantrip. You always have Speak with Animals prepared and can cast it without a slot a number of times equal to your Proficiency Bonus (regained on a Long Rest); you can also cast it with spell slots.",
          cantrips: ["Minor Illusion"],
        },
        {
          id: "rock-gnome",
          name: "Rock Gnome",
          description:
            "You know the Mending and Prestidigitation cantrips. You can spend 10 minutes casting Prestidigitation to create a Tiny clockwork device (AC 5, 1 HP) that repeats one chosen Prestidigitation effect when a creature uses a Bonus Action to activate it by touch. You can have three devices at a time; each falls apart after 8 hours or when you dismantle it with a touch (Utilize action).",
          cantrips: ["Mending", "Prestidigitation"],
        },
      ],
    },
  },

  goliath: {
    id: "goliath",
    name: "Goliath",
    creatureType: "Humanoid",
    sizes: ["Medium"],
    heightNote: "about 7-8 feet tall",
    speed: 35,
    darkvision: null,
    traits: [
      {
        name: "Giant Ancestry",
        description:
          "Choose one giant-ancestry boon. You can use it a number of times equal to your Proficiency Bonus, regaining all uses on a Long Rest.",
      },
      {
        name: "Large Form",
        level: 5,
        description:
          "As a Bonus Action (with enough room), become Large for 10 minutes or until you end it: Advantage on Strength checks and +10 feet Speed. Once per Long Rest.",
      },
      {
        name: "Powerful Build",
        description:
          "Advantage on ability checks to end the Grappled condition. You count as one size larger for carrying capacity.",
      },
    ],
    optionGroup: {
      traitName: "Giant Ancestry",
      prompt: "Choose your giant ancestry.",
      options: [
        {
          id: "cloud",
          name: "Cloud's Jaunt (Cloud Giant)",
          description: "Bonus Action: teleport up to 30 feet to an unoccupied space you can see.",
        },
        {
          id: "fire",
          name: "Fire's Burn (Fire Giant)",
          description: "When you hit with an attack roll and deal damage, add 1d10 Fire damage.",
          damageType: "Fire",
        },
        {
          id: "frost",
          name: "Frost's Chill (Frost Giant)",
          description:
            "When you hit with an attack roll and deal damage, add 1d6 Cold damage and reduce the target's Speed by 10 feet until the start of your next turn.",
          damageType: "Cold",
        },
        {
          id: "hill",
          name: "Hill's Tumble (Hill Giant)",
          description:
            "When you hit a Large or smaller creature with an attack roll and deal damage, you can give it the Prone condition.",
        },
        {
          id: "stone",
          name: "Stone's Endurance (Stone Giant)",
          description:
            "When you take damage, use a Reaction to roll 1d12, add your Constitution modifier, and reduce the damage by that total.",
        },
        {
          id: "storm",
          name: "Storm's Thunder (Storm Giant)",
          description:
            "When a creature within 60 feet damages you, use a Reaction to deal 1d8 Thunder damage to it.",
          damageType: "Thunder",
        },
      ],
    },
  },

  halfling: {
    id: "halfling",
    name: "Halfling",
    creatureType: "Humanoid",
    sizes: ["Small"],
    heightNote: "about 2-3 feet tall",
    speed: 30,
    darkvision: null,
    traits: [
      {
        name: "Brave",
        description: "Advantage on saving throws to avoid or end the Frightened condition.",
      },
      {
        name: "Halfling Nimbleness",
        description:
          "You can move through the space of any creature one size larger than you, but can't stop in it.",
      },
      {
        name: "Luck",
        description:
          "When you roll a 1 on the d20 of a D20 Test, you can reroll the die and must use the new roll.",
      },
      {
        name: "Naturally Stealthy",
        description:
          "You can take the Hide action even when obscured only by a creature at least one size larger than you.",
      },
    ],
  },

  human: {
    id: "human",
    name: "Human",
    creatureType: "Humanoid",
    sizes: ["Medium", "Small"],
    heightNote: "Medium: about 4-7 feet tall; Small: about 2-4 feet tall (chosen when you select the species)",
    speed: 30,
    darkvision: null,
    traits: [
      {
        name: "Resourceful",
        description: `You gain Heroic Inspiration whenever you finish a Long Rest. ${HEROIC_INSPIRATION_TEXT}`,
      },
      { name: "Skillful", description: "Proficiency in one skill of your choice." },
      {
        name: "Versatile",
        description: "You gain an Origin feat of your choice (Skilled is recommended).",
      },
    ],
  },

  orc: {
    id: "orc",
    name: "Orc",
    creatureType: "Humanoid",
    sizes: ["Medium"],
    heightNote: "about 6-7 feet tall",
    speed: 30,
    darkvision: 120,
    traits: [
      {
        name: "Adrenaline Rush",
        description:
          "Take the Dash action as a Bonus Action and gain Temporary Hit Points equal to your Proficiency Bonus. Uses equal to your Proficiency Bonus; regained on a Short or Long Rest.",
      },
      { name: "Darkvision", description: "Darkvision with a range of 120 feet." },
      {
        name: "Relentless Endurance",
        description:
          "When reduced to 0 Hit Points but not killed outright, you can drop to 1 Hit Point instead. Once per Long Rest.",
      },
    ],
  },

  tiefling: {
    id: "tiefling",
    name: "Tiefling",
    creatureType: "Humanoid",
    sizes: ["Medium", "Small"],
    heightNote: "Medium: about 4-7 feet tall; Small: about 3-4 feet tall (chosen when you select the species)",
    speed: 30,
    darkvision: 60,
    spellcastingAbilityChoices: ["int", "wis", "cha"],
    traits: [
      { name: "Darkvision", description: "Darkvision with a range of 60 feet." },
      {
        name: "Fiendish Legacy",
        description:
          "Choose Abyssal, Chthonic, or Infernal. You gain the level 1 benefit; at levels 3 and 5 you learn a higher-level spell that is always prepared, castable once per Long Rest without a slot (or with a slot). Spellcasting ability: Intelligence, Wisdom, or Charisma (chosen when you pick the legacy).",
      },
      {
        name: "Otherworldly Presence",
        description:
          "You know the Thaumaturgy cantrip, cast with the same spellcasting ability as your Fiendish Legacy.",
      },
    ],
    optionGroup: {
      traitName: "Fiendish Legacy",
      prompt: "Choose your fiendish legacy.",
      options: [
        {
          id: "abyssal",
          name: "Abyssal",
          description: "Resistance to Poison damage. You know the Poison Spray cantrip.",
          resistances: ["Poison"],
          cantrips: ["Poison Spray"],
          grantedSpells: [
            { level: 3, spell: "Ray of Sickness" },
            { level: 5, spell: "Hold Person" },
          ],
        },
        {
          id: "chthonic",
          name: "Chthonic",
          description: "Resistance to Necrotic damage. You know the Chill Touch cantrip.",
          resistances: ["Necrotic"],
          cantrips: ["Chill Touch"],
          grantedSpells: [
            { level: 3, spell: "False Life" },
            { level: 5, spell: "Ray of Enfeeblement" },
          ],
        },
        {
          id: "infernal",
          name: "Infernal",
          description: "Resistance to Fire damage. You know the Fire Bolt cantrip.",
          resistances: ["Fire"],
          cantrips: ["Fire Bolt"],
          grantedSpells: [
            { level: 3, spell: "Hellish Rebuke" },
            { level: 5, spell: "Darkness" },
          ],
        },
      ],
    },
  },
};

/* ------------------------------------------------------------------ */
/* Backgrounds (SRD 5.2.1 contains exactly four)                       */
/* ------------------------------------------------------------------ */

export const BACKGROUND_IDS = ["acolyte", "criminal", "sage", "soldier"] as const;
export type BackgroundId = (typeof BACKGROUND_IDS)[number];

export interface Background {
  id: BackgroundId;
  name: string;
  /** Three abilities: raise one by 2 and another by 1, or all three by 1. Max score 20. */
  abilityScores: [AbilityKey, AbilityKey, AbilityKey];
  originFeat: string;
  skillProficiencies: [SkillKey, SkillKey];
  toolProficiency: string;
  /** Equipment option A; option B is always 50 GP instead. */
  equipmentA: { items: string[]; gp: number };
  equipmentBGp: 50;
}

export const BACKGROUNDS: Record<BackgroundId, Background> = {
  acolyte: {
    id: "acolyte",
    name: "Acolyte",
    abilityScores: ["int", "wis", "cha"],
    originFeat: "Magic Initiate (Cleric)",
    skillProficiencies: ["insight", "religion"],
    toolProficiency: "Calligrapher's Supplies",
    equipmentA: {
      items: ["Calligrapher's Supplies", "Book (prayers)", "Holy Symbol", "Parchment (10 sheets)", "Robe"],
      gp: 8,
    },
    equipmentBGp: 50,
  },
  criminal: {
    id: "criminal",
    name: "Criminal",
    abilityScores: ["dex", "con", "int"],
    originFeat: "Alert",
    skillProficiencies: ["sleightOfHand", "stealth"],
    toolProficiency: "Thieves' Tools",
    equipmentA: {
      items: ["2 Daggers", "Thieves' Tools", "Crowbar", "2 Pouches", "Traveler's Clothes"],
      gp: 16,
    },
    equipmentBGp: 50,
  },
  sage: {
    id: "sage",
    name: "Sage",
    abilityScores: ["con", "int", "wis"],
    originFeat: "Magic Initiate (Wizard)",
    skillProficiencies: ["arcana", "history"],
    toolProficiency: "Calligrapher's Supplies",
    equipmentA: {
      items: ["Quarterstaff", "Calligrapher's Supplies", "Book (history)", "Parchment (8 sheets)", "Robe"],
      gp: 8,
    },
    equipmentBGp: 50,
  },
  soldier: {
    id: "soldier",
    name: "Soldier",
    abilityScores: ["str", "dex", "con"],
    originFeat: "Savage Attacker",
    skillProficiencies: ["athletics", "intimidation"],
    toolProficiency: "One kind of Gaming Set (your choice)",
    equipmentA: {
      items: [
        "Spear",
        "Shortbow",
        "20 Arrows",
        "Gaming Set (same as above)",
        "Healer's Kit",
        "Quiver",
        "Traveler's Clothes",
      ],
      gp: 14,
    },
    equipmentBGp: 50,
  },
};

/** The four Origin feats in SRD 5.2.1. */
export const ORIGIN_FEATS = ["Alert", "Magic Initiate", "Savage Attacker", "Skilled"] as const;
export type OriginFeat = (typeof ORIGIN_FEATS)[number];

/* ------------------------------------------------------------------ */
/* Classes                                                             */
/* ------------------------------------------------------------------ */

export const CLASS_IDS = [
  "barbarian",
  "bard",
  "cleric",
  "druid",
  "fighter",
  "monk",
  "paladin",
  "ranger",
  "rogue",
  "sorcerer",
  "warlock",
  "wizard",
] as const;
export type ClassId = (typeof CLASS_IDS)[number];

export type CasterType = "none" | "full" | "half" | "pact";

export interface ClassInfo {
  id: ClassId;
  name: string;
  description: string;
  hitDie: 6 | 8 | 10 | 12;
  primaryAbilities: AbilityKey[];
  primaryAbilityNote: string;
  savingThrows: [AbilityKey, AbilityKey];
  caster: CasterType;
  spellcastingAbility?: AbilityKey;
  /** The one subclass included in the SRD for this class. */
  srdSubclass: string;
}

export const CLASSES: Record<ClassId, ClassInfo> = {
  barbarian: {
    id: "barbarian",
    name: "Barbarian",
    description: "A fierce warrior who fuels Rage for toughness and heavy melee damage.",
    hitDie: 12,
    primaryAbilities: ["str"],
    primaryAbilityNote: "Strength",
    savingThrows: ["str", "con"],
    caster: "none",
    srdSubclass: "Path of the Berserker",
  },
  bard: {
    id: "bard",
    name: "Bard",
    description: "A charismatic performer who weaves magic through music and words, inspiring allies and casting versatile spells.",
    hitDie: 8,
    primaryAbilities: ["cha"],
    primaryAbilityNote: "Charisma",
    savingThrows: ["dex", "cha"],
    caster: "full",
    spellcastingAbility: "cha",
    srdSubclass: "College of Lore",
  },
  cleric: {
    id: "cleric",
    name: "Cleric",
    description: "A divine spellcaster who channels a deity's power to heal, protect, and smite foes.",
    hitDie: 8,
    primaryAbilities: ["wis"],
    primaryAbilityNote: "Wisdom",
    savingThrows: ["wis", "cha"],
    caster: "full",
    spellcastingAbility: "wis",
    srdSubclass: "Life Domain",
  },
  druid: {
    id: "druid",
    name: "Druid",
    description: "A nature-bound caster who wields primal magic and can transform into animals with Wild Shape.",
    hitDie: 8,
    primaryAbilities: ["wis"],
    primaryAbilityNote: "Wisdom",
    savingThrows: ["int", "wis"],
    caster: "full",
    spellcastingAbility: "wis",
    srdSubclass: "Circle of the Land",
  },
  fighter: {
    id: "fighter",
    name: "Fighter",
    description: "A master of weapons and armor: durable, reliable, and effective in any fight.",
    hitDie: 10,
    primaryAbilities: ["str", "dex"],
    primaryAbilityNote: "Strength or Dexterity",
    savingThrows: ["str", "con"],
    caster: "none",
    srdSubclass: "Champion",
  },
  monk: {
    id: "monk",
    name: "Monk",
    description: "A disciplined martial artist who uses speed, focus, and unarmed strikes.",
    hitDie: 8,
    primaryAbilities: ["dex", "wis"],
    primaryAbilityNote: "Dexterity and Wisdom",
    savingThrows: ["str", "dex"],
    caster: "none",
    srdSubclass: "Warrior of the Open Hand",
  },
  paladin: {
    id: "paladin",
    name: "Paladin",
    description: "An oath-sworn holy warrior who combines heavy armor, martial skill, and divine magic.",
    hitDie: 10,
    primaryAbilities: ["str", "cha"],
    primaryAbilityNote: "Strength and Charisma",
    savingThrows: ["wis", "cha"],
    caster: "half",
    spellcastingAbility: "cha",
    srdSubclass: "Oath of Devotion",
  },
  ranger: {
    id: "ranger",
    name: "Ranger",
    description: "A wilderness hunter and tracker who blends martial skill with nature magic.",
    hitDie: 10,
    primaryAbilities: ["dex", "wis"],
    primaryAbilityNote: "Dexterity and Wisdom",
    savingThrows: ["str", "dex"],
    caster: "half",
    spellcastingAbility: "wis",
    srdSubclass: "Hunter",
  },
  rogue: {
    id: "rogue",
    name: "Rogue",
    description: "A stealthy, precise skirmisher who excels at skills and devastating Sneak Attacks.",
    hitDie: 8,
    primaryAbilities: ["dex"],
    primaryAbilityNote: "Dexterity",
    savingThrows: ["dex", "int"],
    caster: "none",
    srdSubclass: "Thief",
  },
  sorcerer: {
    id: "sorcerer",
    name: "Sorcerer",
    description: "An innate caster whose magic comes from bloodline or power, shaped with Metamagic.",
    hitDie: 6,
    primaryAbilities: ["cha"],
    primaryAbilityNote: "Charisma",
    savingThrows: ["con", "cha"],
    caster: "full",
    spellcastingAbility: "cha",
    srdSubclass: "Draconic Sorcery",
  },
  warlock: {
    id: "warlock",
    name: "Warlock",
    description: "A caster empowered by a pact with a powerful entity, using Pact Magic and Eldritch Invocations.",
    hitDie: 8,
    primaryAbilities: ["cha"],
    primaryAbilityNote: "Charisma",
    savingThrows: ["wis", "cha"],
    caster: "pact",
    spellcastingAbility: "cha",
    srdSubclass: "Fiend Patron",
  },
  wizard: {
    id: "wizard",
    name: "Wizard",
    description: "A scholarly caster with the broadest spell list, learning spells through a spellbook.",
    hitDie: 6,
    primaryAbilities: ["int"],
    primaryAbilityNote: "Intelligence",
    savingThrows: ["int", "wis"],
    caster: "full",
    spellcastingAbility: "int",
    srdSubclass: "Evoker",
  },
};

/* ------------------------------------------------------------------ */
/* Ability score generation                                            */
/* ------------------------------------------------------------------ */

/** Standard Array: assign each value to one ability. */
export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8] as const;

/**
 * Point Buy: 27 points; every ability starts at 8 and the highest
 * purchasable score is 15 (before background adjustments).
 */
export const POINT_BUY = {
  totalPoints: 27,
  minScore: 8,
  maxScore: 15,
  costs: {
    8: 0,
    9: 1,
    10: 2,
    11: 3,
    12: 4,
    13: 5,
    14: 7,
    15: 9,
  } as Record<number, number>,
} as const;

export function pointBuyCost(score: number): number | null {
  const cost = POINT_BUY.costs[score];
  return cost === undefined ? null : cost;
}

export function pointBuyTotal(scores: Record<AbilityKey, number>): number | null {
  let total = 0;
  for (const key of ABILITY_KEYS) {
    const cost = pointBuyCost(scores[key]);
    if (cost === null) return null;
    total += cost;
  }
  return total;
}

export function isValidPointBuy(scores: Record<AbilityKey, number>): boolean {
  const total = pointBuyTotal(scores);
  return total !== null && total <= POINT_BUY.totalPoints;
}

/* ------------------------------------------------------------------ */
/* CharacterSheet                                                      */
/* ------------------------------------------------------------------ */

export type SpellLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export interface AbilityEntry {
  score: number;
  modifier: number;
  saveProficient: boolean;
  saveBonus: number;
}

export interface SkillEntry {
  proficient: boolean;
  expertise: boolean;
  bonus: number;
}

export interface AttackEntry {
  name: string;
  /** Attack bonus, or the save DC for save-based entries. */
  attackBonusOrSaveDC: string;
  damage: string;
  damageType: string;
  notes?: string;
  /** Weapon Mastery property, if you have mastery with this weapon. */
  mastery?: string;
}

export interface FeatureEntry {
  name: string;
  description: string;
  source?: string;
  /** Limited-use tracking, e.g. Rage uses. */
  uses?: { max: number; current: number; recharge: "Short Rest" | "Long Rest" | "Other" };
}

export interface EquipmentItem {
  name: string;
  quantity: number;
  equipped?: boolean;
  notes?: string;
  /** Weight of one in pounds, set by the game or the Dungeon Master when it is not in the SRD table. */
  weight?: number;
  /** Name of the bag of holding (or similar container) this item is kept in. */
  storedIn?: string;
  /** Extra weight in pounds the party can carry because of this item (a cart, a pack animal). */
  capacity?: number;
  /** Kind of item shown in the Inventory (Weapon, Armor, Quest Item, Junk, ...). The game guesses it when missing. */
  category?: string;
  /** What a magic or special item does (damage, abilities, modifiers), written by the Dungeon Master. */
  details?: string;
  /** The player has marked this item to sell to the next merchant. */
  forSale?: boolean;
  /** A dragon has marked this item to be put in its hoard the next time it enters its lair. */
  forHoard?: boolean;
  /** The player has marked this stack to put in the camp or base storage the next time the party is there. */
  forStore?: boolean;
  /** The player has marked this stack in the camp or base storage to come back into the pack the next time the party is there. */
  forTake?: boolean;
  /** When only part of a stack is marked for sale or the hoard: how many. Missing means the whole stack. */
  markQty?: number;
  /** Rarity of a magic item, as the SRD names them. Missing means an ordinary item. */
  rarity?: string;
  /** A horse or other mount left behind: where it is tied up or kept. While set, it adds no carrying capacity. */
  tiedAt?: string;
}

export interface SpellEntry {
  /** 0 for cantrips. */
  level: 0 | SpellLevel;
  name: string;
  prepared?: boolean;
  concentration?: boolean;
  ritual?: boolean;
  material?: boolean;
  notes?: string;
}

/** Present only for characters who can cast spells (omit for non-casters). */
export interface SpellcastingSection {
  ability: AbilityKey;
  modifier: number;
  saveDC: number;
  attackBonus: number;
  /** Spell slots (or Pact Magic slots for Warlocks), by spell level. */
  slots: Record<SpellLevel, { total: number; expended: number }>;
  spells: SpellEntry[];
}

export interface CharacterSheet {
  id: string;

  /* Identity */
  name: string;
  classId: ClassId;
  subclass?: string;
  level: number;
  xp: number;
  speciesId: SpeciesId;
  /** Chosen lineage / ancestry / legacy option id, if the species has one. */
  speciesOptionId?: string;
  /** Monster Hybrid only: the chosen trait ids (an id ending in "+" is that trait's upgrade) and their choices. */
  hybridTraits?: string[];
  hybridChoices?: Record<string, string[]>;
  size: Size;
  creatureType: "Humanoid";
  backgroundId: BackgroundId;
  alignment: string;
  languages: string[];

  /* Core numbers */
  heroicInspiration: boolean;
  proficiencyBonus: number;
  abilities: Record<AbilityKey, AbilityEntry>;
  skills: Record<SkillKey, SkillEntry>;
  passivePerception: number;
  passiveInsight: number;
  passiveInvestigation: number;

  /* Combat */
  armorClass: number;
  shieldEquipped: boolean;
  /** Set once the class starting gear has been given to a character made before it existed. */
  startingGearGranted?: boolean;
  initiative: number;
  speed: number;
  /** Other movement, e.g. { fly: 30 }, in feet. */
  otherSpeeds?: Record<string, number>;
  senses: string[];
  resistances: string[];
  hitPoints: { max: number; current: number; temporary: number };
  hitDice: { die: 6 | 8 | 10 | 12; total: number; spent: number }[];
  deathSaves: { successes: 0 | 1 | 2 | 3; failures: 0 | 1 | 2 | 3 };
  exhaustionLevel: number;
  conditions: string[];
  attacks: AttackEntry[];
  weaponMasteries: string[];

  /* Features and training */
  classFeatures: FeatureEntry[];
  speciesTraits: FeatureEntry[];
  feats: FeatureEntry[];
  armorTraining: { light: boolean; medium: boolean; heavy: boolean; shields: boolean };
  weaponProficiencies: string[];
  toolProficiencies: string[];

  /* Equipment */
  equipment: EquipmentItem[];
  /** Up to 3 attuned magic items. */
  attunedItems: string[];
  coins: { cp: number; sp: number; ep: number; gp: number; pp: number };

  /* Story */
  appearance: string;
  backstoryAndPersonality: string;
  /** Imported heroes only: what the character has already accomplished, written by the player. */
  deeds?: string;
  /** Imported heroes only: things the game could not turn into rules (for example items or spells outside the SRD). */
  importNotes?: string[];

  /* Spellcasting: omit entirely for non-casters */
  spellcasting?: SpellcastingSection;
}