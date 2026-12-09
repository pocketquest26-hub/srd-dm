/**
 * lib/resources.ts
 *
 * Class resources that are spent and recovered during play (currently the Monk's
 * Focus Points, called ki in older editions). The maximum is always worked out from the
 * character's class levels, so it stays correct after leveling up. Only "used" is stored.
 *
 * To add another resource (Rage, Bardic Inspiration, Channel Divinity...) add a line to DEFS.
 */

import type { PlaySheet } from "@/lib/campaign";
import { getClassLevels } from "@/lib/leveling";

export interface ResourceDef {
  id: string;
  name: string;
  /** Rest that gives all of them back. A Long Rest always does too. */
  recharge: "short" | "long";
  max: (sheet: PlaySheet) => number;
}

export interface ResourceStatus {
  id: string;
  name: string;
  max: number;
  used: number;
  recharge: "short" | "long";
}

function classLevel(sheet: PlaySheet, id: string): number {
  return getClassLevels(sheet)
    .filter((c) => c.classId === id)
    .reduce((sum, c) => sum + c.level, 0);
}

const DEFS: ResourceDef[] = [
  {
    // SRD 5.2.1 Monk: from level 2 you have Focus Points equal to your Monk level,
    // and regain all of them on a Short or Long Rest.
    id: "focus",
    name: "Focus Points (ki)",
    recharge: "short",
    max: (sheet) => {
      const lvl = classLevel(sheet, "monk");
      return lvl >= 2 ? lvl : 0;
    },
  },
];

/** The character's resources that apply right now, with how many are used. */
export function resourcesFor(sheet: PlaySheet): ResourceStatus[] {
  return DEFS.map((d) => {
    const max = d.max(sheet);
    const used = Math.min(max, Math.max(0, sheet.resourceUsed?.[d.id] ?? 0));
    return { id: d.id, name: d.name, max, used, recharge: d.recharge };
  }).filter((r) => r.max > 0);
}

/** Finds a resource by id or by (part of) its name, so the AI does not have to use the exact id. */
export function findResource(sheet: PlaySheet, key: string): ResourceStatus | null {
  const k = key.trim().toLowerCase();
  if (!k) return null;
  const all = resourcesFor(sheet);
  return (
    all.find((r) => r.id === k) ??
    all.find((r) => r.name.toLowerCase().includes(k) || k.includes(r.id) || (k === "ki" && r.id === "focus")) ??
    null
  );
}
