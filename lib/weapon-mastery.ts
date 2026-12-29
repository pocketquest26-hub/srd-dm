/**
 * lib/weapon-mastery.ts
 *
 * Weapon Mastery (SRD 5.2.1). Barbarian, Fighter, Paladin, Ranger and Rogue can master a number of weapon kinds
 * (any weapon kind the class is trained in, owned or not). You choose when you first have the feature (or gain a slot),
 * and you may change ONE choice after a Long Rest.
 * PocketQuest house rule: a Monk masters 2 Monk weapons and may use their mastery effects on Unarmed Strikes.
 */

import type { Campaign, PlaySheet } from "@/lib/campaign";
import type { ClassId } from "@/lib/srd-data";
import { getClassLevels } from "@/lib/leveling";

export type MasteryProperty = "Cleave" | "Graze" | "Nick" | "Push" | "Sap" | "Slow" | "Topple" | "Vex";

export interface MasteryWeapon {
  name: string;
  category: "Simple" | "Martial";
  ranged: boolean;
  finesse: boolean;
  light: boolean;
  mastery: MasteryProperty;
  damage: string;
}

function w(
  name: string,
  category: "Simple" | "Martial",
  ranged: boolean,
  damage: string,
  mastery: MasteryProperty,
  props: { finesse?: boolean; light?: boolean } = {},
): MasteryWeapon {
  return { name, category, ranged, finesse: Boolean(props.finesse), light: Boolean(props.light), mastery, damage };
}

/** Every weapon in the SRD 5.2.1 weapons table, with its mastery property. */
export const MASTERY_WEAPONS: MasteryWeapon[] = [
  w("Club", "Simple", false, "1d4 bludgeoning", "Slow", { light: true }),
  w("Dagger", "Simple", false, "1d4 piercing", "Nick", { finesse: true, light: true }),
  w("Greatclub", "Simple", false, "1d8 bludgeoning", "Push"),
  w("Handaxe", "Simple", false, "1d6 slashing", "Vex", { light: true }),
  w("Javelin", "Simple", false, "1d6 piercing", "Slow"),
  w("Light Hammer", "Simple", false, "1d4 bludgeoning", "Nick", { light: true }),
  w("Mace", "Simple", false, "1d6 bludgeoning", "Sap"),
  w("Quarterstaff", "Simple", false, "1d6 bludgeoning", "Topple"),
  w("Sickle", "Simple", false, "1d4 slashing", "Nick", { light: true }),
  w("Spear", "Simple", false, "1d6 piercing", "Sap"),
  w("Dart", "Simple", true, "1d4 piercing", "Vex", { finesse: true }),
  w("Light Crossbow", "Simple", true, "1d8 piercing", "Slow"),
  w("Shortbow", "Simple", true, "1d6 piercing", "Vex"),
  w("Sling", "Simple", true, "1d4 bludgeoning", "Slow"),
  w("Battleaxe", "Martial", false, "1d8 slashing", "Topple"),
  w("Flail", "Martial", false, "1d8 bludgeoning", "Sap"),
  w("Glaive", "Martial", false, "1d10 slashing", "Graze"),
  w("Greataxe", "Martial", false, "1d12 slashing", "Cleave"),
  w("Greatsword", "Martial", false, "2d6 slashing", "Graze"),
  w("Halberd", "Martial", false, "1d10 slashing", "Cleave"),
  w("Lance", "Martial", false, "1d10 piercing", "Topple"),
  w("Longsword", "Martial", false, "1d8 slashing", "Sap"),
  w("Maul", "Martial", false, "2d6 bludgeoning", "Topple"),
  w("Morningstar", "Martial", false, "1d8 piercing", "Sap"),
  w("Pike", "Martial", false, "1d10 piercing", "Push"),
  w("Rapier", "Martial", false, "1d8 piercing", "Vex", { finesse: true }),
  w("Scimitar", "Martial", false, "1d6 slashing", "Nick", { finesse: true, light: true }),
  w("Shortsword", "Martial", false, "1d6 piercing", "Vex", { finesse: true, light: true }),
  w("Trident", "Martial", false, "1d8 piercing", "Topple"),
  w("War Pick", "Martial", false, "1d8 piercing", "Sap"),
  w("Warhammer", "Martial", false, "1d8 bludgeoning", "Push"),
  w("Whip", "Martial", false, "1d4 slashing", "Slow", { finesse: true }),
  w("Blowgun", "Martial", true, "1 piercing", "Vex"),
  w("Hand Crossbow", "Martial", true, "1d6 piercing", "Vex", { light: true }),
  w("Heavy Crossbow", "Martial", true, "1d10 piercing", "Push"),
  w("Longbow", "Martial", true, "1d8 piercing", "Slow"),
  w("Musket", "Martial", true, "1d12 piercing", "Slow"),
  w("Pistol", "Martial", true, "1d10 piercing", "Vex"),
];

