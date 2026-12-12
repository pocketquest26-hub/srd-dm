// Random names for new people and places, picked fresh by the game every turn.
// The AI tends to reuse the same few stock names (the same miller, the same village) in every campaign,
// so the game hands it unusual, randomly combined names to use instead.

const GIVEN_START = [
  "Ald", "Bra", "Cal", "Dov", "Edr", "Fio", "Gwe", "Hol", "Isk", "Jun", "Kav", "Lys", "Mer", "Nad", "Orl", "Pav",
  "Qua", "Rhu", "Sib", "Tov", "Uld", "Vel", "Wyn", "Xan", "Yor", "Zeb", "Aur", "Bel", "Cas", "Dre", "Esk", "Fal",
  "Gru", "Hav", "Ilm", "Jor", "Kes", "Lun", "Mor", "Nes", "Oth", "Pel", "Ras", "Sev", "Tal", "Urs", "Vik", "Wen",
  "Yas", "Zan", "Bor", "Cym", "Dag", "Elu", "Fen", "Gal", "Hes", "Ivo", "Jas", "Kor", "Lar", "Mav", "Nol", "Ose",
];
const GIVEN_END = [
  "a", "an", "ar", "ath", "en", "eth", "ia", "ic", "il", "in", "is", "ith", "o", "on", "or", "os", "us", "wen", "ya",
  "bert", "dric", "gar", "ley", "mund", "rik", "sa", "tan", "vin", "wyn", "zar", "ette", "ina", "isk", "ora", "uel",
];
const SURNAME_START = [
  "Ash", "Black", "Bright", "Cold", "Crow", "Dark", "Deep", "Elder", "Fair", "Flint", "Gold", "Grey", "Hollow", "Iron",
  "Long", "Marsh", "Mill", "Moss", "Night", "Oak", "Pale", "Quick", "Red", "River", "Rook", "Salt", "Silver", "Stone",
  "Storm", "Swift", "Thorn", "Tin", "Wolf", "Wren", "Brass", "Copper", "Dusk", "Frost", "Hawk", "Lark",
];
const SURNAME_END = [
  "wood", "field", "brook", "hand", "ward", "wright", "son", "ton", "stead", "crest", "bridge", "hollow", "cutter",
  "forge", "fall", "mere", "vale", "thorn", "holt", "reach", "wick", "stone", "heart", "walker", "bane",
];
const PLACE_START = [
  "Ald", "Ber", "Cor", "Dun", "Elm", "Fen", "Gal", "Har", "Ket", "Lin", "Mar", "Nor", "Ost", "Pen", "Quar", "Ros",
  "Sal", "Tarn", "Ulm", "Vor", "Wex", "Yar", "Brack", "Crag", "Drem", "Esk", "Fair", "Grim", "Hob", "Ivel", "Jarr",
  "Kell", "Lorn", "Mott", "Nav", "Oake", "Pike", "Rill", "Stav", "Tolm", "Wend", "Ash", "Black", "Cold", "Red",
];
const PLACE_END = [
  "ford", "wick", "ham", "stead", "bury", "mouth", "haven", "gate", "marsh", "dale", "hollow", "crossing", "mere",
  "cairn", "fell", "ridge", "bridge", "keep", "watch", "rest", "moor", "hythe", "thwaite", "combe", "burn", "holm",
];
const REGION_ADJ = [
  "Ashen", "Broken", "Gilded", "Hushed", "Iron", "Last", "Mournful", "Pale", "Rust", "Salt", "Sunken", "Thistle",
  "Veiled", "Weeping", "Amber", "Black", "Crooked", "Drowned", "Hollow", "Silent", "Splintered", "Windward",
];
const REGION_NOUN = [
  "Marches", "Reach", "Vale", "Wilds", "Downs", "Fells", "Shore", "Heartland", "Barrens", "Expanse", "Uplands",
  "Fenlands", "Steppe", "Coast", "Highlands", "Lowlands", "Frontier", "Basin",
];

function pick<T>(list: T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}
function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function personName(): string {
  return `${pick(GIVEN_START)}${pick(GIVEN_END)} ${pick(SURNAME_START)}${pick(SURNAME_END)}`;
}
function placeName(): string {
  return cap(`${pick(PLACE_START).toLowerCase()}${pick(PLACE_END)}`);
}
function regionName(): string {
  return `the ${pick(REGION_ADJ)} ${pick(REGION_NOUN)}`;
}

/** One game-state line of fresh random names for the AI to use. */
export function nameSeedLine(): string {
  const people = Array.from({ length: 8 }, personName).join("; ");
  const places = Array.from({ length: 8 }, placeName).join("; ");
  return `NAME SEEDS (fresh and random each turn; for EVERY new named person, place, region, inn, or group, take the next unused name from these lists instead of inventing one, and change a name's form only when the story needs it, such as a title): People: ${people}. Places: ${places}. Region: ${regionName()}.`;
}
