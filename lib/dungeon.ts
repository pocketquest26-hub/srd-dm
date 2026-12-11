/**
 * lib/dungeon.ts
 *
 * A short blueprint of the dungeon the party is exploring, written once by the AI when the party
 * commits to entering and saved with the campaign. Each turn the AI is shown only the current room,
 * its exits, and a one-line note on each neighboring room, so it stays consistent without
 * resending the whole map. The AI adds vivid detail when the party arrives and records changes.
 */

import type { Dungeon, DungeonRoom } from "@/lib/campaign";

const MAX_ROOMS = 14;
const MAX_NAME = 50;
const MAX_NOTE = 240;
const MAX_STATE = 140;

type Rec = Record<string, unknown>;

function isRec(v: unknown): v is Rec {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function txt(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function asList(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

function roomId(v: unknown): string {
  return txt(v, 12).toLowerCase().replace(/[^a-z0-9_-]/g, "");
}

/** Builds a blueprint from the AI's report. Exits are cleaned up and made two-way so no room is a trap for the map. */
function buildDungeon(raw: Rec): Dungeon | null {
  const name = txt(raw.name, 60);
  const rooms: DungeonRoom[] = [];
  for (const r of asList(raw.rooms)) {
    if (!isRec(r)) continue;
    const id = roomId(r.id);
    const roomName = txt(r.name, MAX_NAME);
    if (!id || !roomName || rooms.some((x) => x.id === id)) continue;
    rooms.push({
      id,
      name: roomName,
      note: txt(r.note, MAX_NOTE),
      exits: asList(r.exits).map(roomId).filter(Boolean),
    });
    if (rooms.length >= MAX_ROOMS) break;
  }
  if (!name || rooms.length < 2) return null;

  const ids = new Set(rooms.map((r) => r.id));
  for (const room of rooms) room.exits = Array.from(new Set(room.exits.filter((e) => ids.has(e) && e !== room.id)));
  for (const room of rooms) {
    for (const e of room.exits) {
      const other = rooms.find((r) => r.id === e);
      if (other && !other.exits.includes(room.id)) other.exits.push(room.id);
    }
  }
  const start = roomId(raw.start);
  const current = ids.has(start) ? start : rooms[0].id;
  rooms.find((r) => r.id === current)!.visited = true;
  return { name, rooms, current };
}

/** Applies this turn's dungeon changes. Returns the dungeon to save, or undefined when there is none. */
export function applyDungeon(previous: Dungeon | undefined, change: unknown): Dungeon | undefined {
  if (!isRec(change)) return previous;
  let dungeon: Dungeon | undefined = previous
    ? { ...previous, rooms: previous.rooms.map((r) => ({ ...r, exits: [...r.exits] })) }
    : undefined;

  if (isRec(change.create)) {
    const made = buildDungeon(change.create);
    if (made) dungeon = made;
  }
  if (!dungeon) return undefined;

  const move = roomId(change.move_to);
  if (move) {
    const target = dungeon.rooms.find((r) => r.id === move);
    if (target) {
      dungeon.current = target.id;
      target.visited = true;
    }
  }
  for (const u of asList(change.room_updates)) {
    if (!isRec(u)) continue;
    const room = dungeon.rooms.find((r) => r.id === roomId(u.id));
    if (!room) continue;
    const state = txt(u.state, MAX_STATE);
    if (state) room.state = state;
  }
  if (change.finished === true) return undefined;
  return dungeon;
}

function clip(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

/** The lines shown to the AI each turn: only the current room and its neighbors. */
export function dungeonPromptLines(dungeon: Dungeon | undefined): string[] {
  if (!dungeon) {
    return [
      "DUNGEON: none planned. When the party commits to enter a multi-room site (a dungeon, cave system, crypt, ruin, mine, or fortress), report dungeon_changes.create once, before narrating their first room.",
    ];
  }
  const here = dungeon.rooms.find((r) => r.id === dungeon.current) ?? dungeon.rooms[0];
  const lines = [
    `DUNGEON (hidden from the player): ${dungeon.name}, ${dungeon.rooms.length} rooms, ${dungeon.rooms.filter((r) => r.visited).length} visited. The party is in [${here.id}] ${here.name}: ${here.note}${here.state ? ` NOW: ${here.state}` : ""}`,
  ];
  for (const id of here.exits) {
    const r = dungeon.rooms.find((x) => x.id === id);
    if (!r) continue;
    lines.push(
      `  Exit to [${r.id}] ${r.name}${r.visited ? " (visited)" : ""}: ${clip(r.note, 110)}${r.state ? ` NOW: ${clip(r.state, 70)}` : ""}`,
    );
  }
  lines.push(
    "  Stay true to this plan: describe rooms as planned, report dungeon_changes.move_to whenever the party enters another room, and room_updates when something changes.",
  );
  return lines;
}
