/**
 * lib/item-weights.ts
 *
 * Weights (in pounds) of common SRD 5.2.1 equipment, plus the few items that change how much
 * the party can carry: extradimensional bags, strength-setting gear, and pack animals.
 * Written from the SRD equipment tables; spot-check against the SRD text.
 */

/** Weight of one of each item, by lowercase name. */
const WEIGHTS: Record<string, number> = {
  // Simple melee weapons
  club: 2, dagger: 1, greatclub: 10, handaxe: 2, javelin: 2, "light hammer": 2, mace: 4, quarterstaff: 4,
  sickle: 2, spear: 3,
  // Simple ranged weapons
  dart: 0.25, "light crossbow": 5, shortbow: 2, sling: 0,
  // Martial melee weapons
  battleaxe: 4, flail: 2, glaive: 6, greataxe: 7, greatsword: 6, halberd: 6, lance: 6, longsword: 3, maul: 10,
  morningstar: 4, pike: 18, rapier: 2, scimitar: 3, shortsword: 2, trident: 4, "war pick": 2, warhammer: 5, whip: 3,
  // Martial ranged weapons
  blowgun: 1, "hand crossbow": 3, "heavy crossbow": 18, longbow: 2, musket: 10, pistol: 3,
  // Ammunition (per 20 arrows, 20 bolts, 20 bullets, or 50 needles)
  arrow: 0.05, arrows: 0.05, bolt: 0.075, bolts: 0.075, "sling bullet": 0.075, "sling bullets": 0.075,
  "blowgun needle": 0.02, "blowgun needles": 0.02,
  // Armor
  padded: 8, "padded armor": 8, leather: 10, "leather armor": 10, "studded leather": 13, "studded leather armor": 13,
  hide: 12, "hide armor": 12, "chain shirt": 20, "scale mail": 45, breastplate: 20, "half plate": 40,
  "half plate armor": 40, "ring mail": 40, "chain mail": 55, splint: 60, "splint armor": 60, plate: 65,
  "plate armor": 65, shield: 6,
  // Packs
  "burglar's pack": 42, "diplomat's pack": 39, "dungeoneer's pack": 55, "entertainer's pack": 38,
  "explorer's pack": 55, "priest's pack": 29, "scholar's pack": 22,
  // Adventuring gear
  backpack: 5, bedroll: 7, blanket: 3, bell: 0, "block and tackle": 5, book: 5, bucket: 2, caltrops: 2,
  candle: 0, case: 1, chain: 10, chest: 25, "climber's kit": 12, "component pouch": 2, crowbar: 5, flask: 1,
  "grappling hook": 4, hammer: 3, "healer's kit": 3, "holy water": 1, "hooded lantern": 2, "bullseye lantern": 2,
  lamp: 1, lantern: 2, ladder: 25, "magnifying glass": 0, manacles: 6, mirror: 0.5, net: 3, oil: 1, paper: 0,
  parchment: 0, piton: 0.25, pole: 7, pot: 10, pouch: 1, quiver: 1, rations: 2, ration: 2, robe: 4, rope: 5,
  sack: 0.5, shovel: 5, "signal whistle": 0, spellbook: 3, spyglass: 1, tent: 20, tinderbox: 1, torch: 1,
  vial: 0, waterskin: 5, "ink pen": 0, ink: 0, hourglass: 1, "holy symbol": 1, amulet: 1, emblem: 0, reliquary: 2,
  "traveler's clothes": 4, "common clothes": 3, "fine clothes": 6, costume: 4, clothes: 4,
  // Tools and kits
  "alchemist's supplies": 8, "brewer's supplies": 9, "calligrapher's supplies": 5, "carpenter's tools": 6,
  "cartographer's tools": 6, "cobbler's tools": 5, "cook's utensils": 8, "glassblower's tools": 5,
  "jeweler's tools": 2, "leatherworker's tools": 5, "mason's tools": 8, "painter's supplies": 5,
  "potter's tools": 3, "smith's tools": 8, "tinker's tools": 10, "weaver's tools": 5, "woodcarver's tools": 5,
  "disguise kit": 3, "forgery kit": 5, "herbalism kit": 3, "navigator's tools": 2, "poisoner's kit": 2,
  "thieves' tools": 1, "gaming set": 0, "playing cards": 0, dice: 0,
  // Musical instruments
  bagpipes: 6, drum: 3, dulcimer: 10, flute: 1, horn: 2, lute: 2, lyre: 2, "pan flute": 0.5, shawm: 1, viol: 1,
  // Common magic items that weigh something of their own
  "bag of holding": 15, "handy haversack": 5, "bag of tricks": 0.5,
};

