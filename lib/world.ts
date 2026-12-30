/**
 * lib/world.ts
 *
 * A light record of the region: a handful of settlements and sites with one-line notes and travel
 * times between them, plus anything the player owns (a trading post, a shop, a holding, even a
 * kingdom). The AI writes the plan once, early in the adventure. Each turn it is shown only where
 * the party is, the neighboring places, and the properties, so it stays consistent without
 * resending the whole map. A home where gear is stored is handled by lib/base.ts instead.
 */

import type { Place, Property, World } from "@/lib/campaign";

const MAX_PLACES = 60;
const MAX_PROPERTIES = 8;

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

function whole(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : null;
}

function placeId(v: unknown): string {
  return txt(v, 12).toLowerCase().replace(/[^a-z0-9_-]/g, "");
}

function clip(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1)}…` : s;
}

function readPlace(r: Rec): Place | null {
  const id = placeId(r.id);
  const name = txt(r.name, 50);
  if (!id || !name) return null;
  const links: { to: string; days: number }[] = [];
  for (const l of asList(r.links)) {
    if (!isRec(l)) continue;
    const to = placeId(l.to);
    if (to && to !== id && !links.some((x) => x.to === to)) {
      links.push({ to, days: Math.min(60, Math.max(0, whole(l.days) ?? 1)) });
    }
  }
  return { id, name, kind: txt(r.kind, 24) || "place", note: txt(r.note, 220), links };
}

/** Keeps links only to places that exist, and makes every road two-way. */
function tidyLinks(places: Place[]): void {
  const ids = new Set(places.map((p) => p.id));
  for (const p of places) p.links = p.links.filter((l) => ids.has(l.to));
  for (const p of places) {
    for (const l of p.links) {
      const other = places.find((x) => x.id === l.to);
      if (other && !other.links.some((x) => x.to === p.id)) other.links.push({ to: p.id, days: l.days });
    }
  }
}

function buildWorld(raw: Rec): World | null {
  const regionName = txt(raw.region_name, 60);
  const places: Place[] = [];
  for (const r of asList(raw.places)) {
    if (!isRec(r)) continue;
    const p = readPlace(r);
    if (p && !places.some((x) => x.id === p.id)) places.push(p);
    if (places.length >= MAX_PLACES) break;
  }
  if (!regionName || places.length < 2) return null;
  tidyLinks(places);
  const start = placeId(raw.start);
  const current = places.some((p) => p.id === start) ? start : places[0].id;
  places.find((p) => p.id === current)!.visited = true;
  return { regionName, places, current, properties: [] };
}

function readProperty(r: Rec, old?: Property): Property | null {
  const name = txt(r.name, 60) || old?.name || "";
  if (!name) return null;
  const pick = (key: string, max: number, fallback: string) => (key in r ? txt(r[key], max) : fallback);
  const money = (key: string, fallback: number) => {
    const n = whole(r[key]);
    return n === null ? fallback : Math.max(0, Math.min(1_000_000, n));
  };
  return {
    name,
    kind: pick("kind", 24, old?.kind ?? "property") || "property",
    where: pick("where", 60, old?.where ?? ""),
    note: pick("note", 220, old?.note ?? ""),
    staff: pick("staff", 100, old?.staff ?? ""),
    incomeGp: money("income_gp", old?.incomeGp ?? 0),
    upkeepGp: money("upkeep_gp", old?.upkeepGp ?? 0),
  };
}

/** Applies this turn's world changes. Returns the world to save, or undefined when there is none. */
export function applyWorld(previous: World | undefined, change: unknown): World | undefined {
  if (!isRec(change)) return previous;
  let world: World | undefined = previous
    ? {
        ...previous,
        places: previous.places.map((p) => ({ ...p, links: p.links.map((l) => ({ ...l })) })),
        properties: previous.properties.map((p) => ({ ...p })),
      }
    : undefined;

  if (!world && isRec(change.create)) world = buildWorld(change.create) ?? undefined;
  if (!world) return undefined;

  // Newly found or founded places (a village the party founds, a ruin they hear about)
  for (const r of asList(change.add_places)) {
    if (!isRec(r)) continue;
    if (world.places.length >= MAX_PLACES && !world.places.some((x) => x.id === placeId(r.id))) continue;
    const p = readPlace(r);
    if (!p) continue;
    const have = world.places.find((x) => x.id === p.id);
    if (have) have.known = true; // already in the plan: the story has now named it to the player
    else world.places.push({ ...p, known: true });
  }
  tidyLinks(world.places);

  for (const u of asList(change.place_updates)) {
    if (!isRec(u)) continue;
    const place = world.places.find((p) => p.id === placeId(u.id));
    if (!place) continue;
    const note = txt(u.note, 220);
    if (note) place.note = note;
    const state = txt(u.state, 300);
    if (state) place.state = state;
    const damage = txt(u.damage, 120);
    if (damage) {
      const rec = place.record ?? { battles: 0, slain: 0 };
      const list = rec.damage ?? [];
      if (!list.some((d) => d.toLowerCase() === damage.toLowerCase())) list.push(damage);
      place.record = { ...rec, damage: list.slice(-4) };
    }
  }

  const move = placeId(change.move_to);
  if (move) {
    const target = world.places.find((p) => p.id === move);
    if (target) {
      world.current = target.id;
      target.visited = true;
    }
  }

  const props = world.properties;
  const establish = isRec(change.property) ? change.property : null;
  if (establish) {
    const existing = props.findIndex((p) => p.name.toLowerCase() === txt(establish.name, 60).toLowerCase());
    const made = readProperty(establish, existing >= 0 ? props[existing] : undefined);
    if (made) {
      if (existing >= 0) props[existing] = made;
      else if (props.length < MAX_PROPERTIES) props.push(made);
    }
  }
  const lost = txt(change.property_lost, 60).toLowerCase();
  if (lost) world.properties = props.filter((p) => p.name.toLowerCase() !== lost);

  return world;
}

/** Short text of what happened at a place, or "" when nothing has. */
export function recordText(p: Place): string {
  const r = p.record;
  if (!r || (r.battles === 0 && !(r.damage?.length))) return "";
  const bits: string[] = [];
  if (r.battles > 0) bits.push(`${r.battles} ${r.battles === 1 ? "fight" : "fights"} here, ${r.slain} killed${r.named?.length ? ` (named or notable: ${r.named.join(", ")})` : ""}`);
  if (r.damage?.length) bits.push(`damage: ${r.damage.join("; ")}`);
  return bits.join("; ");
}

/** Adds the result of a fight to a place's record. */
export function addFightToPlace(world: World | undefined, slain: number, named: string[]): void {
  if (!world) return;
  const p = world.places.find((x) => x.id === world.current);
  if (!p) return;
  const rec = p.record ?? { battles: 0, slain: 0 };
  const names = [...(rec.named ?? [])];
  for (const n of named) if (n && !names.some((x) => x.toLowerCase() === n.toLowerCase())) names.push(n);
  p.record = { ...rec, battles: rec.battles + 1, slain: rec.slain + Math.max(0, slain), ...(names.length > 0 ? { named: names.slice(-8) } : {}) };
}

/** The lines shown to the AI each turn: the current place, its neighbors, and what the party owns. */
export function worldPromptLines(world: World | undefined): string[] {
  if (!world) {
    return [
      "WORLD: no regional map yet. On this turn, report world_changes.create once with the region's name, a start place, and 5 to 8 places (see the WORLD rule), then narrate as usual.",
    ];
  }
  const here = world.places.find((p) => p.id === world.current) ?? world.places[0];
  const lines = [
    `WORLD (${world.regionName}; hidden from the player): the party is at [${here.id}] ${here.name} (${here.kind}): ${here.note}${here.state ? ` NOW: ${here.state}` : ""}`,
  ];
  const hereRec = recordText(here);
  if (hereRec) lines.push(`  RECORD OF THIS PLACE (true for good; the story must agree with it): ${hereRec}.`);
  for (const l of here.links) {
    const p = world.places.find((x) => x.id === l.to);
    if (!p) continue;
    lines.push(
      `  ${l.days} day${l.days === 1 ? "" : "s"} to [${p.id}] ${p.name} (${p.kind})${p.visited ? ", visited" : ""}: ${clip(p.note, 100)}${p.state ? ` NOW: ${clip(p.state, 60)}` : ""}${recordText(p) ? ` {RECORD: ${recordText(p)}}` : ""}`,
    );
  }
  const others = world.places.filter((p) => p.id !== here.id && !here.links.some((l) => l.to === p.id)).map((p) => `[${p.id}] ${p.name}${recordText(p) ? ` {${recordText(p)}}` : ""}`);
  if (others.length > 0) lines.push(`  Farther places: ${others.join(", ")}.`);
  if (world.properties.length > 0) {
    lines.push("PROPERTIES the party owns (income and upkeep in gold per 30 days):");
    for (const p of world.properties) {
      lines.push(
        `  ${p.name} (${p.kind}${p.where ? `, at ${p.where}` : ""}): income ${p.incomeGp}, upkeep ${p.upkeepGp}${p.staff ? `, staff: ${p.staff}` : ""}${p.note ? `. ${clip(p.note, 120)}` : ""}`,
      );
    }
  }
  return lines;
}
