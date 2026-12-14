/**
 * lib/class-gear.ts
 *
 * Class starting equipment from the SRD 5.2.1 (each class page, "Starting Equipment"), plus helpers
 * that work out armor class from worn armor and a shield, and weapon attack lines.
 * Written from the SRD class pages; spot-check against the SRD text.
 */
import type { ClassId, EquipmentItem, AttackEntry, CharacterSheet } from "@/lib/srd-data";

export interface GearItem {
  name: string;
  quantity?: number;
  /** Worn or wielded from the start. */
  equipped?: boolean;
  /** Weight of one, for items the weight table does not know. */
  weight?: number;
  category?: string;
}

export interface GearOption {
  /** "A", "B" or "C" as the SRD lists it. */
  id: "A" | "B" | "C";
  items: GearItem[];
  gp: number;
}

const w = (name: string, extra: Partial<GearItem> = {}): GearItem => ({ name, category: "Weapon", ...extra });
const a = (name: string, extra: Partial<GearItem> = {}): GearItem => ({ name, category: "Armor", equipped: true, ...extra });
const g = (name: string, quantity = 1, extra: Partial<GearItem> = {}): GearItem => ({ name, quantity, ...extra });
const gold = (id: "A" | "B" | "C", gp: number): GearOption => ({ id, items: [], gp });

export const CLASS_GEAR: Record<ClassId, GearOption[]> = {
  barbarian: [
    { id: "A", gp: 15, items: [w("Greataxe", { equipped: true }), w("Handaxe", { quantity: 4 }), g("Explorer's Pack")] },
    gold("B", 75),
  ],
  bard: [
    { id: "A", gp: 19, items: [a("Leather Armor"), w("Dagger", { quantity: 2 }), g("Musical Instrument", 1, { weight: 2 }), g("Entertainer's Pack")] },
    gold("B", 90),
  ],
  cleric: [
    { id: "A", gp: 7, items: [a("Chain Shirt"), a("Shield"), w("Mace", { equipped: true }), g("Holy Symbol"), g("Priest's Pack")] },
    gold("B", 110),
  ],
  druid: [
    {
      id: "A",
      gp: 9,
      items: [
        a("Leather Armor"),
        a("Shield"),
        w("Sickle", { equipped: true }),
        g("Quarterstaff (Druidic Focus)", 1, { category: "Weapon", weight: 4 }),
        g("Explorer's Pack"),
        g("Herbalism Kit"),
      ],
    },
    gold("B", 50),
  ],
  fighter: [
    {
      id: "A",
      gp: 4,
      items: [a("Chain Mail"), w("Greatsword", { equipped: true }), w("Flail"), w("Javelin", { quantity: 8 }), g("Dungeoneer's Pack")],
    },
    {
      id: "B",
      gp: 11,
      items: [
        a("Studded Leather Armor"),
        w("Scimitar", { equipped: true }),
        w("Shortsword"),
        w("Longbow", { equipped: true }),
        g("Arrow", 20, { category: "Ammunition" }),
        g("Quiver"),
        g("Dungeoneer's Pack"),
      ],
    },
    gold("C", 155),
  ],
  monk: [
    { id: "A", gp: 11, items: [w("Spear", { equipped: true }), w("Dagger", { quantity: 5 }), g("Artisan's Tools", 1, { weight: 5 }), g("Explorer's Pack")] },
    gold("B", 50),
  ],
  paladin: [
    {
      id: "A",
      gp: 9,
      items: [a("Chain Mail"), a("Shield"), w("Longsword", { equipped: true }), w("Javelin", { quantity: 6 }), g("Holy Symbol"), g("Priest's Pack")],
    },
    gold("B", 150),
  ],
  ranger: [
    {
      id: "A",
      gp: 7,
      items: [
        a("Studded Leather Armor"),
        w("Scimitar", { equipped: true }),
        w("Shortsword"),
        w("Longbow", { equipped: true }),
        g("Arrow", 20, { category: "Ammunition" }),
        g("Quiver"),
        g("Sprig of Mistletoe (Druidic Focus)", 1, { weight: 0 }),
        g("Explorer's Pack"),
      ],
    },
    gold("B", 150),
  ],
  rogue: [
    {
      id: "A",
      gp: 8,
      items: [
        a("Leather Armor"),
        w("Dagger", { quantity: 2 }),
        w("Shortsword", { equipped: true }),
        w("Shortbow"),
        g("Arrow", 20, { category: "Ammunition" }),
        g("Quiver"),
        g("Thieves' Tools"),
        g("Burglar's Pack"),
      ],
    },
    gold("B", 100),
  ],
  sorcerer: [
    {
      id: "A",
      gp: 28,
      items: [w("Spear", { equipped: true }), w("Dagger", { quantity: 2 }), g("Crystal (Arcane Focus)", 1, { weight: 1 }), g("Dungeoneer's Pack")],
    },
    gold("B", 50),
  ],
  warlock: [
    {
      id: "A",
      gp: 15,
      items: [
        a("Leather Armor"),
        w("Sickle", { equipped: true }),
        w("Dagger", { quantity: 2 }),
        g("Orb (Arcane Focus)", 1, { weight: 3 }),
        g("Book (Occult Lore)"),
        g("Scholar's Pack"),
      ],
    },
    gold("B", 100),
  ],
  wizard: [
    {
      id: "A",
      gp: 5,
      items: [
        w("Dagger", { quantity: 2 }),
        g("Quarterstaff (Arcane Focus)", 1, { category: "Weapon", weight: 4, equipped: true }),
        g("Robe", 1, { equipped: true, category: "Clothing" }),
        g("Spellbook"),
        g("Scholar's Pack"),
      ],
    },
    gold("B", 55),
  ],
};

