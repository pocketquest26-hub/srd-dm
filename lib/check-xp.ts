/**
 * Experience for skill checks. The DM reports the DC of every skill check the party rolls (skill_check_dcs); the game
 * reads the rolled total from the roll token in the story, and pays the experience itself when the total meets the DC.
 * Saving throws, attack rolls and initiative never pay.
 */

const TOKEN = /\u27e6([^\u27e7]*)\u27e7/g;
const D20 = /^(.*?):\s*(\d+)\/20(?:\s*([+-][^=]*?))?(?:\s*=\s*(-?\d+))?\s*$/;
const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, "");

/** XP each party member earns for passing a check of this DC (flat, not scaled by level). */
export function checkXpForDc(dc: number): number {
  if (dc >= 23) return 50;
  if (dc >= 18) return 25;
  if (dc >= 13) return 10;
  if (dc >= 10) return 5;
  return 0;
}

export interface RolledCheck {
  label: string;
  total: number;
}

/** Skill and ability checks rolled by the player or a party member, read from the story's roll tokens. */
export function partyChecks(text: string, partyNames: string[]): RolledCheck[] {
  const out: RolledCheck[] = [];
  const party = partyNames.map(norm).filter(Boolean);
  for (const m of text.matchAll(TOKEN)) {
    const d = D20.exec(m[1].trim());
    if (!d || d[4] === undefined) continue;
    const label = d[1].trim();
    if (!/\bcheck\b/i.test(label) || /\b(?:save|saving|attack|initiative|damage|death)\b/i.test(label)) continue;
    const who = /\(([^)]*)\)\s*$/.exec(label);
    if (who) {
      const n = norm(who[1]);
      const first = norm(who[1].split(/\s+/)[0] ?? "");
      if (!n || !party.some((p) => p === n || p.includes(n) || n.includes(p) || (first && p.startsWith(first)))) continue;
    }
    out.push({ label, total: Number(d[4]) });
  }
  return out;
}

interface Reported {
  check: string;
  dc: number;
  obstacle: string;
}

function reportedChecks(report: unknown): Reported[] {
  const r = report && typeof report === "object" ? (report as Record<string, unknown>) : {};
  const list = Array.isArray(r.skill_check_dcs) ? r.skill_check_dcs : [];
  const out: Reported[] = [];
  for (const e of list.slice(0, 20)) {
    if (!e || typeof e !== "object") continue;
    const o = e as Record<string, unknown>;
    const dc = Math.round(Number(o.dc));
    if (typeof o.check !== "string" || !Number.isFinite(dc)) continue;
    out.push({ check: o.check, dc, obstacle: typeof o.obstacle === "string" ? o.obstacle.trim().slice(0, 60) : "" });
  }
  return out;
}

/** Matches each rolled check to its reported DC (each roll is used once, in order). */
function pair(rolled: RolledCheck[], reported: Reported[]) {
  const left = [...reported];
  const pairs: { roll: RolledCheck; rep: Reported | null }[] = [];
  for (const roll of rolled) {
    const at = left.findIndex((r) => norm(r.check) === norm(roll.label));
    pairs.push({ roll, rep: at >= 0 ? left.splice(at, 1)[0] : null });
  }
  return pairs;
}

/** XP for the passed checks: one award per obstacle (the hardest passed check against it), flat by DC. */
export function skillCheckXp(resolvedText: string, report: unknown, partyNames: string[]): { xp: number; obstacles: string[] } {
  const best = new Map<string, { xp: number; name: string }>();
  for (const { roll, rep } of pair(partyChecks(resolvedText, partyNames), reportedChecks(report))) {
    if (!rep || roll.total < rep.dc) continue;
    const xp = checkXpForDc(rep.dc);
    if (xp <= 0) continue;
    const name = rep.obstacle || rep.check;
    const key = norm(name);
    const cur = best.get(key);
    if (!cur || xp > cur.xp) best.set(key, { xp, name });
  }
  const vals = [...best.values()];
  return { xp: vals.reduce((t, v) => t + v.xp, 0), obstacles: vals.map((v) => v.name) };
}

/** Flags skill checks rolled by the party whose DC was not reported (the game cannot pay or skip them without it). */
export function auditSkillChecksReported(resolvedText: string, report: unknown, partyNames: string[]): string[] {
  const missing = pair(partyChecks(resolvedText, partyNames), reportedChecks(report)).filter((p) => !p.rep).map((p) => p.roll.label);
  if (missing.length === 0) return [];
  return [
    `These skill checks were rolled but have no entry in skill_check_dcs: ${[...new Set(missing)].join("; ")}. Call report_turn again with the SAME rolls and add, for each one, skill_check_dcs {check: the exact roll label, dc: the DC you fixed before rolling, obstacle: a few words naming what stands in the way}. The game pays any experience itself from the total and the DC, so do not put skill-check XP in xp_gained.`,
  ];
}
