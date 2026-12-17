/**
 * lib/species-look.ts
 *
 * A recommended physical description for each standard species (and its lineage), written in original words. The
 * character creator offers it as a starting point and joins it with whatever the player has typed.
 */

const BASE: Record<string, string> = {
  human: "A human of average height and build, with a weathered, expressive face and the practical look of someone used to travel.",
  elf: "A slender, graceful elf with pointed ears, fine features, and bright, watchful eyes that seem to look a little farther than most people's.",
  dwarf: "A short, broad-shouldered dwarf, sturdy as a stone wall, with a thick braided beard or strong jaw, calloused hands, and a steady gaze.",
  halfling: "A small, nimble halfling about three feet tall, with curly hair, bare or soft-booted feet, and a warm, quick, mischievous smile.",
  gnome: "A small, lively gnome with large curious eyes, a quick expression, and a restless look of someone always working out how things fit together.",
  goliath: "A towering goliath, much taller and more heavily muscled than most folk, with gray, stone-like skin marked with pale patterns and a calm, sturdy presence.",
  orc: "A tall, powerfully built orc with gray-green skin, a heavy brow, prominent lower tusks, and a strong, direct stare.",
  tiefling: "A tiefling with small curved horns, a long tail, and unusual, glowing eyes, with skin in a shade not found among humans.",
  dragonborn: "A tall, strongly built dragonborn covered in fine scales, with a long snout, a crest of ridges instead of hair, a thick tail, and clawed hands.",
};

const LINEAGE: Record<string, string> = {
  drow: "A drow elf with dark gray or deep violet skin, white or silver hair, and pale, luminous eyes.",
  "high-elf": "A high elf with fair skin, polished and refined features, and eyes that glint with learning.",
  "wood-elf": "A wood elf with tanned or bark-brown skin, an easy stride, and hair and eyes in the colors of leaves and earth.",
  "forest-gnome": "A forest gnome with sun-browned skin, leaf-green or earthy eyes, and the quiet manner of someone who talks to small animals.",
  "rock-gnome": "A rock gnome with a ruddy, soot-smudged look, nimble fingers stained from tinkering, and a pocket full of tiny tools.",
  cloud: "A goliath of the cloud-giant line, with pale blue-gray skin and a light, airy bearing.",
  fire: "A goliath of the fire-giant line, with ember-dark skin, warm red-tinged markings, and a burning intensity in the eyes.",
  frost: "A goliath of the frost-giant line, with icy pale skin, frosty white-blue markings, and a cool, steady manner.",
  hill: "A goliath of the hill-giant line, with rough tan-gray skin, thick limbs, and a broad, sturdy frame.",
  stone: "A goliath of the stone-giant line, with dark gray, rock-like skin and a still, unshakable calm.",
  storm: "A goliath of the storm-giant line, with blue-gray skin, bright electric-blue markings, and eyes like a gathering storm.",
  abyssal: "A tiefling of abyssal blood, with deep red or purple-black skin, sharp horns, and a dangerous, restless gaze.",
  chthonic: "A tiefling of chthonic blood, with ashen, pale-gray skin, hollow, shadowed eyes, and a cold, still presence.",
  infernal: "A tiefling of infernal blood, with red or dark-toned skin, curved horns, and eyes that glow like coals.",
};

const DRAGON_COLORS: Record<string, string> = {
  black: "black",
  blue: "blue",
  brass: "brass",
  bronze: "bronze",
  copper: "copper",
  gold: "gold",
  green: "green",
  red: "red",
  silver: "silver",
  white: "white",
};

/** A recommended description for a standard species and lineage, or an empty string when there is none. */
export function speciesLookSuggestion(speciesId: string | null, optionId: string | null): string {
  if (!speciesId || speciesId === "hybrid") return "";
  const opt = (optionId ?? "").toLowerCase();
  if (speciesId === "dragonborn" && DRAGON_COLORS[opt]) {
    return `A tall, strongly built dragonborn covered in fine ${DRAGON_COLORS[opt]} scales, with a long snout, a crest of ridges instead of hair, a thick tail, and clawed hands.`;
  }
  return LINEAGE[opt] ?? BASE[speciesId] ?? "";
}

/** Joins the recommended description with the player's own words: the species first, then the player's specifics. */
export function combineLook(suggestion: string, mine: string, max = 1000): string {
  const own = mine.trim();
  if (!own) return suggestion.slice(0, max);
  if (!suggestion || own.includes(suggestion)) return own.slice(0, max);
  return `${suggestion} ${own}`.slice(0, max);
}