export function gearOptions(classId: ClassId): GearOption[] {
  return CLASS_GEAR[classId] ?? [];
}

export function gearOption(classId: ClassId, id: string): GearOption {
  const list = gearOptions(classId);
  return list.find((o) => o.id === id) ?? list[0] ?? { id: "A", items: [], gp: 0 };
}

export function describeGear(option: GearOption): string {
  if (option.items.length === 0) return `${option.gp} GP`;
  const names = option.items.map((i) => ((i.quantity ?? 1) > 1 ? `${i.quantity} ${i.name}s` : i.name));
  return `${names.join(", ")}, ${option.gp} GP`;
}

export function toEquipment(items: GearItem[]): EquipmentItem[] {
  return items.map((i) => ({
    name: i.name,
    quantity: i.quantity ?? 1,
    ...(i.equipped ? { equipped: true } : {}),
    ...(i.weight !== undefined ? { weight: i.weight } : {}),
    ...(i.category ? { category: i.category } : {}),
  }));
}

// ---------- Armor class ----------

type ArmorRule = { base: number; dex: "full" | "max2" | "none"; kind: "light" | "medium" | "heavy" };

const ARMOR: Record<string, ArmorRule> = {
  "padded armor": { base: 11, dex: "full", kind: "light" },
  "leather armor": { base: 11, dex: "full", kind: "light" },
  "studded leather armor": { base: 12, dex: "full", kind: "light" },
  "hide armor": { base: 12, dex: "max2", kind: "medium" },
  "chain shirt": { base: 13, dex: "max2", kind: "medium" },
  "scale mail": { base: 14, dex: "max2", kind: "medium" },
  breastplate: { base: 14, dex: "max2", kind: "medium" },
  "half plate armor": { base: 15, dex: "max2", kind: "medium" },
  "ring mail": { base: 14, dex: "none", kind: "heavy" },
  "chain mail": { base: 16, dex: "none", kind: "heavy" },
  "splint armor": { base: 17, dex: "none", kind: "heavy" },
  "plate armor": { base: 18, dex: "none", kind: "heavy" },
};

const key = (n: string) => n.trim().toLowerCase();

/** Finds the body armor among equipment that is marked equipped. */
function wornArmor(equipment: EquipmentItem[]): ArmorRule | null {
  for (const e of equipment) {
    if (!e.equipped) continue;
    const rule = ARMOR[key(e.name)];
    if (rule) return rule;
  }
  return null;
}

export function hasShield(equipment: EquipmentItem[]): boolean {
  return equipment.some((e) => e.equipped && key(e.name) === "shield");
}

/** Armor class from worn armor, a shield, Dexterity, and an optional Unarmored Defense bonus ability modifier. */
export function computeArmorClass(equipment: EquipmentItem[], dexMod: number, unarmoredBonus?: number): number {
  const armor = wornArmor(equipment);
  const shield = hasShield(equipment) ? 2 : 0;
  if (!armor) return 10 + dexMod + (unarmoredBonus ?? 0) + shield;
  const dex = armor.dex === "full" ? dexMod : armor.dex === "max2" ? Math.min(2, dexMod) : 0;
  return armor.base + dex + shield;
}

// ---------- Attacks ----------

// name: [damage dice, damage type, finesse, ranged]
const WEAPON_ATTACKS: Record<string, [string, string, boolean, boolean]> = {
  dagger: ["1d4", "Piercing", true, false],
  handaxe: ["1d6", "Slashing", false, false],
  javelin: ["1d6", "Piercing", false, false],
  mace: ["1d6", "Bludgeoning", false, false],
  quarterstaff: ["1d6", "Bludgeoning", false, false],
  sickle: ["1d4", "Slashing", false, false],
  spear: ["1d6", "Piercing", false, false],
  shortbow: ["1d6", "Piercing", false, true],
  flail: ["1d8", "Bludgeoning", false, false],
  greataxe: ["1d12", "Slashing", false, false],
  greatsword: ["2d6", "Slashing", false, false],
  longsword: ["1d8", "Slashing", false, false],
  scimitar: ["1d6", "Slashing", true, false],
  shortsword: ["1d6", "Piercing", true, false],
  longbow: ["1d8", "Piercing", false, true],
  club: ["1d4", "Bludgeoning", false, false],
  rapier: ["1d8", "Piercing", true, false],
  warhammer: ["1d8", "Bludgeoning", false, false],
  battleaxe: ["1d8", "Slashing", false, false],
  "light crossbow": ["1d8", "Piercing", false, true],
  "heavy crossbow": ["1d10", "Piercing", false, true],
};