/** Pack animals and mounts: weight they let the party carry (they are not carried themselves). */
const CARRY_CAPACITY: Record<string, number> = {
  camel: 450, donkey: 420, "draft horse": 540, elephant: 1320, mastiff: 195, mule: 420, pony: 225,
  "riding horse": 480, warhorse: 540, horse: 480,
};

/** Containers whose contents do not count toward carried weight. */
const EXTRADIMENSIONAL: { match: string; holds: number; weight: number }[] = [
  { match: "bag of holding", holds: 500, weight: 15 },
  // Central pouch 80 lb plus two side pouches of 20 lb each; the pack always weighs 5 lb
  { match: "handy haversack", holds: 120, weight: 5 },
];

/** Gear that sets Strength to a fixed score while worn (only if that is higher than the real score). */
const STRENGTH_SETTERS: { match: string; score: number }[] = [
  { match: "belt of hill giant strength", score: 21 },
  { match: "belt of frost giant strength", score: 23 },
  { match: "belt of stone giant strength", score: 23 },
  { match: "belt of fire giant strength", score: 25 },
  { match: "belt of cloud giant strength", score: 27 },
  { match: "belt of storm giant strength", score: 29 },
  { match: "gauntlets of ogre power", score: 19 },
];

function clean(name: string): string {
  return name.toLowerCase().replace(/\(.*?\)/g, " ").replace(/\s+/g, " ").trim();
}

/** Splits "2 Daggers" into a count and a name. */
function splitCount(name: string): { count: number; rest: string } {
  const m = /^(\d{1,3})\s+(.+)$/.exec(name.trim());
  return m ? { count: Number(m[1]), rest: m[2] } : { count: 1, rest: name };
}

function lookup(table: Record<string, number>, raw: string): number | null {
  const name = clean(raw);
  const candidates = [name, name.replace(/ies$/, "y"), name.replace(/es$/, ""), name.replace(/s$/, "")];
  for (const c of candidates) if (c in table) return table[c];
  // A magic or named version of a base item, such as "+1 Longsword" or "Frostbrand Greatsword"
  let best: string | null = null;
  for (const key of Object.keys(table)) {
    if (key.length < 3) continue;
    if (new RegExp(`(^|\\W)${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(s|es)?($|\\W)`).test(name)) {
      if (!best || key.length > best.length) best = key;
    }
  }
  return best ? table[best] : null;
}

/** Weight of one of the item in pounds, or null if unknown. A count in the name ("2 Daggers") is multiplied in. */
export function unitWeight(name: string, stored?: number): { weight: number | null; count: number } {
  const { count, rest } = splitCount(name);
  if (typeof stored === "number" && Number.isFinite(stored)) return { weight: stored, count: 1 };
  return { weight: lookup(WEIGHTS, rest), count };
}

/** Weight a pack animal or similar item adds to what the party can carry, per one of it. */
export function carryCapacityOf(name: string): number {
  return lookup(CARRY_CAPACITY, name) ?? 0;
}

export function extradimensionalInfo(name: string): { holds: number; weight: number } | null {
  const n = clean(name);
  const found = EXTRADIMENSIONAL.find((e) => n.includes(e.match));
  return found ? { holds: found.holds, weight: found.weight } : null;
}

export function strengthSetBy(name: string): number {
  const n = clean(name);
  return STRENGTH_SETTERS.find((s) => n.includes(s.match))?.score ?? 0;
}
