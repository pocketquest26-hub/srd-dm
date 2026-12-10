/**
 * lib/item-info.ts
 *
 * The category and rarity shown for each item in the Inventory.
 * The Dungeon Master sets them for new items (that is the only way to know a Quest Item or Junk).
 * For everything else the game makes a sensible guess from the item's name.
 */

import type { EquipmentItem } from "@/lib/srd-data";

export const CATEGORIES = [
  "Weapon",
  "Armor",
  "Jewelry",
  "Clothing",
  "Food",
  "Potion",
  "Scroll",
  "Tool",
  "Container",
  "Gear",
  "Quest Item",
  "Other",
] as const;
export type Category = (typeof CATEGORIES)[number];

/** Rarities as the SRD names them, lowest to highest. Ordinary gear counts as Common. */
export const RARITIES = ["Common", "Uncommon", "Rare", "Very Rare", "Legendary", "Unique"] as const;
export type Rarity = (typeof RARITIES)[number];

const WEAPONS =
  /\b(club|dagger|greatclub|handaxe|javelin|light hammer|mace|quarterstaff|sickle|spear|dart|crossbow|shortbow|longbow|sling|battleaxe|flail|glaive|greataxe|greatsword|halberd|lance|longsword|maul|morningstar|pike|rapier|scimitar|shortsword|trident|war pick|warhammer|whip|blowgun|musket|pistol|bow|sword|axe|arrows?|bolts?|bullets?|needles?)\b/;
const ARMOR =
  /\b(armor|padded|leather|studded leather|hide|chain shirt|scale mail|breastplate|half plate|ring mail|chain mail|splint|plate|shield|helm|helmet|gauntlets?|greaves|bracers?)\b/;
const JEWELRY = /\b(ring|amulet|necklace|pendant|circlet|brooch|bracelet|earrings?|medallion|locket|signet|crown|tiara)\b/;
const FOOD = /\b(rations?|bread|cheese|ale|wine|beer|mead|meat|jerky|stew|fruit|apples?|fish|biscuits?|food|meal|soup|pie|honey|flour|spices?)\b/;
const POTION = /\b(potions?|elixir|philter|oil of|antitoxin|holy water|vials?)\b/;
const SCROLL = /\b(scrolls?|spellbook)\b/;
const TOOL =
  /\b(tools?|supplies|kit|utensils|instrument|lute|flute|drum|lyre|horn|bagpipes|dulcimer|viol|shawm|pan flute|gaming set|playing cards|dice|crowbar|hammer|shovel|rope|pitons?|grappling hook|lantern|lamp|torch|tinderbox|spyglass|magnifying glass|ladder|manacles|net|caltrops|holy symbol|component pouch)\b/;
const CLOTHING = /\b(clothes|robes?|cloak|boots|gloves|hat|cap|belt|costume|vestments?|tunic|scarf)\b/;
const CONTAINER = /\b(backpack|sack|pouch|bag|chest|case|quiver|pack|haversack|bucket|flask|waterskin|barrel|basket|satchel)\b/;

export function categoryOf(item: EquipmentItem): string {
  const given = item.category?.trim();
  if (given) return /^(junk|treasure)$/i.test(given) ? "Other" : given;
  const n = item.name.toLowerCase();
  if (SCROLL.test(n)) return "Scroll";
  if (POTION.test(n)) return "Potion";
  if (/\bring mail\b/.test(n)) return "Armor";
  if (JEWELRY.test(n)) return "Jewelry";
  if (ARMOR.test(n) && !/\bleather(workers?)?['s]* tools\b/.test(n)) return "Armor";
  if (WEAPONS.test(n)) return "Weapon";
  if (FOOD.test(n)) return "Food";
  if (CLOTHING.test(n)) return "Clothing";
  if (CONTAINER.test(n)) return "Container";
  if (TOOL.test(n)) return "Tool";
  return "Gear";
}

export function rarityOf(item: EquipmentItem): string {
  if (item.rarity && item.rarity.trim() && item.rarity.trim().toLowerCase() !== "mundane") return item.rarity.trim();
  const n = item.name.toLowerCase();
  const plus = /\+\s*([123])\b/.exec(n);
  if (plus) return plus[1] === "1" ? "Uncommon" : plus[1] === "2" ? "Rare" : "Very Rare";
  return "Common";
}

export function rarityRank(r: string): number {
  const i = RARITIES.findIndex((x) => x.toLowerCase() === r.toLowerCase());
  return i < 0 ? 0 : i;
}

/** Text color for a rarity: Common keeps the normal color, the rest are colored. */
export function rarityTextClass(rarity: string): string {
  switch (rarity.toLowerCase()) {
    case "uncommon":
      return "text-green-400";
    case "rare":
      return "text-blue-400";
    case "very rare":
      return "text-purple-400";
    case "legendary":
      return "text-orange-400";
    case "unique":
      return "text-red-400";
    default:
      return "";
  }
}

/** Splits text into pieces so item names can be shown in their rarity color. `colors` maps lowercase names to a class. */
export function colorSegments(input: string, colors: Map<string, string>): { text: string; cls: string }[] {
  const names = [...colors.keys()].filter((n) => n.length > 0).sort((a, b) => b.length - a.length);
  if (names.length === 0 || input.length === 0) return [{ text: input, cls: "" }];
  const escaped = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const re = new RegExp(`(${escaped.join("|")})`, "gi");
  const out: { text: string; cls: string }[] = [];
  let last = 0;
  for (const m of input.matchAll(re)) {
    const at = m.index ?? 0;
    if (at > last) out.push({ text: input.slice(last, at), cls: "" });
    out.push({ text: m[0], cls: colors.get(m[0].toLowerCase()) ?? "" });
    last = at + m[0].length;
  }
  if (last < input.length) out.push({ text: input.slice(last), cls: "" });
  return out;
}
