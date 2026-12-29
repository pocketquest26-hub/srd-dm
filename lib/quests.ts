/**
 * lib/quests.ts
 *
 * The party's quests (one main quest, any number of side quests) and the hidden list of where named people are.
 * The AI reports changes; the game keeps the list, clamps the experience and pays it out exactly once.
 */

import type { CastEntry, IntelEntry, Quest } from "@/lib/campaign";

const MAX_QUESTS = 30;
const MAX_CAST = 60;
const MAX_MILESTONES = 8;

type Rec = Record<string, unknown>;

function isRec(v: unknown): v is Rec {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function txt(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function whole(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? Math.trunc(v) : null;
}

export function normKey(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export interface QuestAward {
  text: string;
  xp: number;
}

/** Side quests pay 10 to 50 XP per level of the character; main-quest milestones 50 to 100 per level. Anything above is cut down, anything below is raised. */
function sideXp(xp: number, level: number): number {
  return xp <= 0 ? 0 : Math.max(10 * level, Math.min(50 * level, xp));
}
function majorXp(xp: number, level: number): number {
  return xp <= 0 ? 0 : Math.max(50 * level, Math.min(100 * level, xp));
}

export function applyQuests(
  previous: Quest[] | undefined,
  change: unknown,
  level: number,
): { quests: Quest[]; awards: QuestAward[]; settle: string[] } {
  const quests: Quest[] = (previous ?? []).map((q) => ({ ...q, ...(q.milestones ? { milestones: q.milestones.map((m) => ({ ...m })) } : {}) }));
  const awards: QuestAward[] = [];
  const settle: string[] = [];
  if (!Array.isArray(change)) return { quests, awards, settle };

  for (const raw of change.slice(0, 8)) {
    if (!isRec(raw)) continue;
    const title = txt(raw.title, 80);
    if (!title) continue;
    const wantsMain = raw.kind === "main";
    let at = quests.findIndex((q) => normKey(q.title) === normKey(title));
    if (at < 0 && wantsMain) at = quests.findIndex((q) => q.kind === "main" && q.status === "active");
    const detail = txt(raw.detail, 260);
    const from = txt(raw.from, 60);
    const links = Array.isArray(raw.links) ? raw.links.map((l) => txt(l, 80)).filter(Boolean).slice(0, 6) : undefined;
    const xpIn = whole(raw.xp);
    const major = wantsMain || (at >= 0 && quests[at].kind === "main");
    const clampXp = (xp: number) => (major ? majorXp(xp, level) : sideXp(xp, level));
    const where = txt(raw.where, 60);

    if (at < 0) {
      if (!detail || quests.length >= MAX_QUESTS) continue;
      const q: Quest = {
        id: `q${Math.random().toString(36).slice(2, 8)}`,
        title,
        kind: wantsMain ? "main" : "side",
        detail,
        status: "active",
        xp: clampXp(xpIn ?? 0),
        ...(from ? { from } : {}),
        ...(where ? { where } : {}),
        ...(links && links.length > 0 ? { links } : {}),
      };
      if (wantsMain) quests.unshift(q);
      else quests.push(q);
      at = quests.findIndex((x) => x.id === q.id);
    } else {
      const q = quests[at];
      if (q.status === "abandoned") continue; // the player dropped it: it stays dropped
      if (detail) q.detail = detail;
      if (links && links.length > 0) q.links = links;
      if (xpIn !== null && q.status === "active") q.xp = clampXp(xpIn);
      if (where && !q.where) q.where = where;
      if (from && !q.from) q.from = from;
    }

    const q = quests[at];
    // Milestones: added by text, each paid once when finished.
    if (Array.isArray(raw.milestones)) {
      const ms = q.milestones ?? [];
      for (const m of raw.milestones.slice(0, MAX_MILESTONES)) {
        if (!isRec(m)) continue;
        const text = txt(m.text, 90);
        if (!text || ms.some((x) => normKey(x.text) === normKey(text)) || ms.length >= MAX_MILESTONES) continue;
        ms.push({ text, xp: majorXp(whole(m.xp) ?? 0, level) });
      }
      if (ms.length > 0) q.milestones = ms;
    }
    if (Array.isArray(raw.milestones_done) && q.milestones) {
      for (const t of raw.milestones_done.slice(0, 6)) {
        const key = normKey(txt(t, 90));
        const m = q.milestones.find((x) => !x.done && (normKey(x.text) === key || (key.length > 8 && normKey(x.text).includes(key))));
        if (!m) continue;
        m.done = true;
        if (m.xp > 0) awards.push({ text: `${q.title}: ${m.text}`, xp: m.xp });
      }
    }
    if (raw.status === "done" && q.status === "active") {
      q.status = "done";
      if (q.xp > 0) awards.push({ text: q.title, xp: q.xp });
      settle.push(...(q.links ?? []));
    }
  }
  return { quests: quests.slice(0, MAX_QUESTS), awards, settle };
}

/** Marks leads that belong to a finished or dropped quest as settled. */
export function settleIntel(intel: IntelEntry[] | undefined, subjects: string[]): IntelEntry[] | undefined {
  if (!intel || subjects.length === 0) return intel;
  const keys = subjects.map(normKey);
  return intel.map((e) => (keys.includes(normKey(e.subject)) ? { ...e, status: "done" as const } : e));
}

export function reclaimPromptLines(reclaim: { title: string; ok: boolean; roll: number }[] | undefined): string[] {
  if (!reclaim || reclaim.length === 0) return [];
  return reclaim.map((r) =>
    r.ok
      ? `QUEST TAKEN UP AGAIN (the game rolled ${r.roll}: it is still available): the player took up the dropped quest "${r.title}" again. Work it back into the story naturally; it is active again.`
      : `QUEST NO LONGER AVAILABLE (the game rolled ${r.roll}: it is gone): the player tried to take up the dropped quest "${r.title}" again, but it can no longer be done. In this turn's narration make up a short, believable reason (someone else finished it, the person left or died, the place changed, the chance passed) that fits the story and the records, and do not offer it again.`,
  );
}

export function questPromptLines(quests: Quest[] | undefined): string[] {
  if (!quests || quests.length === 0) {
    return [
      "QUESTS: none recorded yet. Report quest_updates with the MAIN quest on this turn or the next (what the party is really trying to achieve, from the character's backstory and the regional situation), with 3 to 5 milestones and their XP, and add side quests whenever someone asks the party for something or a clear goal comes up (see the QUESTS rule).",
    ];
  }
  const active = quests.filter((q) => q.status === "active");
  const done = quests.filter((q) => q.status === "done");
  const dropped = quests.filter((q) => q.status === "abandoned" && !q.unavailable);
  const lines = ["QUESTS (kept by the game and shown to the player in Notes; XP is paid by the game when you report a quest or milestone done):"];
  for (const q of active) {
    const ms = (q.milestones ?? []).map((m) => `${m.done ? "[done]" : "[open]"} ${m.text} (${m.xp} XP)`).join("; ");
    lines.push(`  - ${q.kind === "main" ? "MAIN" : "side"}: ${q.title}${q.from ? ` (from ${q.from}${q.where ? ` at ${q.where}` : ""})` : ""}: ${q.detail} [${q.xp} XP]${ms ? ` Milestones: ${ms}` : ""}`);
  }
  if (done.length > 0) lines.push(`  Finished: ${done.map((q) => q.title).join("; ")}`);
  if (dropped.length > 0) lines.push(`  Dropped by the player (do not offer these again unless the player asks): ${dropped.map((q) => q.title).join("; ")}`);
  return lines;
}

/** Hidden list of named people and where they are. A death in the ledger always wins. */
export function applyCast(previous: CastEntry[] | undefined, change: unknown, dead: string[]): CastEntry[] {
  const out = (previous ?? []).map((c) => ({ ...c }));
  if (Array.isArray(change)) {
    for (const raw of change.slice(0, 12)) {
      if (!isRec(raw)) continue;
      const name = txt(raw.name, 60);
      if (!name) continue;
      const status = (["alive", "dead", "captive", "fled", "away", "unknown"] as const).find((s) => s === raw.status) ?? "alive";
      const where = txt(raw.where, 60);
      const note = txt(raw.note, 100);
      const at = out.findIndex((c) => normKey(c.name) === normKey(name));
      const entry: CastEntry = { name, status, ...(where ? { where } : {}), ...(note ? { note } : {}) };
      if (at >= 0) out[at] = { ...out[at], ...entry };
      else out.push(entry);
    }
  }
  const deadKeys = dead.map(normKey);
  for (const c of out) if (deadKeys.includes(normKey(c.name))) c.status = "dead";
  while (out.length > MAX_CAST) {
    const old = out.findIndex((c) => c.status === "dead");
    out.splice(old >= 0 ? old : 0, 1);
  }
  return out;
}

export function castPromptLines(cast: CastEntry[] | undefined): string[] {
  if (!cast || cast.length === 0) return [];
  return [
    "WHERE EVERYONE IS (hidden from the player; true for good: the dead stay dead, and a person is only where this says unless the story moves them; update it with cast_updates when a named person is met, moves, is captured, flees or dies):",
    ...cast.map((c) => `  - ${c.name}: ${c.status}${c.where ? ` at ${c.where}` : ""}${c.note ? ` (${c.note})` : ""}`),
  ];
}
