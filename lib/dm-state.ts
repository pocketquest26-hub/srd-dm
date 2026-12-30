/**
 * lib/dm-state.ts
 *
 * Takes the structured report the AI sends after each turn, checks it, and
 * applies it to the campaign notes and the character sheet.
 * Everything from the AI is treated as untrusted and validated here.
 */

import { clampDifficulty } from "@/lib/encounters";
import type { Campaign, CampaignNotes, Loadout, NoteEntry, PlaySheet } from "@/lib/campaign";
import type { ClassId, EquipmentItem, SpellLevel } from "@/lib/srd-data";
import { applyIntel } from "@/lib/intel";
import { applyCast, applyQuests, settleIntel } from "@/lib/quests";
import { addFightToPlace } from "@/lib/world";
import { findResource, resourcesFor, usedAfterRest } from "@/lib/resources";
import { getClassLevels, mergePrep } from "@/lib/leveling";
import { prepChancesAfterRest } from "@/lib/spell-prep";
import { offerMasterySwap } from "@/lib/weapon-mastery";
import { buildCompanion, isBackgroundId, isClassId, isSpeciesId, returnGear, type CompanionSpec } from "@/lib/companions";
import { attacksFor, computeArmorClass, hasShield, isKnownWeapon, weaponCategory } from "@/lib/class-gear";
import { tidyNpcs } from "@/lib/dm-view";
import { applyBase } from "@/lib/base";
import { applyDungeon } from "@/lib/dungeon";
import { applyWorld } from "@/lib/world";
import { applyDomainChanges, tickDomain } from "@/lib/domain";
import { applyTrapChanges, tickTraps } from "@/lib/traps";
import { applyDragon, applyDragonChanges, depositAtLair, enterLair, levelsAbove, merchantVisit } from "@/lib/dragon";
import type { Companion } from "@/lib/campaign";
import { autoSale } from "@/lib/trade";
import { advanceClock, emergeRegionalThreat, getClock, resolveThreat, skipDays, sleepSaveDue, THREAT_SIZES, type ThreatSize, type WorldClock } from "@/lib/world-clock";

const MAX_NOTES = 100;
const MAX_EVENTS = 200;
const MAX_APPEARANCE_NOTES = 40;
const MAX_EQUIPMENT = 80;

