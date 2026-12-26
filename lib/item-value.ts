/**
 * lib/item-value.ts
 *
 * Gold value of an item for the dragon's hoard. Nobody is ever asked what something costs: the SRD price is used when
 * the item is in the table, otherwise a fair average for that kind of item (tools, gear, weapons, armor, gems...),
 * and magic items go by rarity. Prices are written from the SRD equipment tables; spot-check against the SRD text.
 */

import type { EquipmentItem } from "@/lib/srd-data";
import { categoryOf } from "@/lib/item-info";

/** Price in gold pieces of one of each item, by lowercase name. */
const PRICES: Record<string, number> = {
  // Simple weapons
  club: 0.1, dagger: 2, greatclub: 0.2, handaxe: 5, javelin: 0.5, "light hammer": 2, mace: 5, quarterstaff: 0.2, sickle: 1, spear: 1,
  dart: 0.05, "light crossbow": 25, shortbow: 25, sling: 0.1,
  // Martial weapons
  battleaxe: 10, flail: 10, glaive: 20, greataxe: 30, greatsword: 50, halberd: 20, lance: 10, longsword: 15, maul: 10, morningstar: 15,
  pike: 5, rapier: 25, scimitar: 25, shortsword: 10, trident: 5, "war pick": 5, warhammer: 15, whip: 2,
  blowgun: 10, "hand crossbow": 75, "heavy crossbow": 50, longbow: 50, musket: 500, pistol: 250,
  arrow: 0.05, arrows: 0.05, bolt: 0.05, bolts: 0.05, "crossbow bolts": 0.05, "sling bullet": 0.01, "sling bullets": 0.01,
  // Armor
  padded: 5, "padded armor": 5, leather: 10, "leather armor": 10, "studded leather": 45, "studded leather armor": 45, hide: 10, "hide armor": 10,
  "chain shirt": 50, "scale mail": 50, breastplate: 400, "half plate": 750, "half plate armor": 750, "ring mail": 30, "chain mail": 75,
  splint: 200, "splint armor": 200, plate: 1500, "plate armor": 1500, shield: 10,
  // Gear
  backpack: 2, bedroll: 1, blanket: 0.5, bell: 1, "block and tackle": 1, book: 25, bucket: 0.05, caltrops: 1, candle: 0.01, chain: 5, chest: 5,
  "climber's kit": 25, "component pouch": 25, crowbar: 2, flask: 0.02, "grappling hook": 2, hammer: 1, "healer's kit": 5, "holy water": 25,
  "hooded lantern": 5, "bullseye lantern": 10, lamp: 0.5, lantern: 5, ladder: 0.1, "magnifying glass": 100, manacles: 2, mirror: 5, net: 1,
  oil: 0.1, paper: 0.2, parchment: 0.1, piton: 0.05, pole: 0.05, pot: 0.5, pouch: 0.5, quiver: 1, rations: 0.5, ration: 0.5, robe: 1, rope: 1,
  "hempen rope": 1, "silk rope": 10, sack: 0.01, shovel: 2, "signal whistle": 0.05, spellbook: 50, spyglass: 1000, tent: 2, tinderbox: 0.5,
  torch: 0.01, vial: 1, waterskin: 0.2, hourglass: 25, "holy symbol": 5, amulet: 5, reliquary: 5,
  "traveler's clothes": 2, "common clothes": 0.5, "fine clothes": 15, costume: 5,
  // Packs
  "burglar's pack": 16, "diplomat's pack": 39, "dungeoneer's pack": 12, "entertainer's pack": 40, "explorer's pack": 10, "priest's pack": 33, "scholar's pack": 40,
  // Tools
  "thieves' tools": 25, "thieves tools": 25, "disguise kit": 25, "forgery kit": 15, "herbalism kit": 5, "poisoner's kit": 50, "navigator's tools": 25,
  "smith's tools": 20, "carpenter's tools": 8, "cook's utensils": 1, "tinker's tools": 50, "mason's tools": 10, "cartographer's tools": 15,
  "alchemist's supplies": 50, "brewer's supplies": 20, "calligrapher's supplies": 10, "jeweler's tools": 25, "leatherworker's tools": 5,
  "painter's supplies": 10, "potter's tools": 10, "weaver's tools": 1, "woodcarver's tools": 1, "glassblower's tools": 30, "cobbler's tools": 5,
  "gaming set": 5, "dice set": 0.1, "playing cards": 0.5, "musical instrument": 30, lute: 35, flute: 2, drum: 6, horn: 3, lyre: 30, viol: 30,
};

