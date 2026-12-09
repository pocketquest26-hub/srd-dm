/**
 * SRD 5.2.1 magic items, downloaded from Open5e into lib/srd-items.json by
 * scripts/fetch-items.mjs before every build. If the file is empty the game simply
 * skips the list.
 */

import raw from "./srd-items.json";
import customRaw from "./custom-items.json";

export interface SrdMagicItem {
  name: string;
  category: string;
  rarity: string;
  attunement: boolean;
  description: string;
}

/**
 * Magic items the game owner has approved from other sources. They are listed in lib/custom-items.json
 * (name, category, rarity, attunement, description, source) and are allowed in the game next to the SRD items.
 */
export const CUSTOM_ITEMS: SrdMagicItem[] = (customRaw as SrdMagicItem[]).filter(
  (i) => i && typeof i.name === "string" && i.name.length > 0,
);

export const MAGIC_ITEMS: SrdMagicItem[] = (raw as SrdMagicItem[])
  .filter((i) => i && typeof i.name === "string" && i.name.length > 0)
  .sort((a, b) => a.name.localeCompare(b.name));

export const MAGIC_ITEMS_LOADED = MAGIC_ITEMS.length > 0 || CUSTOM_ITEMS.length > 0;

const RARITY_ORDER = ["common", "uncommon", "rare", "very rare", "legendary", "artifact"];

/** A compact list for the Dungeon Master's instructions: names grouped by rarity. */
export function magicItemPromptList(): string {
  if (!MAGIC_ITEMS_LOADED) return "";
  // Safety: a list this long would not be the SRD list and would make every turn expensive.
  if (MAGIC_ITEMS.length > 600) return "";
  const groups = new Map<string, string[]>();
  for (const i of [...MAGIC_ITEMS, ...CUSTOM_ITEMS]) {
    const r = i.rarity || "varies";
    groups.set(r, [...(groups.get(r) ?? []), i.attunement ? `${i.name} (attunement)` : i.name]);
  }
  const keys = [...groups.keys()].sort(
    (a, b) => (RARITY_ORDER.indexOf(a) + 1 || 99) - (RARITY_ORDER.indexOf(b) + 1 || 99),
  );
  return keys.map((k) => `${k}: ${groups.get(k)!.join("; ")}`).join("\n");
}

/** Full rules text for the owner's extra items, because the Dungeon Master cannot look them up in the SRD. */
export function customItemDetails(): string {
  return CUSTOM_ITEMS.map(
    (i) => `${i.name} (${i.rarity || "varies"}${i.attunement ? ", requires attunement" : ""}): ${i.description}`,
  ).join("\n");
}

/** The owner's tattoo items (category "Tattoo"). They are bought from a tattooist and cost extra. */
export const TATTOO_ITEMS: SrdMagicItem[] = CUSTOM_ITEMS.filter((i) => i.category.toLowerCase() === "tattoo");