/** What each mastery property does, in short. */
export const MASTERY_TEXT: Record<MasteryProperty, string> = {
  Cleave: "After you hit with a melee attack, you can attack a second creature within 5 feet of the first (once per turn). The extra hit deals the weapon's damage without your ability modifier.",
  Graze: "When your attack roll misses, the target still takes damage equal to the ability modifier you attacked with.",
  Nick: "You can make the extra attack of the Light property as part of the Attack action instead of as a Bonus Action (once per turn).",
  Push: "When you hit, you can push a Large or smaller target up to 10 feet straight away from you.",
  Sap: "When you hit, the target has Disadvantage on its next attack roll before the start of your next turn.",
  Slow: "When you hit and deal damage, the target's Speed drops by 10 feet until the start of your next turn.",
  Topple: "When you hit, the target must succeed on a Constitution save (DC 8 + your attack ability modifier + Proficiency Bonus) or fall Prone.",
  Vex: "When you hit and deal damage, you have Advantage on your next attack roll against that target before the end of your next turn.",
};

function weaponKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/^\+\d+\s+/, "")
    .replace(/\s*\(.*\)\s*$/, "")
    .trim();
}

const BY_KEY = new Map(MASTERY_WEAPONS.map((x) => [x.name.toLowerCase(), x]));

export function masteryWeapon(name: string): MasteryWeapon | undefined {
  return BY_KEY.get(weaponKey(name));
}

/** How many weapon kinds a class lets you master at a class level. 0 if the class has no Weapon Mastery. */
export function masteryCountFor(classId: ClassId, level: number): number {
  switch (classId) {
    case "barbarian":
      return level >= 10 ? 4 : level >= 4 ? 3 : 2;
    case "fighter":
      return level >= 16 ? 6 : level >= 10 ? 5 : level >= 4 ? 4 : 3;
    case "paladin":
    case "ranger":
    case "rogue":
    case "monk":
      return 2;
    default:
      return 0;
  }
}

/** Which weapons a class may master (the ones it is trained in). */
function classAllows(classId: ClassId, wp: MasteryWeapon): boolean {
  switch (classId) {
    case "barbarian":
      return !wp.ranged;
    case "fighter":
    case "paladin":
    case "ranger":
      return true;
    case "rogue":
      // Rogues are proficient with all Simple weapons plus Martial weapons that have Finesse or Light.
      return wp.category === "Simple" || wp.finesse || wp.light;
    case "monk":
      return monkWeapon(wp);
    default:
      return false;
  }
}

/** Monk weapons: Simple melee weapons, and Martial melee weapons with the Light property. */
export function monkWeapon(wp: MasteryWeapon): boolean {
  return !wp.ranged && (wp.category === "Simple" || wp.light);
}

export interface MasteryAllowance {
  /** How many weapons may be mastered. 0 when the character has no Weapon Mastery. */
  count: number;
  /** True if any of the character's classes may master this weapon. */
  allows: (wp: MasteryWeapon) => boolean;
}

export function masteryAllowance(sheet: PlaySheet): MasteryAllowance {
  const withMastery = getClassLevels(sheet).filter((l) => masteryCountFor(l.classId, l.level) > 0);
  const count = withMastery.reduce((m, l) => Math.max(m, masteryCountFor(l.classId, l.level)), 0);
  return {
    count,
    allows: (wp) => withMastery.some((l) => classAllows(l.classId, wp)),
  };
}

/** Weapons in the character's own inventory that are on the SRD weapons table. */
export function carriedWeapons(sheet: PlaySheet): MasteryWeapon[] {
  const seen = new Set<string>();
  const out: MasteryWeapon[] = [];
  for (const item of sheet.equipment ?? []) {
    if ((item.quantity ?? 1) <= 0) continue;
    const wp = masteryWeapon(item.name);
    if (wp && !seen.has(wp.name)) {
      seen.add(wp.name);
      out.push(wp);
    }
  }
  return out;
}

/** Weapons this character may master: every weapon kind their class is trained in. */
export function masteryOptions(sheet: PlaySheet): MasteryWeapon[] {
  const allow = masteryAllowance(sheet);
  if (allow.count === 0) return [];
  return MASTERY_WEAPONS.filter((wp) => allow.allows(wp));
}

/** Current masteries that still count: the class still allows the weapon. */
export function activeMasteries(sheet: PlaySheet): string[] {
  const optionNames = new Set(masteryOptions(sheet).map((o) => o.name));
  return (sheet.weaponMasteries ?? []).filter((n) => optionNames.has(n));
}

/** How many masteries the character can have right now. */
export function masterySlots(sheet: PlaySheet): number {
  if (sheet.dragon) return 0;
  return Math.min(masteryAllowance(sheet).count, masteryOptions(sheet).length);
}

/** True when the character has free mastery slots to fill. */
export function masteryPickNeeded(sheet: PlaySheet): boolean {
  if (sheet.dragon) return false; // True Dragons have no class and no Weapon Mastery
  return activeMasteries(sheet).length < masterySlots(sheet);
}

/** True when the character has Weapon Mastery at all. */
export function hasWeaponMastery(sheet: PlaySheet): boolean {
  if (sheet.dragon) return false;
  return masteryAllowance(sheet).count > 0;
}