/** A fair average price for one of a kind when the exact name is not in the table. */
const CATEGORY_AVERAGE: { match: RegExp; gp: number }[] = [
  { match: /(tools?|kit|supplies|instrument|set)\b/i, gp: 25 },
  { match: /\b(sword|blade|axe|spear|mace|hammer|bow|crossbow|staff|club|flail|whip|pike|lance|glaive|halberd|trident)\b/i, gp: 15 },
  { match: /\b(armor|mail|plate|shield|helm|helmet|gauntlet|greaves)\b/i, gp: 50 },
  { match: /\b(clothes|cloak|boots|gloves|hat|robe|tunic|belt)\b/i, gp: 2 },
  { match: /\b(pack|bag|sack|pouch|satchel|backpack)\b/i, gp: 2 },
  { match: /\b(book|scroll|map|tome|journal)\b/i, gp: 25 },
  { match: /\b(gem|jewel|ruby|emerald|sapphire|diamond|pearl|opal|topaz|garnet|amethyst)\w*\b/i, gp: 100 },
  { match: /\b(ring|necklace|brooch|bracelet|crown|circlet|goblet|chalice|statue|figurine|idol|painting|tapestry|art)\b/i, gp: 250 },
];

/**
 * Raw and cured hides, pelts, furs and leather pieces. The SRD gives no price for these, so the game uses fair house
 * values by the size of the animal (a goat's hide is not "hide armor", which would be 10 gp).
 */
function rawHideGp(lower: string, category?: string): number | null {
  if (!/(pelt|skin|hide|fur|leather)s?\b/.test(lower)) return null;
  if (/armou?r|shield|boots?|gloves?|bracers?|jerkin|vest|cap\b|tools?|kit|waterskin|wineskin|bag|pouch|sack|backpack|satchel|belt|strap|bound|cover|sheath|scabbard/.test(lower)) return null;
  if (/armor|weapon|tool/i.test(category ?? "")) return null;
  if (/\b(rabbit|hare|squirrel|rat|weasel|stoat|marten|muskrat|mink|bird|grouse|chicken)\b/.test(lower)) return 0.2;
  if (/\b(wolf|bear|elk|moose|cow|ox|bull|horse|cattle|tiger|lion|boar|stag|dire|giant)\b/.test(lower)) return 5;
  if (/\b(fox|otter|badger|beaver|lynx|deer|doe|fawn|bobcat|wolverine|coyote)\b/.test(lower)) return 2;
  return 1; // goat, sheep, lamb, kid, pig, calf, or an unnamed hide or leather piece
}

/**
 * Meat, game and fish by the pound. The SRD lists "Meat, chunk" at 3 sp and "Fish" at 1 sp, so the game prices raw meat
 * from that: red meat 3 sp a pound, small game and birds 2 sp, fish 1 sp. Salted, smoked, cured or dried meat keeps and
 * is worth double. An item with no weight is counted as one pound.
 */
function meatGp(lower: string, category?: string, weight?: number): number | null {
  if (/armor|weapon|tool/i.test(category ?? "")) return null;
  if (/(hide|pelt|skin|fur|feather|bone|horn|antler|tooth|claw|leather|egg|ration|stew|soup|bread|trap|snare|cord|wire)/.test(lower)) return null;
  const fish = /\b(fish|trout|perch|carp|eel|pike|crayfish|salmon|bass|catfish)\b/.test(lower);
  const small = /\b(hare|rabbit|squirrel|grouse|quail|pheasant|turkey|duck|goose|chicken|fowl|partridge|beaver|marmot|bird)\b/.test(lower);
  const red = /\b(meat|mutton|goat|kid|lamb|sheep|beef|pork|venison|boar|elk|deer|bacon|ham|jerky|steak|haunch|joint|ribs|carcass|bear|wolf|horse)\b/.test(lower);
  const isFood = /food/i.test(category ?? "");
  if (!fish && !small && !red) return null;
  if (!isFood && !/\b(meat|jerky|steak|haunch|joint|ribs|carcass|\(raw\)|salted|smoked|cured)\b/.test(lower)) return null;
  const perLb = fish ? 0.1 : small ? 0.2 : 0.3;
  const preserved = /\b(salted|smoked|cured|dried|jerky|pickled)\b/.test(lower) ? 2 : 1;
  const lb = typeof weight === "number" && weight > 0 ? weight : 1;
  return Math.round(perLb * preserved * lb * 1000) / 1000;
}

