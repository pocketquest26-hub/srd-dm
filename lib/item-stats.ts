/**
 * lib/item-stats.ts
 *
 * One-line "what it does" text for ordinary SRD 5.2.1 gear: weapon damage and properties, armor AC,
 * potions and a few common magic items. Used by the Inventory when the DM has not written its own details.
 * A "+1" style bonus in the name is added to the line. Written from the SRD equipment tables;
 * spot-check against the SRD text.
 */

// name: [damage, properties and mastery]
const WEAPONS: Record<string, [string, string]> = {
  club: ["1d4 bludgeoning", "Light. Mastery: Slow"],
  dagger: ["1d4 piercing", "Finesse, Light, Thrown (20/60). Mastery: Nick"],
  greatclub: ["1d8 bludgeoning", "Two-Handed. Mastery: Push"],
  handaxe: ["1d6 slashing", "Light, Thrown (20/60). Mastery: Vex"],
  javelin: ["1d6 piercing", "Thrown (30/120). Mastery: Slow"],
  "light hammer": ["1d4 bludgeoning", "Light, Thrown (20/60). Mastery: Nick"],
  mace: ["1d6 bludgeoning", "Mastery: Sap"],
  quarterstaff: ["1d6 bludgeoning (1d8 two-handed)", "Versatile. Mastery: Topple"],
  sickle: ["1d4 slashing", "Light. Mastery: Nick"],
  spear: ["1d6 piercing (1d8 two-handed)", "Thrown (20/60), Versatile. Mastery: Sap"],
  dart: ["1d4 piercing", "Finesse, Thrown (20/60). Mastery: Vex"],
  "light crossbow": ["1d8 piercing", "Ammunition (80/320), Loading, Two-Handed. Mastery: Slow"],
  shortbow: ["1d6 piercing", "Ammunition (80/320), Two-Handed. Mastery: Vex"],
  sling: ["1d4 bludgeoning", "Ammunition (30/120). Mastery: Slow"],
  battleaxe: ["1d8 slashing (1d10 two-handed)", "Versatile. Mastery: Topple"],
  flail: ["1d8 bludgeoning", "Mastery: Sap"],
  glaive: ["1d10 slashing", "Heavy, Reach, Two-Handed. Mastery: Graze"],
  greataxe: ["1d12 slashing", "Heavy, Two-Handed. Mastery: Cleave"],
  greatsword: ["2d6 slashing", "Heavy, Two-Handed. Mastery: Graze"],
  halberd: ["1d10 slashing", "Heavy, Reach, Two-Handed. Mastery: Cleave"],
  lance: ["1d10 piercing", "Heavy, Reach, Two-Handed unless mounted. Mastery: Topple"],
  longsword: ["1d8 slashing (1d10 two-handed)", "Versatile. Mastery: Sap"],
  maul: ["2d6 bludgeoning", "Heavy, Two-Handed. Mastery: Topple"],
  morningstar: ["1d8 piercing", "Mastery: Sap"],
  pike: ["1d10 piercing", "Heavy, Reach, Two-Handed. Mastery: Push"],
  rapier: ["1d8 piercing", "Finesse. Mastery: Vex"],
  scimitar: ["1d6 slashing", "Finesse, Light. Mastery: Nick"],
  shortsword: ["1d6 piercing", "Finesse, Light. Mastery: Vex"],
  trident: ["1d8 piercing (1d10 two-handed)", "Thrown (20/60), Versatile. Mastery: Topple"],
  "war pick": ["1d8 piercing (1d10 two-handed)", "Versatile. Mastery: Sap"],
  warhammer: ["1d8 bludgeoning (1d10 two-handed)", "Versatile. Mastery: Push"],
  whip: ["1d4 slashing", "Finesse, Reach. Mastery: Slow"],
  blowgun: ["1 piercing", "Ammunition (25/100), Loading. Mastery: Vex"],
  "hand crossbow": ["1d6 piercing", "Ammunition (30/120), Light, Loading. Mastery: Vex"],
  "heavy crossbow": ["1d10 piercing", "Ammunition (100/400), Heavy, Loading, Two-Handed. Mastery: Push"],
  longbow: ["1d8 piercing", "Ammunition (150/600), Heavy, Two-Handed. Mastery: Slow"],
  musket: ["1d12 piercing", "Ammunition (40/120), Loading, Two-Handed. Mastery: Slow"],
  pistol: ["1d10 piercing", "Ammunition (30/90), Loading. Mastery: Vex"],
};

