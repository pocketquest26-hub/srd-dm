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

function build(starts: string[], ends: string[]): string {
  return cap(`${pick(starts)}${pick(ends)}`);
}

/** Names by heritage, so an elf sounds like an elf and a dwarf like a dwarf. */
const HERITAGES: { label: string; make: () => string }[] = [
  { label: "Human", make: () => `${pick(GIVEN_START)}${pick(GIVEN_END)} ${pick(SURNAME_START)}${pick(SURNAME_END)}` },
  {
    label: "Elf (also use for any hero with a soft, bright name)",
    make: () =>
      `${build(["Ae", "Cae", "Eli", "Fae", "Ila", "Lia", "Mae", "Nae", "Sy", "Thae", "Vae", "Ara", "Qui", "Iri", "Ola"], ["lor", "ndel", "rith", "lian", "thir", "wyn", "riel", "anor", "ael", "shar", "vaen", "thil"])} ${pick(["Silver", "Star", "Dawn", "Leaf", "Moon", "Dusk", "Song", "Willow", "Amber", "Mist"])}${pick(["whisper", "bough", "song", "glade", "shade", "leaf", "dancer", "light", "weaver"])}`,
  },
  {
    label: "Dwarf",
    make: () =>
      `${build(["Bor", "Dur", "Thor", "Gim", "Kaz", "Rur", "Bru", "Dag", "Har", "Mor", "Nor", "Tor", "Vor", "Gund", "Brom"], ["in", "ik", "grim", "din", "gar", "bek", "rum", "ur", "dok", "gan"])} ${pick(["Iron", "Stone", "Anvil", "Deep", "Coal", "Gold", "Battle", "Hammer", "Granite", "Ember"])}${pick(["beard", "forge", "hand", "helm", "delver", "shield", "fist", "brow"])}`,
  },
  {
    label: "Halfling",
    make: () =>
      `${build(["Per", "Mil", "Ros", "Fin", "Cor", "Lyn", "Wil", "Pip", "Tob", "Mer", "Bar", "Dill", "Nell"], ["ro", "wise", "ina", "bo", "ric", "lo", "la", "ry", "dy", "wick", "ella"])} ${pick(["Green", "Good", "Tea", "Under", "Brush", "Tall", "Soft", "Hill", "Apple", "Thistle"])}${pick(["bottle", "hill", "foot", "barrel", "burrow", "apple", "gather", "wick", "pie"])}`,
  },
  {
    label: "Gnome",
    make: () =>
      `${build(["Fib", "Nim", "Zook", "Bim", "Wren", "Orr", "Pock", "Gim", "Tink", "Fizz", "Dim", "Nack", "Zan"], ["bus", "ble", "wick", "kin", "let", "ix", "gle", "nock", "ip", "ery"])} ${pick(["Cog", "Spring", "Gear", "Whistle", "Bright", "Sprocket", "Tin", "Quick", "Glim", "Fiddle"])}${pick(["spring", "whistle", "wick", "gadget", "fiddle", "wobble", "spark", "twist"])}`,
  },
  {
    label: "Orc or Half-Orc",
    make: () =>
      `${build(["Gor", "Mug", "Thok", "Ruk", "Dra", "Krag", "Ugr", "Zug", "Bru", "Hok", "Naz", "Gru", "Vorg", "Shag"], ["ak", "ash", "uk", "gul", "tar", "nak", "oth", "rag", "mog", "ug"])} ${pick(["Skull", "Bone", "Red", "Iron", "Black", "Grim", "Split", "Crow", "Ash", "Blood"])}${pick(["splitter", "gnaw", "tusk", "jaw", "fist", "eater", "howl", "scar", "breaker"])}`,
  },
  {
    label: "Goblin, Hobgoblin, Bugbear (single names)",
    make: () => build(["Nik", "Snag", "Rik", "Zit", "Grik", "Skab", "Nib", "Mog", "Krek", "Vex", "Gnash", "Brug"], ["it", "le", "lik", "nak", "ut", "zz", "ek", "ik", "og", "ub"]),
  },
  {
    label: "Dragonborn",
    make: () =>
      `${build(["Kri", "Dhar", "Ghe", "Raz", "Sor", "Tor", "Medr", "Naj", "Bal", "Hesk", "Vak", "Zer", "Arj"], ["ax", "ash", "ixx", "orn", "ruk", "thar", "gar", "ysh", "rax", "ilan"])} ${build(["Dra", "Kes", "Myas", "Nem", "Shu", "Vaa", "Yar", "Clet", "Del", "Kern"], ["thyl", "ranth", "vaar", "loth", "kesh", "morn", "ethar", "ilon"])}`,
  },
  {
    label: "Tiefling (an infernal name or a virtue name)",
    make: () =>
      Math.random() < 0.5
        ? build(["Mal", "Zar", "Ver", "Kal", "Ria", "Mor", "Ame", "Nem", "Phae", "Dam", "Lev", "Xav"], ["ius", "ira", "akos", "ine", "aeth", "ezar", "ekh", "ikos", "ea", "ion"])
        : pick(["Zeal", "Hope", "Ardent", "Torment", "Mourn", "Sorrow", "Carrion", "Ember", "Glory", "Ruin", "Vex", "Wrath", "Desire", "Reverie", "Haunt", "Solace"]),
  },
  {
    label: "Goliath (a given name and a deed nickname)",
    make: () =>
      `${build(["Kav", "Mau", "Ogu", "Thu", "Vim", "Nal", "Eg", "Ola", "Gau", "Man", "Ura", "Aul"], ["kek", "thim", "alo", "rok", "ana", "amo", "luk", "nuk", "ethi", "ean"])} ${pick(["Bearkiller", "Skywatcher", "Lonetracker", "Threadcutter", "Stormcaller", "Rockthrower", "Windchaser", "Peakwalker", "Longstride", "Stonehand"])}`,
  },
];