/** Gold value of a single one of an item. Magic items go by rarity; the rest by SRD price or the average of their kind. */
export function unitValueGp(item: Pick<EquipmentItem, "name" | "category" | "rarity"> & Partial<EquipmentItem>): number {
  const plus = /\+\s*([123])\b/.exec(item.name);
  const lowerName = item.name.toLowerCase().replace(/\s+x\d+$/, "").trim();
  // The Dungeon Master sometimes tags plain goods (a rabbit hide, a rope) with the rarity "Common", which is a magic
  // item rarity worth 100 gp. Ordinary hides, meat and everyday goods are never priced by it.
  const plainGoods =
    !plus &&
    (rawHideGp(lowerName, item.category) !== null ||
      meatGp(lowerName, item.category, item.weight) !== null ||
      (/^(other|gear|food|container|tool|quest item)$/i.test(item.category ?? "") &&
        !/\bof\b|potion|scroll|elixir|wand|\brod\b|talisman|charm/i.test(lowerName))) &&
    /^(common|ordinary|none|mundane)$/i.test(item.rarity?.trim() ?? "");
  const rarity = (plainGoods ? "" : item.rarity?.trim() || (plus ? (plus[1] === "1" ? "uncommon" : plus[1] === "2" ? "rare" : "very rare") : "")).toLowerCase();
  if (rarity && rarity !== "ordinary" && rarity !== "none" && rarity !== "mundane") {
    const r = rarity.replace(/_/g, " ");
    if (r.includes("legendary") || r.includes("artifact")) return 250000;
    if (r.includes("very rare")) return 50000;
    if (r.includes("rare")) return 5000;
    if (r.includes("uncommon")) return 500;
    if (r.includes("common")) return 100;
  }
  const lower = item.name.toLowerCase().replace(/\s+x\d+$/, "").trim();
  const raw = rawHideGp(lower, item.category);
  if (raw !== null) return raw;
  const meat = meatGp(lower, item.category, item.weight);
  if (meat !== null) return meat;
  if (PRICES[lower] !== undefined) return PRICES[lower];
  const singular = lower.replace(/s$/, "");
  if (PRICES[singular] !== undefined) return PRICES[singular];
  for (const key of Object.keys(PRICES)) {
    if (key.length >= 4 && lower.includes(key)) return PRICES[key];
  }
  for (const c of CATEGORY_AVERAGE) if (c.match.test(lower)) return c.gp;
  const cat = (item.category || categoryOf(item as EquipmentItem) || "").toLowerCase();
  if (cat.includes("junk")) return 0.1;
  if (cat.includes("weapon")) return 15;
  if (cat.includes("armor")) return 50;
  if (cat.includes("tool")) return 25;
  if (cat.includes("quest")) return 0;
  return 1;
}

/** Value of a whole stack, in whole gold pieces (at least 1 unless it is worth nothing). */
export function stackValueGp(item: EquipmentItem): number {
  const unit = unitValueGp(item);
  const total = unit * Math.max(1, item.quantity);
  return total <= 0 ? 0 : Math.max(1, Math.round(total));
}

/** Treasure like gems and art sells for its full value to a merchant; everything else sells for half. */
export function sellsAtFull(name: string): boolean {
  return /\b(gem|jewel|ruby|emerald|sapphire|diamond|pearl|opal|topaz|garnet|amethyst|painting|statue|goblet|crown|tapestry|idol|necklace|brooch|figurine|chalice|coins?)\w*\b/i.test(name);
}