// name: [AC text, extra note, base AC number for bonus math is not needed]
const ARMOR: Record<string, string> = {
  "padded armor": "AC 11 + Dex. Stealth disadvantage. Light armor",
  "leather armor": "AC 11 + Dex. Light armor",
  "studded leather armor": "AC 12 + Dex. Light armor",
  "hide armor": "AC 12 + Dex (max 2). Medium armor",
  "chain shirt": "AC 13 + Dex (max 2). Medium armor",
  "scale mail": "AC 14 + Dex (max 2). Stealth disadvantage. Medium armor",
  breastplate: "AC 14 + Dex (max 2). Medium armor",
  "half plate armor": "AC 15 + Dex (max 2). Stealth disadvantage. Medium armor",
  "ring mail": "AC 14. Stealth disadvantage. Heavy armor",
  "chain mail": "AC 16. Needs Str 13. Stealth disadvantage. Heavy armor",
  "splint armor": "AC 17. Needs Str 15. Stealth disadvantage. Heavy armor",
  "plate armor": "AC 18. Needs Str 15. Stealth disadvantage. Heavy armor",
  shield: "+2 AC while held in one hand",
};

const ARMOR_ALIASES: Record<string, string> = {
  padded: "padded armor", leather: "leather armor", "studded leather": "studded leather armor",
  hide: "hide armor", "half plate": "half plate armor", splint: "splint armor", plate: "plate armor",
};

const OTHER: Record<string, string> = {
  "potion of greater healing": "Drink (Bonus Action): regain 4d4 + 4 HP",
  "potion of superior healing": "Drink (Bonus Action): regain 8d4 + 8 HP",
  "potion of supreme healing": "Drink (Bonus Action): regain 10d4 + 20 HP",
  "potion of healing": "Drink (Bonus Action): regain 2d4 + 2 HP",
  "bag of holding": "Holds up to 500 lb (64 cu ft) while weighing 15 lb. Contents do not add to your load",
  "handy haversack": "Holds up to 120 lb in three pouches while weighing 5 lb. Contents do not add to your load",
  "healer's kit": "Ten uses. Stabilize a creature at 0 HP without a Medicine check",
  "holy water": "Thrown: a fiend or undead takes 2d8 radiant damage",
  "thieves' tools": "Needed to pick locks and disarm traps (proficiency adds your bonus)",
  torch: "Bright light 20 ft, dim 20 ft more, for 1 hour. 1 fire damage if used as a weapon",
  lantern: "Bright light 30 ft, dim 30 ft more, for 6 hours per pint of oil",
  "hooded lantern": "Bright light 30 ft, dim 30 ft more, for 6 hours per pint of oil. Hood dims it",
  "bullseye lantern": "Bright 60 ft cone, dim 60 ft more, for 6 hours per pint of oil",
  rope: "50 feet. Holds 3,000 lb. Burst DC 17",
  "climber's kit": "Pitons, boots, gloves and harness: anchor yourself to avoid falling",
  rations: "One day of food",
  waterskin: "Holds 4 pints of liquid",
  "spellbook": "Holds a wizard's spells",
  "holy symbol": "A spellcasting focus for clerics and paladins",
  "component pouch": "A spellcasting focus that replaces material components without a cost",
};

function clean(name: string): string {
  return name.toLowerCase().replace(/\(.*?\)/g, " ").replace(/^\d{1,3}\s+/, "").replace(/\s+/g, " ").trim();
}

function find<T>(table: Record<string, T>, name: string): T | null {
  if (name in table) return table[name];
  let best: string | null = null;
  for (const key of Object.keys(table)) {
    const re = new RegExp(`(^|\\W)${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(s|es)?($|\\W)`);
    if (re.test(name) && (!best || key.length > best.length)) best = key;
  }
  return best ? table[best] : null;
}

/** A short line on what the item does, or null when it is not a known SRD item. */
export function srdItemStats(rawName: string): string | null {
  const name = clean(rawName);
  const bonusMatch = /\+\s?([1-3])\b/.exec(rawName);
  const bonus = bonusMatch ? Number(bonusMatch[1]) : 0;

  // Potions and other special items first (a "potion of healing" must not match anything else)
  const other = find(OTHER, name);
  if (other) return other;

  // Armor before weapons ("ring mail" and "chain shirt" must not look like something else)
  const armorName = ARMOR_ALIASES[name] ?? name;
  const armor = find(ARMOR, armorName);
  if (armor) return bonus ? `${armor}. +${bonus} to AC` : armor;

  const weapon = find(WEAPONS, name);
  if (weapon) {
    const plus = bonus ? ` (+${bonus} to attack and damage)` : "";
    return `${weapon[0]}${plus}. ${weapon[1]}`;
  }
  return null;
}
