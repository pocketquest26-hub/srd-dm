/**
 * lib/dm-state.ts
 *
 * Takes the structured report the AI sends after each turn, checks it, and
 * applies it to the campaign notes and the character sheet.
 * Everything from the AI is treated as untrusted and validated here.
 */

import type { Campaign, CampaignNotes, NoteEntry, PlaySheet } from "@/lib/campaign";
import type { EquipmentItem } from "@/lib/srd-data";
import { advanceClock, getClock, resolveThreat, THREAT_SIZES, type ThreatSize, type WorldClock } from "@/lib/world-clock";

const MAX_NOTES = 100;
const MAX_EVENTS = 200;
const MAX_APPEARANCE_NOTES = 40;
const MAX_EQUIPMENT = 80;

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
  return items.findIndex((i) => i.name.toLowerCase() === name.toLowerCase());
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
    const idx = findItem(next, name);

    switch (c.action) {
      case "add":
        if (idx >= 0) next[idx].quantity += qty;
        else next.push({ name, quantity: qty, equipped: false, ...(noteText ? { notes: noteText } : {}) });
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
  const hp = int(changes.hit_point_change);
  if (hp !== null) {
    next.hitPoints.current = Math.min(next.hitPoints.max, Math.max(0, next.hitPoints.current + hp));
  }

  // Experience points (the player levels up themselves with the Level Up button)
  const xp = int(changes.xp_gained);
  if (xp !== null && xp > 0) {
    next.xp = Math.min(355000, (next.xp ?? 0) + Math.min(xp, 10000));
  }

  // Conditions
  const added = stringList(changes.conditions_added, 40);
  const removed = stringList(changes.conditions_removed, 40).map((c) => c.toLowerCase());
  let conditions = next.conditions.filter((c) => !removed.includes(c.toLowerCase()));
  for (const c of added) {
    if (!conditions.some((x) => x.toLowerCase() === c.toLowerCase())) conditions.push(c);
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
  const ac = int(changes.armor_class);
  if (ac !== null && ac >= 5 && ac <= 30) next.armorClass = ac;
  if (typeof changes.shield_equipped === "boolean") next.shieldEquipped = changes.shield_equipped;

  // Appearance changes are kept as a running list on the sheet
  const notes = [...(next.appearanceNotes ?? [])];
  for (const n of stringList(changes.appearance_changes, 200)) {
    if (!notes.some((x) => x.toLowerCase() === n.toLowerCase())) notes.push(n);
  }
  if (notes.length > 0) next.appearanceNotes = notes.slice(-MAX_APPEARANCE_NOTES);

  return next;
}

export interface TurnResult {
  narration: string;
  currentScene: string;
  notes: CampaignNotes;
  sheet: PlaySheet;
}

/** Returns null if the report is unusable (for example, it has no narration). */
export function applyTurn(
  campaign: Campaign,
  report: unknown,
  rand: (maxExclusive: number) => number,
): TurnResult | null {
  if (!isRecord(report)) return null;

  const narration = text(report.narration, 6000);
  if (!narration) return null;

  const currentScene = text(report.current_scene, 120) || campaign.current_scene;
  // World clock: a pending new development was told to the AI this turn, so clear it first.
  let clock: WorldClock = { ...getClock(campaign.notes), pendingEvent: undefined };
  const size = THREAT_SIZES.includes(report.main_threat_resolved as ThreatSize)
    ? (report.main_threat_resolved as ThreatSize)
    : null;
  if (size) clock = resolveThreat(clock, size, rand);
  const periods = int(report.time_passed_periods);
  if (periods !== null && periods > 0) clock = advanceClock(clock, periods, rand);

  const notes: CampaignNotes = {
    npcs: upsertNotes(campaign.notes.npcs ?? [], report.npc_updates),
    items: upsertNotes(campaign.notes.items ?? [], report.item_updates),
    events: appendEvents(campaign.notes.events ?? [], report.event_log),
    clock,
  };
  const sheet = applyCharacterChanges(campaign.character_sheet, report.character_changes);

  return { narration, currentScene, notes, sheet };
}