function tracked_slain(foes: { count: number; down?: number; away?: number }[]): number {
  const tracked = foes.some((f) => (f.down ?? 0) > 0 || (f.away ?? 0) > 0);
  return foes.reduce((t, f) => t + (tracked ? (f.down ?? 0) : f.count), 0);
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function text(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function list(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

function int(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : null;
}

/** Adds or replaces notes by name (case-insensitive). */
function upsertNotes(entries: NoteEntry[], updates: unknown): NoteEntry[] {
  const next = [...entries];
  for (const u of list(updates)) {
    if (!isRecord(u)) continue;
    const title = text(u.name, 80);
    const details = text(u.details, 600);
    if (!title || !details) continue;
    const idx = next.findIndex((e) => e.title.toLowerCase() === title.toLowerCase());
    if (idx >= 0) next[idx] = { title: next[idx].title, details };
    else next.push({ title, details });
  }
  return next.slice(-MAX_NOTES);
}

function appendEvents(entries: NoteEntry[], updates: unknown): NoteEntry[] {
  const next = [...entries];
  for (const u of list(updates)) {
    if (!isRecord(u)) continue;
    const title = text(u.title, 100);
    const details = text(u.details, 500);
    if (!title) continue;
    next.push({ title, details });
  }
  return next.slice(-MAX_EVENTS);
}

function stringList(v: unknown, maxLen: number): string[] {
  return list(v)
    .map((x) => text(x, maxLen))
    .filter((x) => x.length > 0);
}

function findItem(items: EquipmentItem[], name: string): number {
  const exact = items.findIndex((i) => i.name.toLowerCase() === name.toLowerCase());
  if (exact >= 0) return exact;
  // The Dungeon Master often says "bone token necklace" for "Carved Bone Token": accept one clear partial match
  // (every word of the shorter name appears in the longer one), never a guess between several items.
  const words = (n: string) => n.toLowerCase().replace(/\([^)]*\)/g, " ").split(/[^a-z']+/).filter((w) => w.length > 2 && !["the", "and", "with", "your"].includes(w)).map((w) => w.replace(/s$/, ""));
  const want = words(name);
  if (want.length === 0) return -1;
  const scored = items
    .map((it, i) => {
      const have = words(it.name);
      return { i, have, score: have.filter((w) => want.includes(w)).length };
    })
    .filter((h) => h.have.length > 0 && h.score >= Math.min(2, want.length, h.have.length))
    .sort((a, b) => b.score - a.score);
  return scored.length > 0 && (scored.length === 1 || scored[0].score > scored[1].score) ? scored[0].i : -1;
}

/** Defines up to three named sets of gear and switches between them in one step. */
function applyLoadouts(sheet: PlaySheet, change: unknown): void {
  if (!isRecord(change)) return;
  const sets: Loadout[] = (sheet.loadouts ?? []).map((l) => ({ name: l.name, items: [...l.items] }));
  for (const d of list(change.define)) {
    if (!isRecord(d)) continue;
    const name = text(d.name, 30);
    if (!name) continue;
    const items: string[] = [];
    for (const n of list(d.items)) {
      const i = findItem(sheet.equipment, text(n, 80));
      if (i >= 0 && !items.includes(sheet.equipment[i].name)) items.push(sheet.equipment[i].name);
      if (items.length >= 8) break;
    }
    const at = sets.findIndex((s) => s.name.toLowerCase() === name.toLowerCase());
    if (at >= 0) sets[at] = { name: sets[at].name, items };
    else if (sets.length < 3) sets.push({ name, items });
  }
  sheet.loadouts = sets.length > 0 ? sets : undefined;
  const target = text(change.switch_to, 30).toLowerCase();
  if (target) {
    const chosen = sets.find((s) => s.name.toLowerCase() === target);
    if (chosen) {
      const inChosen = new Set(chosen.items.map((n) => n.toLowerCase()));
      const inAny = new Set(sets.flatMap((s) => s.items.map((n) => n.toLowerCase())));
      sheet.equipment = sheet.equipment.map((item) => {
        const key = item.name.toLowerCase();
        if (inChosen.has(key)) return { ...item, equipped: true };
        if (inAny.has(key)) return { ...item, equipped: false };
        return item;
      });
      sheet.activeLoadout = chosen.name;
    }
  }
}

function applyEquipment(items: EquipmentItem[], changes: unknown): EquipmentItem[] {
  const next = items.map((i) => ({ ...i }));
  for (const c of list(changes)) {
    if (!isRecord(c)) continue;
    const name = text(c.name, 80);
    if (!name) continue;
    const slot = text(c.slot, 40);
    const notes = text(c.notes, 120);
    const noteText = [slot ? `Slot: ${slot}` : "", notes].filter(Boolean).join(". ");
    const qtyRaw = int(c.quantity);
    const qty = Math.min(99, Math.max(1, qtyRaw ?? 1));
    const idx = c.action === "add" ? next.findIndex((i) => i.name.toLowerCase() === name.toLowerCase()) : findItem(next, name);
    const w = typeof c.weight_lb === "number" && Number.isFinite(c.weight_lb) ? Math.min(5000, Math.max(0, c.weight_lb)) : null;
    const cap = typeof c.capacity_lb === "number" && Number.isFinite(c.capacity_lb) ? Math.min(5000, Math.max(0, c.capacity_lb)) : null;
    const home = text(c.stored_in, 80);
    const details = text(c.details, 300);
    const category = text(c.category, 24);
    const rarity = text(c.rarity, 24);
    const extra = {
      ...(details ? { details } : {}),
      ...(category ? { category } : {}),
      ...(rarity ? { rarity } : {}),
      ...(w !== null ? { weight: w } : {}),
      ...(cap !== null && cap > 0 ? { capacity: cap } : {}),
      ...(home ? { storedIn: home } : {}),
    };

    switch (c.action) {
      case "add":
        if (idx >= 0) {
          next[idx].quantity += qty;
          Object.assign(next[idx], extra);
        } else next.push({ name, quantity: qty, equipped: false, ...(noteText ? { notes: noteText } : {}), ...extra });
        break;
      case "update":
        if (idx >= 0) {
          Object.assign(next[idx], extra);
          if (noteText) next[idx].notes = noteText;
        }
        break;
      case "store":
        if (idx >= 0 && home) next[idx].storedIn = home;
        break;
      case "take_out":
        if (idx >= 0) delete next[idx].storedIn;
        break;
      case "remove":
        if (idx >= 0) {
          next[idx].quantity -= qty;
          if (next[idx].quantity <= 0) next.splice(idx, 1);
        }
        break;
      case "equip":
        if (idx >= 0) {
          next[idx].equipped = true;
          if (noteText) next[idx].notes = noteText;
        } else {
          next.push({ name, quantity: 1, equipped: true, ...(noteText ? { notes: noteText } : {}) });
        }
        break;
      case "unequip":
        if (idx >= 0) next[idx].equipped = false;
        break;
      default:
        break;
    }
  }
  return next.slice(0, MAX_EQUIPMENT);
}

function applyCharacterChanges(sheet: PlaySheet, changes: unknown): PlaySheet {
  const next: PlaySheet = structuredClone(sheet);
  if (!isRecord(changes)) return next;

  // Hit points
  const wasDown = next.hitPoints.current === 0;
  const hp = int(changes.hit_point_change);
  if (hp !== null) {
    next.hitPoints.current = Math.min(next.hitPoints.max, Math.max(0, next.hitPoints.current + hp));
  }

  // Experience points (the player levels up themselves with the Level Up button)
  const xp = int(changes.xp_gained);
  if (xp !== null && xp > 0) {
    if (next.dragon) {
      // A dragon's XP counts inside its age; its level and perks are recomputed at the end of the turn.
      const gain = Math.min(xp, 10000);
      // A hatchling made before the new level costs keeps the levels it already earned: freeze them, then new costs apply.
      const legacy = next.dragon.age === 0 && next.dragon.hatchLegacy === undefined ? levelsAbove(0, next.dragon.xpInAge) : next.dragon.hatchLegacy;
      next.dragon = { ...next.dragon, ...(legacy !== undefined ? { hatchLegacy: legacy } : {}), xpInAge: next.dragon.xpInAge + gain };
      next.xp = (next.xp ?? 0) + gain;
    } else {
      next.xp = Math.min(355000, (next.xp ?? 0) + Math.min(xp, 10000));
    }
  }

  // Conditions
  const added = stringList(changes.conditions_added, 40);
  const removed = stringList(changes.conditions_removed, 40).map((c) => c.toLowerCase());
  let conditions = next.conditions.filter((c) => !removed.includes(c.toLowerCase()));
  for (const c of added) {
    if (!conditions.some((x) => x.toLowerCase() === c.toLowerCase())) conditions.push(c);
  }
  // A character who was at 0 hit points and is up again (healed, or woke after being stabilized) is no longer Unconscious.
  if (wasDown && next.hitPoints.current > 0 && !added.some((c) => /^unconscious$/i.test(c.trim()))) {
    conditions = conditions.filter((c) => !/^unconscious$/i.test(c.trim()));
    next.deathSaves = { successes: 0, failures: 0 };
  }
  conditions = conditions.slice(0, 20);
  next.conditions = conditions;

  // Coins
  if (isRecord(changes.coin_changes)) {
    for (const k of ["cp", "sp", "ep", "gp", "pp"] as const) {
      const delta = int(changes.coin_changes[k]);
      if (delta !== null) next.coins[k] = Math.max(0, next.coins[k] + delta);
    }
  }

  // Equipment, armor class, shield
  next.equipment = applyEquipment(next.equipment, changes.equipment_changes);
  applyLoadouts(next, changes.loadouts);
  const ac = int(changes.armor_class);
  if (ac !== null && ac >= 5 && ac <= 30) next.armorClass = ac;
  if (typeof changes.shield_equipped === "boolean") next.shieldEquipped = changes.shield_equipped;

  // Spell slots spent (or given back with a negative count)
  if (next.spellcasting) {
    for (const u of list(changes.spell_slots_used)) {
      if (!isRecord(u)) continue;
      const level = int(u.level);
      const count = int(u.count);
      if (level === null || count === null || level < 1 || level > 9) continue;
      const slot = next.spellcasting.slots[level as SpellLevel];
      if (!slot) continue;
      slot.expended = Math.min(slot.total, Math.max(0, slot.expended + Math.max(-9, Math.min(9, count))));
    }
  }

  // Class resources spent (or given back), such as Focus Points
  for (const u of list(changes.resources_used)) {
    if (!isRecord(u)) continue;
    const who = text(u.character, 60).toLowerCase();
    if (who && who !== next.name.toLowerCase()) continue; // a companion's: handled with the party
    const res = findResource(next, text(u.name, 60));
    const count = int(u.count);
    if (!res || count === null) continue;
    const used = Math.min(res.max, Math.max(0, res.used + Math.max(-20, Math.min(20, count))));
    next.resourceUsed = { ...(next.resourceUsed ?? {}), [res.id]: used };
  }

  // Hit Dice spent on a Short Rest
  const diceSpent = int(changes.hit_dice_spent);
  if (diceSpent !== null && diceSpent > 0) {
    let left = Math.min(diceSpent, 20);
    for (const pool of next.hitDice) {
      const take = Math.min(left, pool.total - pool.spent);
      pool.spent += take;
      left -= take;
    }
  }

  // Rests: the game restores everything, not the AI
  if (changes.rest_taken === "short" || changes.rest_taken === "long") {
    const long = changes.rest_taken === "long";
    const used = { ...(next.resourceUsed ?? {}) };
    for (const r of resourcesFor(next)) {
      if (long || r.recharge === "short") used[r.id] = 0;
      else if (r.recharge === "short-one") used[r.id] = Math.max(0, r.used - 1);
      else if (r.recharge === "short-pb") used[r.id] = Math.max(0, r.used - (next.level >= 10 ? 2 : 1));
    }
    next.resourceUsed = used;
    next.conditions = clearRestNotes(next.conditions ?? [], long);

    // Warlock Pact Magic slots come back on a Short Rest (only when Warlock is the character's only spell class).
    const onlyWarlock = getClassLevels(next).every((c) => c.classId === "warlock");
    if (next.spellcasting && (long || onlyWarlock)) {
      for (const l of [1, 2, 3, 4, 5, 6, 7, 8, 9] as const) next.spellcasting.slots[l].expended = 0;
    }

    // Chances to change prepared spells (the player does this on the sheet)
    next.spellPrep = mergePrep(next.spellPrep, prepChancesAfterRest(next, long ? "long" : "short"));
    if (next.spellPrep.length === 0) delete next.spellPrep;

    // After a Long Rest the player may change one Weapon Mastery choice
    if (long) {
      offerMasterySwap(next);
      next.partyMasterySwap = true;
    }

    if (long) {
      // Human Resourceful: Heroic Inspiration after every Long Rest
      if (next.speciesId === "human" || (next.hybridTraits ?? []).includes("resourceful")) next.heroicInspiration = true;
      next.hitPoints.current = next.hitPoints.max;
      next.hitPoints.temporary = 0;
      next.conditions = (next.conditions ?? []).filter((c) => !/^unconscious$/i.test(c.trim()));
      // Regain up to half of your total Hit Dice (at least one).
      const totalDice = next.hitDice.reduce((sum, p) => sum + p.total, 0);
      let regain = Math.max(1, Math.floor(totalDice / 2));
      for (const pool of next.hitDice) {
        const give = Math.min(regain, pool.spent);
        pool.spent -= give;
        regain -= give;
      }
    }
  }

  // Appearance changes are kept as a running list on the sheet
  const notes = [...(next.appearanceNotes ?? [])];
  // The look only changes for armor and clothing, for looks the player describes, and for a dragon's age-up. Injuries and
  // other passing states (wounds, blood, soot, bruises, smoke, tears) never belong here, whatever the AI sends.
  const PASSING_STATE = /\b(wound\w*|bleed\w*|blood\w*|split|gash\w*|bruis\w*|burn\w*|smok\w*|scorch\w*|singe\w*|soot\w*|dent\w*|batter\w*|injur\w*|limp\w*|swollen|cracked|dirty|muddy|soaked|wet|sweaty|exhaust\w*|battle[- ]worn|from a (?:mace|blow|club|sword|arrow|bolt|spear|fist))\b/i;
  for (const n of stringList(changes.appearance_changes, 200)) {
    if (PASSING_STATE.test(n)) continue;
    if (!notes.some((x) => x.toLowerCase() === n.toLowerCase())) notes.push(n);
  }
  if (notes.length > 0) next.appearanceNotes = notes.slice(-MAX_APPEARANCE_NOTES);

  return next;
}


/** Re-works a companion's Armor Class and weapon attacks after their gear changed. Spell and unarmed attacks stay. */
function refitCompanion(sheet: PlaySheet, oldEquipment: EquipmentItem[]): PlaySheet {
  const dex = sheet.abilities.dex.modifier;
  const unarmored =
    sheet.classId === "barbarian" ? sheet.abilities.con.modifier : sheet.classId === "monk" ? sheet.abilities.wis.modifier : undefined;
  const oldAc = computeArmorClass(oldEquipment, dex, unarmored);
  const newAc = computeArmorClass(sheet.equipment, dex, unarmored);
  const profs = (sheet.weaponProficiencies ?? []).join(" ").toLowerCase();
  const keep = sheet.attacks.filter((a) => !isKnownWeapon(a.name));
  const weaponLines: PlaySheet["attacks"] = [];
  for (const item of sheet.equipment) {
    if (!item.equipped || !isKnownWeapon(item.name)) continue;
    const cat = weaponCategory(item.name);
    // A class trained only in "martial weapons with the Finesse or Light property" is not trained in a heavy or two-handed one.
    const limitedMartial = cat === "martial" && profs.includes("martial weapons with") && !/(finesse|light)/i.test(item.notes ?? "finesse");
    const proficient = !limitedMartial && ((cat !== null && profs.includes(cat)) || profs.includes(item.name.toLowerCase()));
    weaponLines.push(
      ...attacksFor([item], sheet.abilities.str.modifier, dex, proficient ? sheet.proficiencyBonus : 0).map((a) => ({
        ...a,
        notes: proficient ? a.notes : [a.notes, "Not proficient"].filter(Boolean).join(". "),
      })),
    );
  }
  return {
    ...sheet,
    armorClass: Math.max(1, sheet.armorClass + (newAc - oldAc)),
    shieldEquipped: hasShield(sheet.equipment),
    attacks: [...keep, ...weaponLines],
  };
}

/**
 * Rebuilds a companion as another class at the same level: new class features, skills, hit points and scores,
 * while name, looks, story, experience, gear (kept as it is, with armor class and attacks re-worked), coins and conditions stay.
 */
/** After a rest: drops the "Spent (...)" notes the rest gives back, and the Rage, which a rest always ends. */
export function clearRestNotes(conditions: string[], long: boolean): string[] {
  return conditions.filter((c) => {
    const t = c.trim();
    if (/^spent \(short rest\)/i.test(t)) return false;
    if (long && /^spent \(long rest\)/i.test(t)) return false;
    if (/^raging$/i.test(t)) return false;
    return true;
  });
}

export function reclassCompanion(c: Companion, classId: ClassId): Companion | null {
  const old = c.sheet;
  if (!isSpeciesId(old.speciesId)) return null;
  const spec: CompanionSpec = {
    name: old.name,
    classId,
    speciesId: old.speciesId,
    backgroundId: isBackgroundId(old.backgroundId) ? old.backgroundId : undefined,
    gender: old.gender === "Female" ? "Female" : "Male",
    level: old.level,
    alignment: old.alignment,
    backstory: (old as { backstoryAndPersonality?: string }).backstoryAndPersonality ?? "",
    appearance: (old as { appearance?: string }).appearance ?? "",
    temperament: c.temperament,
  };
  const fresh = buildCompanion(spec, c.id);
  if (!fresh) return null;
  const hpMax = fresh.sheet.hitPoints.max;
  const ratio = old.hitPoints.max > 0 ? old.hitPoints.current / old.hitPoints.max : 1;
  let sheet: PlaySheet = {
    ...fresh.sheet,
    equipment: old.equipment,
    coins: old.coins,
    conditions: old.conditions,
    xp: Math.max(old.xp, fresh.sheet.xp),
    hitPoints: { max: hpMax, current: Math.max(old.hitPoints.current === 0 ? 0 : 1, Math.min(hpMax, Math.round(hpMax * ratio))), temporary: old.hitPoints.temporary },
    ...(old.appearanceNotes ? { appearanceNotes: old.appearanceNotes } : {}),
    heroicInspiration: old.heroicInspiration,
  };
  sheet = refitCompanion(sheet, fresh.sheet.equipment);
  return { ...c, sheet };
}

/** Companions allowed in the party at once: the player plus this many is the most (a party of 4). */
const MAX_PARTY = 3;

/** Recruits and dismisses party members from the AI's report. Sheets are built by the game, never by the AI. */
function applyParty(
  existing: Companion[],
  change: unknown,
  playerLevel: number,
  makeId: () => string,
  maxParty: number = MAX_PARTY,
): { companions: Companion[]; notices: string[]; gearNotes: { title: string; details: string }[]; choices: { companionId: string; name: string; options: string[] }[] } {
  let companions = existing.map((c) => ({ ...c }));
  const choices: { companionId: string; name: string; options: string[] }[] = [];
  const notices: string[] = [];
  const gearNotes: { title: string; details: string }[] = [];
  if (!isRecord(change)) return { companions, notices, gearNotes, choices };

  for (const raw of list(change.dismiss).slice(0, 8)) {
    const name = text(raw, 60).toLowerCase();
    if (!name) continue;
    companions = companions.map((c) => (c.sheet.name.toLowerCase() === name ? { ...c, inParty: false } : c));
  }

  // Items companions pick up, are handed, or lose (taken from defeated enemies, given by the player, and so on).
  const gearBy = new Map<string, unknown[]>();
  for (const raw of list(change.gear).slice(0, 24)) {
    if (!isRecord(raw)) continue;
    const who = text(raw.companion, 60).toLowerCase();
    if (!who) continue;
    gearBy.set(who, [...(gearBy.get(who) ?? []), raw]);
  }
  if (gearBy.size > 0) {
    companions = companions.map((c) => {
      const changes = gearBy.get(c.sheet.name.toLowerCase());
      if (!changes) return c;
      const equipment = applyEquipment(c.sheet.equipment, changes);
      return { ...c, sheet: refitCompanion({ ...c.sheet, equipment }, c.sheet.equipment) };
    });
  }

  // Hit points: damage and healing the AI reports for party allies (the player's own HP uses hit_point_change).
  for (const raw of list(change.hp).slice(0, 12)) {
    if (!isRecord(raw)) continue;
    const who = text(raw.companion, 60).toLowerCase();
    const delta = int(raw.change);
    if (!who || delta === null || delta === 0) continue;
    const amount = Math.max(-500, Math.min(500, delta));
    companions = companions.map((c) => {
      if (c.sheet.name.toLowerCase() !== who) return c;
      const hp = { ...c.sheet.hitPoints };
      if (amount < 0) {
        const soak = Math.min(hp.temporary, -amount);
        hp.temporary -= soak;
        hp.current = Math.max(0, hp.current - (-amount - soak));
      } else {
        hp.current = Math.min(hp.max, hp.current + amount);
      }
      const wasDown = c.sheet.hitPoints.current === 0;
      const conditions = wasDown && hp.current > 0 ? (c.sheet.conditions ?? []).filter((x) => !/^unconscious$/i.test(x.trim())) : c.sheet.conditions;
      return { ...c, sheet: { ...c.sheet, hitPoints: hp, ...(conditions ? { conditions } : {}) } };
    });
  }

  // Gear the player has recovered goes back to its owner.
  for (const raw of list(change.restore_gear).slice(0, 4)) {
    const name = text(raw, 60).toLowerCase();
    if (!name) continue;
    companions = companions.map((c) => {
      if (c.sheet.name.toLowerCase() !== name || !c.heldGear) return c;
      const { heldGear, ...rest } = c;
      return { ...rest, sheet: returnGear(c.sheet, heldGear) };
    });
  }

  for (const raw of list(change.recruit).slice(0, 2)) {
    if (!isRecord(raw)) continue;
    const name = text(raw.name, 60);
    if (!name) continue;
    const known = companions.find((c) => c.sheet.name.toLowerCase() === name.toLowerCase());
    if (known) {
      if (!known.inParty && companions.filter((c) => c.inParty).length >= maxParty) {
        notices.push(`${name} could not rejoin: the party is full (you plus ${maxParty} companions is the most).`);
        continue;
      }
      known.inParty = true;
      continue;
    }
    if (companions.filter((c) => c.inParty).length >= maxParty) {
      notices.push(`${name} could not join: the party is full (you plus ${maxParty} companions is the most).`);
      continue;
    }
    if (!isClassId(raw.class) || !isSpeciesId(raw.species)) {
      notices.push(`${name} could not join: unknown class or species.`);
      continue;
    }
    // Companions join at level 1 unless the story says otherwise (a veteran or tavern/quest hire); never above level 5.
    const level = Math.max(1, Math.min(5, int(raw.level) ?? 1));
    const built = buildCompanion(
      {
        name,
        classId: raw.class,
        speciesId: raw.species,
        backgroundId: isBackgroundId(raw.background) ? raw.background : undefined,
        gender: raw.gender === "Female" ? "Female" : "Male",
        level,
        backstory: text(raw.backstory, 1200),
        appearance: text(raw.appearance, 600),
        temperament: text(raw.temperament, 300),
        gearTaken: raw.gear_taken === true,
        gearWhere: text(raw.gear_location, 200) || undefined,
      },
      makeId(),
    );
    if (!built) {
      notices.push(`${name} could not be turned into a character sheet.`);
      continue;
    }
    // Gear audit: the story decided what this recruit still carries; the rest of the standard kit is gone.
    const keepList = stringList(raw.gear_kept, 60).map((k) => k.toLowerCase());
    if (keepList.length > 0 && !built.heldGear) {
      const before = built.sheet.equipment;
      const kept = before.filter(
        (e) => /clothes|robe|costume/i.test(e.name) || keepList.some((k) => e.name.toLowerCase().includes(k) || k.includes(e.name.toLowerCase())),
      );
      const lost = before.filter((e) => !kept.includes(e));
      if (lost.length > 0) {
        built.sheet = refitCompanion({ ...built.sheet, equipment: kept }, before);
        gearNotes.push({
          title: `${built.sheet.name}'s lost gear`,
          details: `${built.sheet.name} joined with only: ${kept.map((e) => e.name).slice(0, 10).join(", ")}. Not with them: ${lost.map((e) => e.name).slice(0, 12).join(", ")}.`.slice(0, 600),
        });
      }
    }
    companions.push(built);
    // The story named two classes that fit this recruit: the player may choose between them.
    const options = [...new Set([raw.class as string, ...stringList(raw.class_choices, 4).map((x) => x.toLowerCase())])].filter(isClassId).slice(0, 2);
    if (options.length === 2) choices.push({ companionId: built.id, name: built.sheet.name, options });
    if (built.heldGear) {
      const kit = built.heldGear.equipment.map((e) => e.name).slice(0, 12).join(", ");
      gearNotes.push({
        title: `${built.sheet.name}'s gear`,
        details: `Taken from ${built.sheet.name} before they joined you. It is ${built.heldGear.where}. Their kit: ${kit}. They fight unarmed and unarmored until it is recovered.`.slice(0, 600),
      });
    }
  }
  return { companions: companions.slice(-12), notices, gearNotes, choices };
}

export interface TurnResult {
  narration: string;
  currentScene: string;
  notes: CampaignNotes;
  sheet: PlaySheet;
}

/** The player's Default Attacks, by character name. Kept between turns; changed only when the AI reports it. */
function applyDefaultAttacks(
  before: Record<string, string> | undefined,
  change: unknown,
): Record<string, string> | undefined {
  const out: Record<string, string> = { ...(before ?? {}) };
  if (isRecord(change)) {
    for (const name of stringList(change.clear, 60)) {
      for (const key of Object.keys(out)) if (key.toLowerCase() === name.toLowerCase()) delete out[key];
    }
    for (const entry of list(change.set)) {
      if (!isRecord(entry)) continue;
      const who = text(entry.character, 60);
      const what = text(entry.attack, 500);
      if (!who || !what) continue;
      for (const key of Object.keys(out)) if (key.toLowerCase() === who.toLowerCase()) delete out[key];
      out[who] = what;
    }
  }
  const keys = Object.keys(out).slice(-12);
  if (keys.length === 0) return undefined;
  return Object.fromEntries(keys.map((k) => [k, out[k]]));
}

/** Hidden loyalty ratings for groups the player leads. Kept between turns; changed only when the AI reports it. */
function applyLoyalty(
  before: CampaignNotes["loyalty"],
  change: unknown,
): CampaignNotes["loyalty"] {
  const out: NonNullable<CampaignNotes["loyalty"]> = { ...(before ?? {}) };
  if (isRecord(change)) {
    for (const entry of list(change.set)) {
      if (!isRecord(entry)) continue;
      const group = text(entry.group, 60);
      const value = int(entry.value);
      if (!group || value === null) continue;
      const basis = entry.basis === "fear" || entry.basis === "mixed" ? entry.basis : "devotion";
      for (const key of Object.keys(out)) if (key.toLowerCase() === group.toLowerCase()) delete out[key];
      out[group] = { value: Math.max(0, Math.min(10, value)), basis, note: text(entry.note, 200) };
    }
  }
  const keys = Object.keys(out).slice(-8);
  if (keys.length === 0) return undefined;
  return Object.fromEntries(keys.map((k) => [k, out[k]]));
}

/** Returns null if the report is unusable (for example, it has no narration). */
export function applyTurn(
  campaign: Campaign,
  report: unknown,
  rand: (maxExclusive: number) => number,
  playerText = "",
): TurnResult | null {
  if (!isRecord(report)) return null;

  let narration = text(report.narration, 6000);
  if (!narration) return null;

  // Hidden fight ledger: the DM registers each foe (and its XP value) when it enters the fight; the game adds it up
  // and awards the party's share when the DM says the fight is over.
  const foeXp = (raw: unknown): number => {
    let total = 0;
    for (const f of list(raw).slice(0, 20)) {
      if (!isRecord(f)) continue;
      const each = Math.max(0, Math.min(25000, int(f.xp) ?? 0));
      const count = Math.max(1, Math.min(60, int(f.count) ?? 1));
      total += each * count;
    }
    return total;
  };
  let fightXp = Math.max(0, campaign.notes.fightXp ?? 0) + foeXp(report.fight_foes) - foeXp(report.fight_foes_remove);
  fightXp = Math.max(0, Math.min(500000, fightXp));
  // Armor Class list of the foes in this fight (a quick reference the game shows the AI every turn).
  let fightFoes = (campaign.notes.fightFoes ?? []).map((f) => ({ ...f }));
  for (const f of list(report.fight_foes).slice(0, 20)) {
    if (!isRecord(f)) continue;
    const name = text(f.name, 60);
    const acRaw = int(f.ac);
    const ac = acRaw !== null && acRaw >= 1 && acRaw <= 40 ? acRaw : 0; // 0 = not reported
    if (!name) continue;
    const count = Math.max(1, Math.min(60, int(f.count) ?? 1));
    const xpEach = Math.max(0, Math.min(25000, int(f.xp) ?? 0));
    const at = fightFoes.findIndex((x) => x.name.toLowerCase() === name.toLowerCase());
    const carries = text(f.carries, 400);
    if (at >= 0) fightFoes[at] = { ...fightFoes[at], name, ac, xp: xpEach || fightFoes[at].xp, count: Math.min(60, fightFoes[at].count + count), ...(carries && !fightFoes[at].carries ? { carries } : {}) };
    else fightFoes.push({ name, ac, count, xp: xpEach, ...(carries ? { carries } : {}) });
  }
  for (const f of list(report.fight_foes_remove).slice(0, 20)) {
    if (!isRecord(f)) continue;
    const name = text(f.name, 60).toLowerCase();
    fightFoes = fightFoes.filter((x) => x.name.toLowerCase() !== name);
  }
  // Foe status ledger: which registered foes are dead (and where they fell), fled or captured.
  for (const st of list(report.fight_foe_status).slice(0, 30)) {
    if (!isRecord(st)) continue;
    const name = text(st.name, 60).toLowerCase();
    const status = text(st.status, 12).toLowerCase();
    if (!name || !["dead", "fled", "captured"].includes(status)) continue;
    const at = fightFoes.findIndex((x) => x.name.toLowerCase() === name) >= 0
      ? fightFoes.findIndex((x) => x.name.toLowerCase() === name)
      : fightFoes.findIndex((x) => x.name.toLowerCase().includes(name) || name.includes(x.name.toLowerCase()));
    if (at < 0) continue;
    const f = fightFoes[at];
    const n = Math.max(1, Math.min(60, int(st.count) ?? 1));
    const where = text(st.where, 60);
    if (status === "dead") {
      f.down = Math.min(f.count - (f.away ?? 0), (f.down ?? 0) + n);
      if (where) f.where = where; // a body never moves once it has fallen
    } else {
      f.away = Math.min(f.count - (f.down ?? 0), (f.away ?? 0) + n);
    }
  }
  if (report.fight_resolved === true) {
    // When the AI kept the foe status ledger, the party is paid for each foe reported dead, fled or captured, and for no
    // foe that never really took part. Without a ledger, the old running total is paid.
    const tracked = fightFoes.some((f) => (f.down ?? 0) > 0 || (f.away ?? 0) > 0);
    if (tracked && fightFoes.every((f) => (f.xp ?? 0) > 0 || f.count === 0)) {
      fightXp = fightFoes.reduce((sum, f) => sum + (f.xp ?? 0) * ((f.down ?? 0) + (f.away ?? 0)), 0);
    }
  }
  if (report.fight_resolved === true && fightXp > 0) {
    const partySize = 1 + (campaign.notes.companions ?? []).filter((c) => c.inParty).length;
    const share = Math.floor(fightXp / partySize);
    fightXp = 0;
    if (share > 0) {
      const cc0 = isRecord(report.character_changes) ? report.character_changes : {};
      report.character_changes = { ...cc0, xp_gained: (int(cc0.xp_gained) ?? 0) + share };
      narration = `${narration}\n\nThe fight earns ${partySize > 1 ? "each of you" : "you"} ${share.toLocaleString("en-US")} experience.`.slice(0, 6200);
    }
  } else if (report.fight_resolved === true) {
    fightXp = 0;
  }

  // Quests and side quests: the AI reports them, the game keeps the list and pays each experience award once. The award is
  // per person, not split: the player earns the full amount and so does every companion in the party (fights are the only
  // XP that is divided among the party).
  const questResult = applyQuests(campaign.notes.quests, report.quest_updates, campaign.character_sheet.level);
  if (questResult.awards.length > 0) {
    const partySize = 1 + (campaign.notes.companions ?? []).filter((c) => c.inParty).length;
    const share = questResult.awards.reduce((t, a) => t + a.xp, 0);
    if (share > 0) {
      const cc1 = isRecord(report.character_changes) ? report.character_changes : {};
      report.character_changes = { ...cc1, xp_gained: (int(cc1.xp_gained) ?? 0) + share };
      narration = `${narration}\n\n${questResult.awards.map((a) => `Quest progress: ${a.text}.`).join(" ")} ${partySize > 1 ? "Each of you earns" : "You earn"} ${share.toLocaleString("en-US")} experience.`.slice(0, 6200);
    }
  }

  // Weapon mastery effects on foes. Used or expired ones go first, then the new ones are added. They last until the
  // attacker's next turn is over, which is one report from now.
  const MASTERY = ["vex", "sap", "slow", "topple"];
  let masteryMarks = (campaign.notes.masteryMarks ?? []).map((m) => ({ ...m }));
  for (const u of list(report.mastery_used).slice(0, 20)) {
    if (!isRecord(u)) continue;
    const foe = text(u.foe, 60).toLowerCase();
    const effect = text(u.effect, 12).toLowerCase();
    masteryMarks = masteryMarks.filter((m) => !(m.foe.toLowerCase() === foe && m.effect === effect));
  }
  masteryMarks = masteryMarks.map((m) => ({ ...m, left: m.left - 1 })).filter((m) => m.left > 0);
  for (const m of list(report.mastery_marks).slice(0, 20)) {
    if (!isRecord(m)) continue;
    const foe = text(m.foe, 60);
    const effect = text(m.effect, 12).toLowerCase();
    const by = text(m.by, 40);
    if (!foe || !MASTERY.includes(effect)) continue;
    masteryMarks = masteryMarks.filter((x) => !(x.foe.toLowerCase() === foe.toLowerCase() && x.effect === effect && x.by.toLowerCase() === by.toLowerCase()));
    masteryMarks.push({ foe, effect, by, left: 1 });
  }
  if (report.fight_resolved === true) masteryMarks = [];
  masteryMarks = masteryMarks.slice(-20);
  let slainThisFight = 0;
  // The foes of a fight that just ended stay in the notes for a few turns, so the bodies can be searched completely.
  let fallenFoes = (campaign.notes.fallenFoes ?? []).map((f) => ({ ...f, left: f.left - 1 })).filter((f) => f.left > 0);
  if (report.fight_resolved === true) {
    if (fightFoes.length > 0) {
      // When the AI kept the status ledger, only the foes reported dead leave bodies; otherwise every registered foe does.
      const tracked = fightFoes.some((f) => (f.down ?? 0) > 0 || (f.away ?? 0) > 0);
      fallenFoes = tracked
        ? fightFoes.filter((f) => (f.down ?? 0) > 0).map((f) => ({ name: f.name, count: f.down ?? 0, left: 15, ...(f.where ? { where: f.where } : {}), ...(f.carries ? { carries: f.carries } : {}) }))
        : fightFoes.map((f) => ({ name: f.name, count: f.count, left: 15, ...(f.carries ? { carries: f.carries } : {}) }));
    }
    slainThisFight = tracked_slain(fightFoes);
    fightFoes = [];
  }
  fightFoes = fightFoes.slice(-20);
  fallenFoes = fallenFoes.slice(-20);

  const currentScene = text(report.current_scene, 120) || campaign.current_scene;
  // World clock: a pending new development was told to the AI this turn, so clear it first.
  let clock: WorldClock = { ...getClock(campaign.notes), pendingEvent: undefined };
  const size = THREAT_SIZES.includes(report.main_threat_resolved as ThreatSize)
    ? (report.main_threat_resolved as ThreatSize)
    : null;
  if (size) clock = resolveThreat(clock, size, rand);
  // The AI says the regional threat has emerged (the player went looking for it, or the backstory holds it).
  // The AI already wove it into this turn's narration, so there is nothing left to announce next turn.
  if (report.regional_threat_emerged) {
    const woke = emergeRegionalThreat(clock);
    if (woke.regionalThreat === "emerged") clock = { ...woke, pendingEvent: undefined };
  }
  // Story time is reported in minutes and added up, so short scenes no longer jump a whole four-hour block.
  const minutes = Math.max(0, Math.min(2880, int(report.time_passed_minutes) ?? 0));
  const carried = (clock.carryMinutes ?? 0) + minutes;
  const periodsFromMinutes = Math.floor(carried / 240);
  clock = { ...clock, carryMinutes: carried % 240 };
  const periods = (int(report.time_passed_periods) ?? 0) + periodsFromMinutes;
  if (periods > 0) clock = advanceClock(clock, periods, rand);
  // Brumation: the DM reports only the days slept. The game moves the calendar by those days itself (the usual time
  // fields are capped at a month), so the in-game day and the dragon's age both keep up, however long the sleep.
  const brumDays = isRecord(report.dragon_changes) ? Math.max(0, Math.min(40000, int(report.dragon_changes.brumated_days) ?? 0)) : 0;
  const reportedMinutes = minutes + Math.max(0, int(report.time_passed_periods) ?? 0) * 240;
  const brumExtraMinutes = Math.max(0, brumDays * 1440 - reportedMinutes);
  if (brumExtraMinutes > 0) {
    const total = (clock.carryMinutes ?? 0) + brumExtraMinutes;
    const rest = total % 1440;
    clock = skipDays({ ...clock, carryMinutes: rest % 240 }, Math.floor(total / 1440));
    if (Math.floor(rest / 240) > 0) clock = advanceClock(clock, Math.floor(rest / 240), rand);
  }

  // Sleep deprivation: time awake adds up; a long rest (or a brumation) resets it. A due save is resolved here.
  const isDragon = !!campaign.character_sheet.dragon;
  const dueBefore = sleepSaveDue(getClock(campaign.notes), isDragon);
  const cc = isRecord(report.character_changes) ? report.character_changes : {};
  const dc = isRecord(report.dragon_changes) ? report.dragon_changes : {};
  const sleepResult = dueBefore && (cc.sleep_save === "passed" || cc.sleep_save === "failed") ? cc.sleep_save : null;
  clock = {
    ...clock,
    awakeMinutes: (clock.awakeMinutes ?? 0) + minutes + Math.max(0, int(report.time_passed_periods) ?? 0) * 240,
    sleepChecks: (clock.sleepChecks ?? 0) + (sleepResult ? 1 : 0),
  };
  if (cc.rest_taken === "long" || (int(dc.brumated_days) ?? 0) > 0) clock = { ...clock, awakeMinutes: 0, sleepChecks: 0 };

  const notes: CampaignNotes = {
    npcs: upsertNotes(campaign.notes.npcs ?? [], report.npc_updates),
    items: upsertNotes(campaign.notes.items ?? [], report.item_updates),
    events: appendEvents(campaign.notes.events ?? [], report.event_log),
    clock,
  };
  const groups = upsertNotes(campaign.notes.groups ?? [], report.group_updates);
  if (groups.length > 0) notes.groups = groups.slice(-MAX_NOTES);
  if (campaign.notes.maxCompanions) notes.maxCompanions = campaign.notes.maxCompanions;
  if (fightXp > 0) notes.fightXp = fightXp;
  if (masteryMarks.length > 0) notes.masteryMarks = masteryMarks;
  else delete notes.masteryMarks;
  if (fightFoes.length > 0) notes.fightFoes = fightFoes;
  if (fallenFoes.length > 0) notes.fallenFoes = fallenFoes;
  else delete notes.fallenFoes;
  // The death ledger: everyone the story has killed stays dead, whatever the recap or the narration later says.
  const deaths = (campaign.notes.deaths ?? []).map((d) => ({ ...d }));
  for (const dd of list(report.deaths).slice(0, 20)) {
    if (!isRecord(dd)) continue;
    const name = text(dd.name, 80);
    if (!name || deaths.some((x) => x.name.toLowerCase() === name.toLowerCase())) continue;
    const where = text(dd.where, 60);
    deaths.push({ name, ...(where ? { where } : {}) });
  }
  if (deaths.length > 0) notes.deaths = deaths.slice(-80);
  // The AI's private memory of the story so far (keeps the old one when it sends none).
  const diff = clampDifficulty(campaign.notes.difficulty);
  const nextDiff = report.difficulty_change === "increase" ? diff + 1 : report.difficulty_change === "decrease" ? diff - 1 : diff;
  if (clampDifficulty(nextDiff) !== 0) notes.difficulty = clampDifficulty(nextDiff);
  const recap = text(report.story_recap, 1600) || campaign.notes.recap;
  if (recap) notes.recap = recap;
  const defaults = applyDefaultAttacks(campaign.notes.defaultAttacks, report.default_attacks);
  if (defaults) notes.defaultAttacks = defaults;
  const loyalty = applyLoyalty(campaign.notes.loyalty, report.loyalty_changes);
  if (loyalty) notes.loyalty = loyalty;
  const party = applyParty(
    campaign.notes.companions ?? [],
    report.party_changes,
    campaign.character_sheet.level,
    () => Math.random().toString(36).slice(2, 10),
    campaign.notes.maxCompanions ?? MAX_PARTY,
  );
  if (party.companions.length > 0) notes.companions = party.companions;
  {
    const pending = [...(campaign.notes.classChoice ?? []), ...party.choices]
      .filter((x) => party.companions.some((c) => c.id === x.companionId && c.inParty))
      .slice(-4);
    if (pending.length > 0) notes.classChoice = pending;
  }
  if (party.gearNotes.length > 0) notes.items = [...notes.items, ...party.gearNotes].slice(-MAX_NOTES);

  // Key NPCs: drop people who removed themselves from the story, nameless extras, and anyone now in the party.
  const removeNames = stringList(report.npc_remove, 80).map((n) => n.toLowerCase());
  const partyNames = party.companions.filter((c) => c.inParty).map((c) => c.sheet.name);
  let npcs = notes.npcs.filter((n) => !removeNames.includes(n.title.toLowerCase()));
  npcs = tidyNpcs(npcs, partyNames);
  // Anyone who left the party this turn goes back to the Key NPCs list.
  for (const before of campaign.notes.companions ?? []) {
    if (!before.inParty) continue;
    const after = party.companions.find((c) => c.id === before.id);
    if (after && !after.inParty && !npcs.some((n) => n.title.toLowerCase() === after.sheet.name.toLowerCase())) {
      npcs.push({
        title: after.sheet.name,
        details: `Former companion (level ${after.sheet.level} ${after.sheet.classId}), no longer travelling with you. ${after.temperament}`.slice(0, 600),
      });
    }
  }
  notes.npcs = npcs.slice(-MAX_NOTES);
  const changedSheet = applyCharacterChanges(campaign.character_sheet, report.character_changes);
  if (campaign.notes.mounts) notes.mounts = campaign.notes.mounts;
  // Companions' limited-use resources (such as Mara's tormented souls): spent as the story reports, restored on rests.
  if (notes.companions && notes.companions.length > 0) {
    const cc = isRecord(report.character_changes) ? report.character_changes : {};
    const spent = list(cc.resources_used).filter(isRecord);
    const rest = cc.rest_taken === "short" || cc.rest_taken === "long" ? (cc.rest_taken as "short" | "long") : null;
    if (rest || spent.length > 0) {
      notes.companions = notes.companions.map((c) => {
        if (!c.inParty) return c;
        let sheet = c.sheet;
        if (rest) sheet = { ...sheet, resourceUsed: usedAfterRest(sheet, rest), conditions: clearRestNotes(sheet.conditions ?? [], rest === "long") };
        if (rest === "long") sheet = { ...sheet, hitPoints: { ...sheet.hitPoints, current: sheet.hitPoints.max, temporary: 0 } };
        for (const u of spent) {
          if (text(u.character, 60).toLowerCase() !== sheet.name.toLowerCase()) continue;
          const res = findResource(sheet, text(u.name, 60));
          const count = int(u.count);
          if (!res || count === null) continue;
          const used = Math.min(res.max, Math.max(0, res.used + Math.max(-20, Math.min(20, count))));
          sheet = { ...sheet, resourceUsed: { ...(sheet.resourceUsed ?? {}), [res.id]: used } };
        }
        return sheet === c.sheet ? c : { ...c, sheet };
      });
    }
  }

  // Home or base: storage moves between the character and the base, and the game rolls for thieves.
  const baseResult = applyBase(
    campaign.notes.base,
    report.base_changes,
    changedSheet,
    periods !== null && periods > 0 ? periods : 0,
    getClock(campaign.notes).time,
    rand,
  );
  if (baseResult.base) notes.base = baseResult.base;
  // Companions' stacks marked for the camp go in too while the party is at the base.
  if (baseResult.atBase && notes.base && !campaign.character_sheet.dragon && party.companions.some((c) => c.sheet.equipment.some((e) => e.forStore))) {
    const base = notes.base;
    notes.companions = (notes.companions ?? party.companions).map((c) => {
      if (!c.sheet.equipment.some((e) => e.forStore)) return c;
      const keep: typeof c.sheet.equipment = [];
      for (const e of c.sheet.equipment) {
        if (!e.forStore) {
          keep.push(e);
          continue;
        }
        const at = base.items.findIndex((i) => i.name.toLowerCase() === e.name.toLowerCase());
        if (at >= 0) base.items[at] = { ...base.items[at], quantity: base.items[at].quantity + e.quantity };
        else if (base.items.length < 200) base.items.push({ ...e, forStore: false, equipped: false, storedIn: undefined });
        else keep.push(e);
      }
      return { ...c, sheet: { ...c.sheet, equipment: keep } };
    });
  }
  // Where the party can sell: set by the Dungeon Master, used by the sell window.
  {
    const t = report.trading;
    const prev = campaign.notes.trade;
    if (isRecord(t) && t.here === true) {
      const merchant = text(t.merchant, 60) || prev?.merchant || "a buyer";
      const place = text(t.place, 60) || prev?.place || "";
      const rapport = Math.max(-2, Math.min(4, int(t.rapport) ?? prev?.rapport ?? 0));
      const same = prev && prev.merchant === merchant && prev.place === place;
      notes.trade = { id: same ? prev.id : (prev?.id ?? 0) + 1, merchant, place, rapport };
    } else if (prev && !(isRecord(t) && t.here === false)) {
      notes.trade = prev;
    }
  }

  // Dungeon blueprint: kept between turns, updated as the party moves through it.
  const dungeon = applyDungeon(campaign.notes.dungeon, report.dungeon_changes);
  if (dungeon) notes.dungeon = dungeon;

  // Regional map and the player's properties.
  const world = applyWorld(campaign.notes.world, report.world_changes);
  if (world) {
    notes.world = world;
    if (report.fight_resolved === true) {
      const named = list(report.deaths).filter(isRecord).map((d) => text(d.name, 60)).filter(Boolean);
      addFightToPlace(world, slainThisFight, named.slice(0, 6));
    }
  }
  // What the party has been told: leads are kept, never doubled, and updated when more is learned.
  const intel = settleIntel(applyIntel(campaign.notes.intel, report.intel_updates), questResult.settle) ?? [];
  if (intel.length > 0) notes.intel = intel;
  if (questResult.quests.length > 0) notes.quests = questResult.quests;
  notes.reviewDay = Math.max(campaign.notes.reviewDay ?? 0, getClock(campaign.notes).day);
  const cast = applyCast(campaign.notes.cast, report.cast_updates, (notes.deaths ?? []).map((d) => d.name));
  if (cast.length > 0) notes.cast = cast;

  // Groups the player runs: the game does their weekly math, then applies the AI's orders and any gold collected.
  const ticked = tickDomain(campaign.notes.domain, clock, rand);
  const domainResult = applyDomainChanges(ticked, report.domain_changes, clock);
  if (domainResult.domain) notes.domain = domainResult.domain;
  let finalSheet = baseResult.sheet;
  if (domainResult.collectedGp > 0) {
    finalSheet = { ...finalSheet, coins: { ...finalSheet.coins, gp: finalSheet.coins.gp + domainResult.collectedGp } };
  }

  // Set traps: the game rolls the catches, then applies the AI's orders (set, pick up, collect).
  const trapResult = applyTrapChanges(tickTraps(campaign.notes.traps, clock, rand), report.trap_changes, finalSheet, clock, campaign.character_sheet);
  if (trapResult.line) notes.traps = trapResult.line;

  // Companions share the party's experience: whatever the player earned this turn (a fight, a quest, a task) each companion
  // who was already in the party earns too, and a deed done by a companion alone is paid through party_changes.xp.
  if (notes.companions && notes.companions.length > 0) {
    const gained = Math.max(0, (int(finalSheet.xp) ?? 0) - (int(campaign.character_sheet.xp) ?? 0));
    const before = new Set((campaign.notes.companions ?? []).filter((c) => c.inParty).map((c) => c.id));
    const deeds = isRecord(report.party_changes) && Array.isArray(report.party_changes.xp) ? report.party_changes.xp : [];
    notes.companions = notes.companions.map((c) => {
      if (!c.inParty || !before.has(c.id)) return c;
      let extra = 0;
      for (const d of deeds.slice(0, 8)) {
        if (isRecord(d) && typeof d.name === "string" && d.name.trim().toLowerCase() === c.sheet.name.toLowerCase()) {
          extra += Math.max(0, Math.min(500, int(d.xp) ?? 0));
        }
      }
      const add = gained + extra;
      return add > 0 ? { ...c, sheet: { ...c.sheet, xp: Math.min(355000, (c.sheet.xp ?? 0) + add) } } : c;
    });
  }
  finalSheet = trapResult.sheet;

  let dragonCarryBefore: number | undefined;
  if (finalSheet.dragon) {
    // The dragon's hoard ledger and brumation, then every number rebuilt from age, perks and hoard.
    // Every day of story time counts toward growing older, adventuring or brumating.
    if (finalSheet.dragon) {
      dragonCarryBefore = finalSheet.dragon.ageCarryMinutes ?? 0;
      const carry = (finalSheet.dragon.ageCarryMinutes ?? 0) + minutes + Math.max(0, int(report.time_passed_periods) ?? 0) * 240 + brumExtraMinutes;
      finalSheet = {
        ...finalSheet,
        dragon: {
          ...finalSheet.dragon,
          brumatedDays: finalSheet.dragon.brumatedDays + Math.floor(carry / 1440),
          ageCarryMinutes: carry % 1440,
        },
      };
    }
    // What the game told the Dungeon Master last turn has been seen: clear it before this turn's changes.
    const dr0 = finalSheet.dragon;
    if (dr0 && dr0.pendingHoard) finalSheet = { ...finalSheet, dragon: { ...dr0, pendingHoard: undefined } };
    finalSheet = depositAtLair(applyDragon(applyDragonChanges(finalSheet, report.dragon_changes)), report.dragon_changes);
    // Gear the player marked for the hoard on a companion's sheet goes in too, whenever the dragon is at its lair.
    if (finalSheet.dragon?.atLair && notes.companions) {
      const owners = notes.companions.filter((c) => c.sheet.equipment.some((e) => e.forHoard || e.forStore));
      if (owners.length > 0) {
        const marked = owners.flatMap((c) => c.sheet.equipment.filter((e) => e.forHoard || e.forStore));
        const moved = enterLair({ ...finalSheet, equipment: marked });
        const before = finalSheet.dragon;
        const after = moved.sheet.dragon;
        if (after) {
          finalSheet = {
            ...finalSheet,
            dragon: {
              ...after,
              pendingHoard: [before?.pendingHoard, after.pendingHoard].filter(Boolean).join(" ") || undefined,
              hoardNarration: [before?.hoardNarration, moved.line].filter(Boolean).join(" ") || undefined,
            },
          };
          notes.companions = notes.companions.map((c) => {
            if (!c.sheet.equipment.some((e) => e.forHoard || e.forStore)) return c;
            const equipment = c.sheet.equipment.flatMap((e) =>
              !e.forHoard && !e.forStore
                ? [e]
                : e.markQty && e.markQty > 0 && e.markQty < e.quantity
                  ? [{ ...e, quantity: e.quantity - e.markQty, forHoard: false, markQty: undefined }]
                  : [],
            );
            return { ...c, sheet: refitCompanion({ ...c.sheet, equipment }, c.sheet.equipment) };
          });
        }
      }
    }
    const dr1 = finalSheet.dragon;
    if (dr1 && dr1.hoardNarration) {
      narration = `${narration}\n\n${dr1.hoardNarration}`.slice(0, 6200);
      finalSheet = { ...finalSheet, dragon: { ...dr1, hoardNarration: undefined } };
    }
    // Merchants: a die roll for every day spent in the lair.
    const daysNow = Math.floor(((dragonCarryBefore ?? 0) + minutes + Math.max(0, int(report.time_passed_periods) ?? 0) * 240) / 1440);
    const visit = merchantVisit(finalSheet, daysNow, (max) => 1 + Math.floor(Math.random() * max));
    if (visit.line) {
      finalSheet = visit.sheet;
      narration = `${narration}\n\n${visit.line}`.slice(0, 6200);
    }
  }

  // There is no sell button: the marked goods sell when the player says so, or when a buyer opens (entering a town).
  if (notes.trade && !/^\s*ooc\s*:/i.test(playerText)) {
    const opened = notes.trade.id !== campaign.notes.trade?.id;
    const asked = /\b(sell|sells|selling|sold|haggle|haggling|barter|bargain|unload|peddle)\b/i.test(playerText);
    if (opened || asked) {
      const sale = autoSale(finalSheet, notes.companions ?? [], notes.trade, /\b(haggle|haggling|barter|bargain)\b/i.test(playerText), rand);
      if (sale) {
        finalSheet = sale.sheet;
        notes.companions = sale.companions as typeof notes.companions;
        narration = `${narration}\n\n${sale.line}`.slice(0, 6300);
      }
    }
  }

  return { narration, currentScene, notes, sheet: finalSheet };
}