function placeName(): string {
  return cap(`${pick(PLACE_START).toLowerCase()}${pick(PLACE_END)}`);
}
function dwarvenPlace(): string {
  return build(["Khaz", "Dur", "Bor", "Gund", "Kar", "Thrum", "Ozk", "Brun", "Mor"], ["hold", "delve", "forge", "kar", "mar", "heim", "drum", "dun"]);
}
function elvenPlace(): string {
  return build(["Ael", "Silv", "Lor", "Thal", "Cael", "Elen", "Ith", "Vael", "Nim"], ["amar", "adriel", "orien", "anthel", "ithil", "wyn", "ondel", "arath"]);
}
function regionName(): string {
  return `the ${pick(REGION_ADJ)} ${pick(REGION_NOUN)}`;
}

/** One game-state line of fresh random names for the AI to use. */
export function nameSeedLine(): string {
  const people = HERITAGES.map((h) => `${h.label}: ${h.make()}; ${h.make()}; ${h.make()}`).join(" | ");
  const places = Array.from({ length: 6 }, placeName).join("; ");
  const dwarf = `${dwarvenPlace()}; ${dwarvenPlace()}`;
  const elf = `${elvenPlace()}; ${elvenPlace()}`;
  return `NAME SEEDS (fresh and random each turn; for EVERY new named person, place, region, inn, or group, take the next unused name from these lists instead of inventing one, matching the person's species, and change a name's form only when the story needs it, such as a title). People by species: ${people}. For any other species or mixed heritage (Half-Elf, Half-Orc), use the nearest line, choosing the heritage they were raised in. Human and general places: ${places}. Dwarven places: ${dwarf}. Elven places: ${elf}. Region: ${regionName()}.`;
}

/** Titles for the person who runs or keeps order in a village, town or district. */
const OFFICIAL_TITLES = [
  "bailiff", "steward", "warden", "headman", "headwoman", "magistrate", "alderman", "constable", "sheriff", "provost",
  "castellan", "burgomaster", "mayor", "village elder", "town elder", "marshal", "seneschal", "overseer", "thane",
  "justiciar", "moot-keeper", "town speaker", "chamberlain", "wardmaster", "hundredman", "lord-warden", "dean", "syndic",
  "council-chair", "gatewarden",
];

function hashOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  return h;
}

/**
 * One game-state line giving this story its own local-official titles (so every campaign does not say "reeve").
 * It depends only on the campaign id, so it never changes during a story.
 */
export function officialTitleLine(campaignId: string): string {
  const start = hashOf(campaignId) % OFFICIAL_TITLES.length;
  const step = 7 + (hashOf(`${campaignId}:step`) % 5); // 7 to 11, so each story walks the list in its own way
  const picks: string[] = [];
  for (let i = 0; picks.length < 4 && i < OFFICIAL_TITLES.length * 2; i++) {
    const t = OFFICIAL_TITLES[(start + i * step) % OFFICIAL_TITLES.length];
    if (!picks.includes(t)) picks.push(t);
  }
  return `LOCAL OFFICIAL TITLES (this story's own flavor): when a village, town or district needs a person who runs it or keeps order there, give that person one of these titles: ${picks.join("; ")}, and change the title between places so no two settlements share one. Never use the word "reeve" for a new character (a title already used for someone in the story so far stays as it is).`;
}
