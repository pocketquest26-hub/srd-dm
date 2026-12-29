/**
 * lib/domain.ts
 *
 * Organizations the player runs (a guild, farms, a smithy, an army, a kingdom's workers).
 * The game's own code keeps the exact numbers and does the weekly math and dice rolls,
 * so no AI call is needed to run them. The AI sees one short line per group; the player sees
 * only loose numbers in the Notes, unless a steward or lieutenant reports the finances.
 */

import { TIMES, type WorldClock } from "@/lib/world-clock";

export const ORG_KINDS = ["guild", "farm", "smithy", "army", "workshop", "court", "temple", "other"] as const;
export type OrgKind = (typeof ORG_KINDS)[number];

export interface Org {
  id: string;
  name: string;
  kind: OrgKind;
  members: number;
  /** Gold per 30 days, before loyalty and luck. */
  incomeGp30: number;
  upkeepGp30: number;
  loyalty: number; // 0 to 100
  task: string;
  /** What the group brings in or holds that matters (food, goods, gold), short lines the player reads above the tasks. Updated when a manager reports. */
  resources?: string;
  /** Hidden details for the AI only. */
  secrets: string;
  /** Gold the group has built up (negative means debt). The player collects it through a steward. */
  treasury: number;
  /** Story time, in minutes since day 1, of the last weekly tick. */
  lastTick: number;
  /** What the player has been told by a steward or lieutenant. */
  known?: { incomeGp30: number; upkeepGp30: number; treasury: number; day: number };
}

export interface Domain {
  orgs: Org[];
  /** Short happenings the AI must tell the player this turn (as a report), then they are cleared. */
  reports: string[];
  nextId: number;
}

export const MAX_ORGS = 3;
const MAX_MEMBERS = 5000;
const MAX_REPORTS = 4;
const WEEK = 7 * 24 * 60;
const MAX_CATCHUP_WEEKS = 8;