function withMasteryOnAttacks(sheet: PlaySheet, chosen: string[]): PlaySheet["attacks"] {
  return (sheet.attacks ?? []).map((a) => {
    if (a.name === "Unarmed Strike") {
      // Monks may use the mastery effects of their chosen Monk weapons on Unarmed Strikes.
      const isMonk = getClassLevels(sheet).some((l) => l.classId === "monk");
      const props = isMonk
        ? Array.from(
            new Set(
              chosen
                .map((n) => masteryWeapon(n))
                .filter((x): x is MasteryWeapon => Boolean(x) && monkWeapon(x as MasteryWeapon))
                .map((x) => x.mastery),
            ),
          )
        : [];
      if (props.length > 0) return { ...a, mastery: props.join(" or ") };
      const { mastery: _gone, ...bare } = a;
      void _gone;
      return bare;
    }
    const wp = masteryWeapon(a.name);
    if (!wp) return a;
    if (chosen.includes(wp.name)) return { ...a, mastery: wp.mastery };
    const { mastery: _drop, ...rest } = a;
    void _drop;
    return rest;
  });
}

/** Applies the player's choice. Throws a readable error if it breaks the rules. */
export function applyMastery(sheet: PlaySheet, chosen: string[]): PlaySheet {
  const options = masteryOptions(sheet);
  const allowed = new Map(options.map((o) => [o.name.toLowerCase(), o.name]));
  const names = chosen.map((n) => allowed.get(n.toLowerCase()));
  if (names.some((n) => !n)) throw new Error("You can only master weapons your class is trained in.");
  const picked = names as string[];
  if (new Set(picked).size !== picked.length) throw new Error("Each weapon can only be chosen once.");
  const slots = masterySlots(sheet);
  if (picked.length !== slots) throw new Error(`Choose exactly ${slots} weapon${slots === 1 ? "" : "s"}.`);

  const current = activeMasteries(sheet);
  const kept = picked.filter((n) => current.includes(n)).length;
  if (sheet.masterySwap) {
    if (picked.length - kept > 1) throw new Error("After a Long Rest you can change only one choice.");
  } else if (kept < current.length) {
    throw new Error("You can only change a choice after a Long Rest. Keep your current weapons and fill the empty places.");
  }

  const next: PlaySheet = structuredClone(sheet);
  next.weaponMasteries = picked;
  next.attacks = withMasteryOnAttacks(next, picked);
  delete next.masterySwap;
  return next;
}

/** The player decided to keep things as they are. Also refreshes the mastery notes on the attacks. */
export function skipMastery(sheet: PlaySheet): PlaySheet {
  const next: PlaySheet = structuredClone(sheet);
  delete next.masterySwap;
  return next;
}

/** After a Long Rest: opens a chance to change one choice, if the character has Weapon Mastery. */
export function offerMasterySwap(sheet: PlaySheet): void {
  if (hasWeaponMastery(sheet) && masteryOptions(sheet).length > 0) sheet.masterySwap = true;
}


/** A party member who can master weapons (the player, or a companion who is in the party). */
export interface MasteryMember {
  /** "player" or the companion's id. */
  id: string;
  name: string;
  sheet: PlaySheet;
  isPlayer: boolean;
}

/** The player and every companion in the party who has Weapon Mastery. */
export function masteryMembers(campaign: Campaign): MasteryMember[] {
  const out: MasteryMember[] = [];
  const me = campaign.character_sheet;
  if (hasWeaponMastery(me) && masteryOptions(me).length > 0) out.push({ id: "player", name: me.name, sheet: me, isPlayer: true });
  for (const c of campaign.notes.companions ?? []) {
    if (!c.inParty) continue;
    if (hasWeaponMastery(c.sheet) && masteryOptions(c.sheet).length > 0) out.push({ id: c.id, name: c.sheet.name, sheet: c.sheet, isPlayer: false });
  }
  return out;
}

/** True when the player may change masteries after a Long Rest. */
export function masteryRestOffer(campaign: Campaign): boolean {
  return Boolean(campaign.character_sheet.masterySwap || campaign.character_sheet.partyMasterySwap);
}

/** Party members with empty mastery places (a new companion, a level gained). */
export function masteryPickMembers(campaign: Campaign): MasteryMember[] {
  return masteryMembers(campaign).filter((m) => masteryPickNeeded(m.sheet));
}

/** A short key that changes whenever the mastery window should open again, or null when nothing is waiting. */
export function masteryWaiting(campaign: Campaign): string | null {
  if (campaign.character_sheet.dragon && masteryMembers(campaign).length === 0) return null;
  const need = masteryPickMembers(campaign);
  if (need.length > 0) return "pick:" + need.map((m) => `${m.id}:${(m.sheet.weaponMasteries ?? []).join(",")}:${m.sheet.level}`).join("|");
  if (masteryRestOffer(campaign) && masteryMembers(campaign).length > 0) return "swap";
  return null;
}
