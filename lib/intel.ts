/**
 * lib/intel.ts
 *
 * What the party has been told (where captives are held, who knows what, where a hideout is). The AI reports it
 * once; the game keeps it, so the same lead is never invented twice and never forgotten.
 */

import type { IntelEntry } from "@/lib/campaign";

const MAX_INTEL = 30;

type Rec = Record<string, unknown>;

function isRec(v: unknown): v is Rec {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function txt(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function key(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/** Adds or updates leads. A lead with the same subject is updated in place (never doubled). */
export function applyIntel(previous: IntelEntry[] | undefined, change: unknown): IntelEntry[] {
  const out = (previous ?? []).map((e) => ({ ...e }));
  if (!Array.isArray(change)) return out;
  for (const raw of change.slice(0, 8)) {
    if (!isRec(raw)) continue;
    const subject = txt(raw.subject, 80);
    const detail = txt(raw.detail, 220);
    if (!subject || !detail) continue;
    const where = txt(raw.where, 60);
    const status = raw.status === "done" ? "done" : "open";
    const at = out.findIndex((e) => key(e.subject) === key(subject));
    const entry: IntelEntry = { subject, detail, ...(where ? { where } : {}), status };
    if (at >= 0) out[at] = { ...out[at], ...entry };
    else out.push(entry);
  }
  // Finished leads fall off first when the list is full.
  while (out.length > MAX_INTEL) {
    const done = out.findIndex((e) => e.status === "done");
    out.splice(done >= 0 ? done : 0, 1);
  }
  return out;
}

export function intelPromptLines(intel: IntelEntry[] | undefined): string[] {
  if (!intel || intel.length === 0) return [];
  const open = intel.filter((e) => e.status !== "done");
  const done = intel.filter((e) => e.status === "done");
  const lines = [
    "WHAT THE PARTY HAS LEARNED (leads and facts the game keeps; they are TRUE and fixed: never contradict them, never invent a different answer for the same question, never send the party back to a place they already dealt with, and when the party learns more about one, report it with the same subject so it updates):",
  ];
  for (const e of open) lines.push(`  - ${e.subject}${e.where ? ` [${e.where}]` : ""}: ${e.detail}`);
  if (done.length > 0) lines.push(`  Settled: ${done.map((e) => `${e.subject}${e.where ? ` [${e.where}]` : ""}: ${e.detail}`).join(" | ")}`);
  return lines;
}