function isRec(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function txt(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}
function num(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}
function list(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}
function round2(n: number): number {
  return Math.round(n * 100) / 100;
}
function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

/** Story time in minutes since the start of day 1. */
export function absMinutes(clock: WorldClock): number {
  return ((clock.day - 1) * TIMES.length + Math.max(0, TIMES.indexOf(clock.time))) * 240 + (clock.carryMinutes ?? 0);
}

/** The game keeps groups fair: workers must be paid, and income per worker is capped. */
function clampOrg(o: Org): Org {
  const members = clamp(Math.round(o.members), 1, MAX_MEMBERS);
  const upkeepGp30 = round2(Math.max(o.upkeepGp30, members * 3));
  const incomeGp30 = round2(clamp(o.incomeGp30, 0, members * 10 + 30));
  return { ...o, members, upkeepGp30, incomeGp30, loyalty: clamp(Math.round(o.loyalty), 0, 100) };
}

const BAD: Record<OrgKind, string[]> = {
  guild: ["a safehouse was raided by the watch", "an informant sold names to a rival", "a trap went off on one of our own"],
  farm: ["blight hit the fields", "a storm flattened the crop", "thieves emptied a granary"],
  smithy: ["a forge fire ruined a batch of work", "a shipment of ore never arrived", "a rival undercut the prices"],
  army: ["a patrol was ambushed", "a sickness swept the barracks", "a squad deserted in the night"],
  workshop: ["a key tool was stolen", "a bad batch had to be thrown out", "a rival poached workers"],
  court: ["a noble snubbed the court", "a tax collector was robbed on the road", "a rumor of scandal spread"],
  temple: ["the offerings fell short", "a heretic stirred up the faithful", "a storm damaged the roof"],
  other: ["a supplier cheated them", "a worker was injured", "rumors of trouble spread"],
};
const GOOD: Record<OrgKind, string[]> = {
  guild: ["a spy overheard a valuable secret", "a quiet job paid very well", "a grateful family left a gift"],
  farm: ["the harvest was unusually rich", "a traveling buyer paid top price", "a new field was cleared early"],
  smithy: ["a fine commission came in", "a masterwork sold for a premium", "an apprentice showed rare talent"],
  army: ["a patrol drove off raiders", "recruits arrived eager and trained", "a deserter's plot was caught early"],
  workshop: ["a clever improvement saved time", "a big order came in", "a merchant offered a long contract"],
  court: ["a noble paid a generous visit", "a feast won new friends", "a dispute was settled in your favor"],
  temple: ["pilgrims filled the hall", "a miracle was rumored", "a rich donor gave generously"],
  other: ["a lucky break paid off", "a new customer arrived", "a worker found a smarter way"],
};

function pushReport(d: Domain, line: string): void {
  d.reports = [...d.reports, line.slice(0, 220)].slice(-MAX_REPORTS);
}

/** One week of work for one group. */
function weeklyTick(o: Org, d: Domain, rand: (maxExclusive: number) => number): Org {
  const luck = 0.8 + rand(5) * 0.1; // 0.8 to 1.2
  const loyaltyFactor = 0.5 + o.loyalty / 200; // 0.5 at loyalty 0, 1.0 at 100
  const gross = (o.incomeGp30 * 7 / 30) * loyaltyFactor * luck;
  const upkeep = o.upkeepGp30 * 7 / 30;
  let treasury = o.treasury + gross - upkeep;
  let loyalty = o.loyalty + (treasury < 0 ? -5 : 1);
  let members = o.members;
  const roll = rand(20) + 1;
  if (roll <= 2) {
    treasury -= gross; // a bad week wipes out a week of income
    members = Math.max(1, members - Math.ceil(members * 0.05));
    pushReport(d, `${o.name}: ${BAD[o.kind][rand(3)]}.`);
  } else if (roll >= 19) {
    treasury += gross;
    pushReport(d, `${o.name}: ${GOOD[o.kind][rand(3)]}.`);
  }
  if (loyalty <= 0) {
    members = Math.max(1, Math.floor(members * 0.8));
    loyalty = 15;
    pushReport(d, `${o.name}: unpaid and unhappy, many have walked away.`);
  }
  return clampOrg({ ...o, treasury: round2(treasury), loyalty, members, lastTick: o.lastTick + WEEK });
}

/** Runs every week that has passed since each group's last tick (at most a few, so catching up stays quick). */
export function tickDomain(domain: Domain | undefined, clock: WorldClock, rand: (maxExclusive: number) => number): Domain | undefined {
  if (!domain) return undefined;
  const now = absMinutes(clock);
  const d: Domain = { ...domain, reports: [], orgs: [] };
  for (const org of domain.orgs) {
    let o = org;
    let weeks = 0;
    while (now - o.lastTick >= WEEK) {
      if (weeks >= MAX_CATCHUP_WEEKS) {
        o = { ...o, lastTick: now - ((now - o.lastTick) % WEEK) };
        break;
      }
      o = weeklyTick(o, d, rand);
      weeks++;
    }
    d.orgs.push(o);
  }
  return d;
}

function findOrg(d: Domain, ref: unknown): Org | undefined {
  const r = txt(ref, 80).toLowerCase();
  if (!r) return undefined;
  return d.orgs.find((o) => o.id.toLowerCase() === r || o.name.toLowerCase() === r);
}

/**
 * Applies this turn's domain changes from the AI. Returns the new domain and the whole gold the player
 * collected from their groups' treasuries this turn.
 */
export function applyDomainChanges(
  domain: Domain | undefined,
  change: unknown,
  clock: WorldClock,
): { domain: Domain | undefined; collectedGp: number } {
  if (!isRec(change)) return { domain, collectedGp: 0 };
  const d: Domain = domain
    ? { ...domain, orgs: domain.orgs.map((o) => ({ ...o })), reports: [...domain.reports] }
    : { orgs: [], reports: [], nextId: 1 };
  const now = absMinutes(clock);
  let collectedGp = 0;

  for (const raw of list(change.create)) {
    if (!isRec(raw) || d.orgs.length >= MAX_ORGS) continue;
    const name = txt(raw.name, 60);
    if (!name || findOrg(d, name)) continue;
    const kind = ORG_KINDS.includes(raw.kind as OrgKind) ? (raw.kind as OrgKind) : "other";
    const members = num(raw.members) ?? 1;
    d.orgs.push(
      clampOrg({
        id: `o${d.nextId++}`,
        name,
        kind,
        members,
        incomeGp30: num(raw.income_gp_30) ?? 0,
        upkeepGp30: num(raw.upkeep_gp_30) ?? 0,
        loyalty: num(raw.loyalty) ?? 70,
        task: txt(raw.task, 900) || "Carrying on as usual",
        resources: txt(raw.resources, 500) || undefined,
        secrets: txt(raw.secrets, 400),
        treasury: 0,
        lastTick: now,
      }),
    );
  }

  d.orgs = d.orgs.map((o) => ({ ...o }));
  for (const raw of list(change.update)) {
    if (!isRec(raw)) continue;
    const o = findOrg(d, raw.ref ?? raw.id ?? raw.name);
    if (!o) continue;
    const task = txt(raw.task, 900);
    if (task) o.task = task;
    const resources = txt(raw.resources, 500);
    if (resources) o.resources = resources;
    const secrets = txt(raw.secrets, 400);
    if (secrets) o.secrets = secrets;
    const mc = num(raw.members_change);
    if (mc !== null) o.members = o.members + Math.round(mc);
    const inc = num(raw.income_gp_30);
    if (inc !== null) o.incomeGp30 = inc;
    const upk = num(raw.upkeep_gp_30);
    if (upk !== null) o.upkeepGp30 = upk;
    const lc = num(raw.loyalty_change);
    if (lc !== null) o.loyalty = o.loyalty + Math.round(lc);
    Object.assign(o, clampOrg(o));
  }

  for (const ref of list(change.reveal_finances)) {
    const o = findOrg(d, ref);
    if (!o) continue;
    o.known = { incomeGp30: o.incomeGp30, upkeepGp30: o.upkeepGp30, treasury: Math.floor(o.treasury), day: clock.day };
  }

  for (const ref of list(change.collect)) {
    const o = findOrg(d, ref);
    if (!o || o.treasury < 1) continue;
    const whole = Math.floor(o.treasury);
    collectedGp += whole;
    o.treasury = round2(o.treasury - whole);
  }

  for (const ref of list(change.remove)) {
    const o = findOrg(d, ref);
    if (o) d.orgs = d.orgs.filter((x) => x.id !== o.id);
  }

  return { domain: d.orgs.length > 0 || d.reports.length > 0 ? d : undefined, collectedGp };
}

/** The AI-only lines for the game state. */
export function domainPromptLines(domain: Domain | undefined): string[] {
  if (!domain || domain.orgs.length === 0) {
    return ["ORGANIZATIONS: none yet. If the player takes charge of a guild, farm, smithy, army, workshop, court or similar group, report domain_changes.create (see the ORGANIZATIONS rule)."];
  }
  const lines = [
    "ORGANIZATIONS (private; the exact numbers are yours to use. The game runs the weekly math, so never change gold or members yourself except through domain_changes. The player sees only loose numbers, and learns real finances only when a steward or lieutenant tells them):",
  ];
  for (const o of domain.orgs) {
    lines.push(
      `${o.id} "${o.name}" (${o.kind}): ${o.members} members; task: ${o.task}${o.resources ? `; resources: ${o.resources}` : ""}; income ${o.incomeGp30} gp/30d, upkeep ${o.upkeepGp30} gp/30d; loyalty ${o.loyalty}/100; treasury ${o.treasury} gp uncollected${o.secrets ? `; secrets: ${o.secrets}` : ""}`,
    );
  }
  if (domain.reports.length > 0) {
    lines.push(
      `ORGANIZATION REPORTS (these happened while the player was busy; tell the player this turn, naturally, as a report from a lieutenant or steward, in one or two sentences each, then move on): ${domain.reports.join(" ")}`,
    );
  }
  return lines;
}

/** A loose "about N" for the player's notes. */
export function looseCount(n: number): string {
  if (n < 12) return `${n}`;
  const step = n < 60 ? 5 : n < 300 ? 10 : n < 1000 ? 50 : 100;
  return `about ${Math.round(n / step) * step}`;
}