const SIMPLE_WEAPONS = new Set(["club", "dagger", "handaxe", "javelin", "mace", "quarterstaff", "sickle", "spear", "shortbow", "light crossbow"]);

/** True when the item is a weapon the game can build an attack line for. */
export function isKnownWeapon(name: string): boolean {
  return Boolean(WEAPON_ATTACKS[weaponKey(name)]);
}

/** "simple" or "martial" for a known weapon, null otherwise. */
export function weaponCategory(name: string): "simple" | "martial" | null {
  const k = weaponKey(name);
  if (!WEAPON_ATTACKS[k]) return null;
  return SIMPLE_WEAPONS.has(k) ? "simple" : "martial";
}

function weaponKey(name: string): string {
  return key(name.replace(/\s*\(.*\)\s*$/, ""));
}

/** Attack lines for the wielded weapons. All class starting weapons are ones the class is proficient with. */
export function attacksFor(equipment: EquipmentItem[], strMod: number, dexMod: number, pb: number): AttackEntry[] {
  const out: AttackEntry[] = [];
  const signed = (n: number) => `${n >= 0 ? "+" : ""}${n}`;
  for (const e of equipment) {
    if (!e.equipped) continue;
    const row = WEAPON_ATTACKS[weaponKey(e.name)];
    if (!row) continue;
    const [dice, type, finesse, ranged] = row;
    const mod = ranged ? dexMod : finesse ? Math.max(strMod, dexMod) : strMod;
    const bonus = mod === 0 ? "" : mod > 0 ? `+${mod}` : `${mod}`;
    out.push({
      name: weaponKey(e.name).replace(/^./, (c) => c.toUpperCase()),
      attackBonusOrSaveDC: signed(mod + pb),
      damage: `${dice}${bonus}`,
      damageType: type,
    });
  }
  return out;
}

// ---------- One-time grant for characters made before class gear existed ----------

function hasClassGear(sheet: CharacterSheet): boolean {
  return sheet.equipment.some((e) => ["chain mail", "leather armor", "studded leather armor", "chain shirt", "spellbook", "greataxe", "greatsword", "longsword"].includes(key(e.name)));
}

/**
 * Gives a character the class's Option A starting gear (once), wears the armor, and recomputes armor class.
 * Returns the same sheet if nothing needed doing.
 */
export function grantStartingGear<T extends CharacterSheet>(sheet: T): T {
  if (sheet.startingGearGranted || !sheet.classId) return sheet;
  if (hasClassGear(sheet)) return { ...sheet, startingGearGranted: true } as T;
  const option = gearOption(sheet.classId, "A");
  const have = new Set(sheet.equipment.map((e) => key(e.name)));
  const added = toEquipment(option.items).filter((e) => !have.has(key(e.name)));
  const equipment = [...sheet.equipment, ...added];
  const dexMod = sheet.abilities.dex.modifier;
  const unarmored = sheet.classId === "barbarian" ? sheet.abilities.con.modifier : sheet.classId === "monk" ? sheet.abilities.wis.modifier : undefined;
  const armorClass = computeArmorClass(equipment, dexMod, unarmored);
  const attacks = [...sheet.attacks, ...attacksFor(added, sheet.abilities.str.modifier, dexMod, sheet.proficiencyBonus)];
  return {
    ...sheet,
    equipment,
    armorClass: Math.max(armorClass, sheet.armorClass),
    shieldEquipped: sheet.shieldEquipped || hasShield(equipment),
    attacks,
    coins: { ...sheet.coins, gp: sheet.coins.gp + option.gp },
    startingGearGranted: true,
  } as T;
}

/** Applies the one-time starting-gear grant to the player and every companion. Returns null when nothing changed. */
export function grantCampaignGear<S extends CharacterSheet, N extends { companions?: { sheet: CharacterSheet }[] }>(
  sheet: S,
  notes: N,
): { sheet: S; notes: N } | null {
  const newSheet = grantStartingGear(sheet);
  let changed = newSheet !== sheet;
  const companions = (notes.companions ?? []).map((c) => {
    const granted = grantStartingGear(c.sheet);
    if (granted !== c.sheet) changed = true;
    return granted === c.sheet ? c : { ...c, sheet: granted };
  });
  if (!changed) return null;
  return { sheet: newSheet, notes: notes.companions ? { ...notes, companions } : notes };
}
