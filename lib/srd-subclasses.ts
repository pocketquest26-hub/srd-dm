import data from "./srd-subclasses.json";
import { CUSTOM_SUBCLASSES } from "@/lib/custom-subclasses";

export interface SubclassFeature {
  name: string;
  level: number;
  description: string;
}

const SUBCLASSES = data as unknown as Record<string, SubclassFeature[]>;
for (const c of CUSTOM_SUBCLASSES) SUBCLASSES[c.name] = c.features;

/** Features of an SRD subclass gained at exactly this class level (empty if not downloaded). */
export function subclassFeaturesAt(subclass: string | undefined, classLevel: number): SubclassFeature[] {
  if (!subclass) return [];
  return (SUBCLASSES[subclass] ?? []).filter((f) => f.level === classLevel);
}

export function subclassFeaturesLoaded(subclass: string): boolean {
  return (SUBCLASSES[subclass] ?? []).length > 0;
}

/** Every known feature of a subclass, lowest level first. */
export function subclassFeatureList(subclass: string): SubclassFeature[] {
  return [...(SUBCLASSES[subclass] ?? [])].sort((a, b) => a.level - b.level);
}
