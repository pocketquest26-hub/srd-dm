/**
 * lib/threat-generator.ts
 *
 * Builds the hidden "regional threat" for a new campaign. Every campaign gets its own villain, names, places,
 * hideout, minions and slow-escalation ladder, so two playthroughs of the same flavor feel different.
 * All text here is original to PocketQuest; creatures are generic and SRD-friendly.
 */

import type { RegionalSituation } from "@/lib/campaign";

// ---------- random helpers ----------
function pick<T>(list: readonly T[]): T {
  return list[Math.floor(Math.random() * list.length)];
}
function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function chance(p: number): boolean {
  return Math.random() < p;
}

const FIRST = [
  "Ald", "Bra", "Cal", "Dov", "Edr", "Fio", "Gwe", "Hol", "Isk", "Kav", "Lys", "Mer", "Nad", "Orl", "Pav", "Rhu", "Sib",
  "Tov", "Uld", "Vel", "Wyn", "Xan", "Yor", "Zeb", "Aur", "Bel", "Cas", "Dre", "Esk", "Fal", "Gru", "Hav", "Ilm", "Jor",
  "Kes", "Lun", "Mor", "Nes", "Oth", "Pel", "Ras", "Sev", "Tal", "Urs", "Vik", "Wen", "Bor", "Cym", "Dag", "Elu",
];
const FIRST_END = ["a", "an", "ar", "ath", "en", "eth", "ia", "ic", "il", "in", "is", "ith", "o", "on", "or", "os", "us", "wen", "ya", "gar", "mund", "rik", "vin", "zar", "ora", "uel"];
const SUR_A = ["Ash", "Black", "Bright", "Cold", "Crow", "Dark", "Deep", "Elder", "Fair", "Flint", "Gold", "Grey", "Hollow", "Iron", "Long", "Marsh", "Moss", "Night", "Oak", "Pale", "Red", "River", "Rook", "Salt", "Silver", "Stone", "Storm", "Thorn", "Wolf", "Wren", "Frost", "Hawk"];
const SUR_B = ["wood", "field", "brook", "hand", "ward", "wright", "son", "ton", "stead", "crest", "bridge", "hollow", "forge", "fall", "mere", "vale", "thorn", "holt", "reach", "wick", "stone", "heart", "walker", "bane"];
const PL_A = ["Ald", "Ber", "Cor", "Dun", "Elm", "Fen", "Gal", "Har", "Ket", "Lin", "Mar", "Nor", "Ost", "Pen", "Ros", "Sal", "Tarn", "Vor", "Wex", "Yar", "Brack", "Crag", "Drem", "Esk", "Grim", "Hob", "Ivel", "Kell", "Lorn", "Mott", "Pike", "Rill", "Stav", "Tolm", "Wend", "Ash", "Black", "Cold", "Red"];
const PL_B = ["ford", "wick", "ham", "stead", "bury", "mouth", "haven", "gate", "marsh", "dale", "hollow", "crossing", "mere", "fell", "holm", "wold", "bridge", "reach", "cairn", "moor", "ton", "keep"];

function personName(): string {
  return `${cap(pick(FIRST) + pick(FIRST_END))} ${pick(SUR_A)}${pick(SUR_B)}`;
}
function firstName(): string {
  return cap(pick(FIRST) + pick(FIRST_END));
}
function placeName(): string {
  return cap(pick(PL_A) + pick(PL_B));
}
function groupName(adjectives: string[], nouns: string[]): string {
  return `${chance(0.5) ? "the " : ""}${pick(adjectives)} ${pick(nouns)}`.replace(/^the /, "The ").replace(/^(\w)/, (m) => m.toUpperCase());
}

// ---------- the briefing every variant produces ----------
interface Brief {
  title: string;
  /** One or two lines for the hidden summary. */
  summary: string;
  /** Who and what is really behind it, and what they want (DM only). */
  secret: string;
  /** The kind of foes the early fights and side quests must use. */
  flavor: string;
  /** Three small signs, from tiny to alarming. */
  signs: [string, string, string];
  /** What the player finds when the cause is finally uncovered. */
  reveal: string;
  /** The final confrontation. */
  finale: string;
  sceneTitle: string;
  narration: string;
}

interface VariantDef {
  id: string;
  category: string;
  /** Percent chance when the player chooses "Surprise me" (all variants add up to 100). */
  weight: number;
  label: string;
  make: () => Brief;
}

export interface ThreatCategory {
  id: string;
  title: string;
  summary: string;
}

export const THREAT_CATEGORIES: ThreatCategory[] = [
  { id: "undead", title: "Undead and Necromancy", summary: "The dead do not stay down. Skeleton armies, haunted places, a power that feeds on death." },
  { id: "raiders", title: "Raiders and Outlaws", summary: "Bandits, goblin and orc war bands, smugglers and thieves who bleed the land." },
  { id: "monsters", title: "Monsters and Beasts", summary: "Great beasts, driven herds of monsters, and ancient things waking in the ruins." },
  { id: "dragon", title: "A Dragon", summary: "A dragon has claimed the region, and the land has started to feel the weight of it." },
  { id: "cults", title: "Cults and Dark Magic", summary: "Hidden worshippers, forbidden rites, and a power that wants to be let in." },
  { id: "politics", title: "Politics and War", summary: "Corrupt rulers, feuding houses, border wars, spies and rival companies." },
  { id: "fey", title: "Fey and Wild Magic", summary: "The border between the mortal world and the wilds is wearing thin." },
  { id: "plague", title: "Plague and Famine", summary: "Sickness, blight or hunger is spreading, and someone may be behind it." },
];

// ---------- the variants ----------
const VARIANTS: VariantDef[] = [
  // ===== UNDEAD =====
  {
    id: "lich-legion",
    category: "undead",
    weight: 6,
    label: "A rising skeleton legion",
    make: () => {
      const place = placeName();
      const boss = personName();
      const lieut = personName();
      const arch = pick([
        {
          who: `${boss}, a lich who rules a cursed, half-empty city called ${place}`,
          lair: `the sealed vaults under the cursed city of ${place}`,
          want: "to gather an army of the dead and take the throne of the living lands",
          flavor: "skeletons, zombies, ghouls, wights and cursed city-dwellers",
          reveal: `A dead city, ${place}, where the lich's phylactery hides in a vault guarded by its own bone-knights.`,
        },
        {
          who: `${boss}, a vampire lord in a spooky Gothic castle above ${place}`,
          lair: `a Gothic castle with a crypt of sleeping vampire spawn above ${place}`,
          want: "to feed the castle's undead court and spread his dominion village by village",
          flavor: "skeletons, zombies, ghouls, vampire spawn, bats, wolves and charmed villagers",
          reveal: `${boss} keeps a castle and a crypt, and a living servant in town carries his letters.`,
        },
        {
          who: `${boss}, a hidden necromancer living quietly in the city of ${place}`,
          lair: `a secret hideout in the cellars of ${place} and a second one in a cavern system outside the walls`,
          want: "to build a skeleton army out of the dead from a plundered graveyard and sell or use it",
          flavor: "skeletons, zombies, ghouls, bone-hounds and hired grave-robbers",
          reveal: `${boss} looks like a respectable scholar, with a hideout in the city and a cavern workshop outside the walls.`,
        },
        {
          who: `${boss}, a zombie lord who walks from town to town, killing and raising the dead behind him`,
          lair: "no fixed lair: he marches with a growing horde and rests in whatever ruined place is near",
          want: "to make each town he leaves into more soldiers for his horde",
          flavor: "zombies, skeletons, ghouls, a few wights, and rotting dogs and crows",
          reveal: `${boss} is nearly mindless but obeys a bone-crowned master the horde has never seen.`,
        },
      ]);
      return {
        title: `A rising skeleton legion (${arch.who.split(",")[0]})`,
        summary: "The dead are being raised in numbers, slowly, and someone is building an army of them.",
        secret: `${arch.who}. Lair: ${arch.lair}. They want ${arch.want}. Right-hand servant: ${lieut}.`,
        flavor: arch.flavor,
        signs: [
          "A grave is found empty in a village churchyard, or a few animals are found drained or picked clean.",
          `A traveler or refugee tells of a patrol of skeletons marching at night, and ${lieut}'s name comes up in whispers.`,
          "A hamlet goes silent. Its people are gone or walking, and old burial markers are marked with a strange symbol.",
        ],
        reveal: arch.reveal,
        finale: `The hero and allies stop ${arch.who.split(",")[0]} before the army marches, by breaking the source of the dead (the phylactery, the crypt, the ritual circle or the rune on the horde's banner).`,
        sceneTitle: "A churchyard at dusk",
        narration:
          "A village churchyard stands in the grey light, where a gravedigger stares at a grave that has been opened from below. The priest is whispering to a constable, and the soil is still damp. Nobody can say who dug it, and nobody wants to be the one to look into it.",
      };
    },
  },
  {
    id: "rising-undead",
    category: "undead",
    weight: 5,
    label: "Restless dead",
    make: () => {
      const place = placeName();
      const cause = pick([
        { c: `a desecrated old battlefield near ${place}, where an unburied general still commands his dead`, f: "skeletons, zombies, wights and spectral soldiers" },
        { c: `a murdered noble family at ${place} whose ghosts will not rest until the truth about their deaths comes out`, f: "ghosts, specters, zombies and cursed servants" },
        { c: `a gravedigger at ${place} who has been selling bodies to a buyer he is afraid to name`, f: "zombies, ghouls, skeletons and hired thugs" },
        { c: `a broken seal in a mausoleum above ${place}, letting out a spirit that raises whoever dies nearby`, f: "ghouls, shadows, zombies and skeletons" },
      ]);
      return {
        title: "Restless dead",
        summary: "The dead are rising here and there, and no one knows why.",
        secret: `The cause: ${cause.c}. A mortal ally of the cause is ${personName()}.`,
        flavor: cause.f,
        signs: [
          "Dogs howl at a graveyard, and a few farm animals are found dead and cold.",
          "A zombie or two stumbles into a farmstead at night; the locals call it a one-off.",
          "The dead rise in a whole village, and a priest says something old has been disturbed.",
        ],
        reveal: `The trail ends at ${place}, where the cause can be seen and perhaps ended.`,
        finale: "Lay the dead to rest by solving the wrong done to them, breaking a seal, or destroying the commanding spirit.",
        sceneTitle: "A mourning village",
        narration:
          "A village is holding a quiet funeral, and the mourners keep glancing at the dark edge of the burial ground. A child tugs a sleeve and whispers that Grandfather is not where they buried him. The priest forces a smile and asks everyone to go home before dark.",
      };
    },
  },
  {
    id: "haunted-place",
    category: "undead",
    weight: 4,
    label: "A cursed or haunted place",
    make: () => {
      const place = placeName();
      const thing = pick(["a manor", "a mill", "a bridge", "a lighthouse", "a monastery", "a well", "a ferry landing"]);
      const sin = pick(["a betrayal at a wedding", "a drowning that no one answered", "a lie that sent an innocent to the gallows", "a feast poisoned for a fortune", "a promise broken to a dying child"]);
      return {
        title: `The curse of ${place}`,
        summary: "A cursed place is slowly drawing in the living and the dead.",
        secret: `${cap(thing)} at ${place} is haunted by the spirits wronged by ${sin}. The curse spreads further each month. It can be lifted only by learning the truth and setting it right; its keeper is ${personName()}, a spirit.`,
        flavor: "ghosts, specters, shadows, poltergeist trouble and the cursed living",
        signs: [
          `Travelers speak of a light in the windows of ${thing} where no one lives.`,
          "People who stayed near it wake with the same dream, and a few have vanished.",
          "The curse stretches. Wells sour, animals bolt, and the dead are seen walking in daylight.",
        ],
        reveal: `Old records at ${place} tell what happened. Someone alive still carries the guilt.`,
        finale: "Right the old wrong, free the spirit, or put it down.",
        sceneTitle: `The road to ${place}`,
        narration:
          "A cart driver stops his horse well short of a bend in the road and refuses to go on. Beyond the trees, a pale light shows in a window where nobody has lived for years. He mutters that people go in and leave strange, or not at all.",
      };
    },
  },

  // ===== RAIDERS =====
  {
    id: "marauder-bands",
    category: "raiders",
    weight: 5,
    label: "Marauder bands",
    make: () => {
      const group = groupName(["Red", "Black", "Broken", "Iron", "Grey", "Ash", "Hollow"], ["Crows", "Knives", "Axes", "Hounds", "Banners", "Wolves"]);
      const boss = personName();
      return {
        title: `Marauders: ${group}`,
        summary: "Mounted raiders strike farms and caravans, and the militia cannot keep up.",
        secret: `${group} are led by ${boss}, a former ${pick(["soldier", "guard captain", "deserter", "mercenary"])} who ${pick(["was never paid", "lost a war", "was cheated by a noble", "found out raiding pays better"])}. Camp: ${pick(["a ruined fort", "a hidden valley", "an old quarry", "a burnt mill"])} near ${placeName()}. Someone in town sells them news.`,
        flavor: "bandits, raiders, mounted brigands, a hired mage or two and hired thugs",
        signs: [
          "A merchant's cart is found stripped, with the drivers beaten but alive.",
          "A farm burns, and the survivors describe a banner and a laughing leader.",
          `The raiders send a demand to ${placeName()}: pay, or the next fire is the village.`,
        ],
        reveal: `${boss} commands the band and gets his orders from no one, though a local informant is selling them news.`,
        finale: "Break the band's camp or turn its leader.",
        sceneTitle: "A burned farmstead",
        narration:
          "A farmstead still smokes at the roadside. A woman sits beside the ashes holding a bucket and staring at nothing, while a boy in a too-large coat tries to count what is left. Hoofprints cross the field, heading toward the hills.",
      };
    },
  },
  {
    id: "bandit-road",
    category: "raiders",
    weight: 4,
    label: "Bandits on the road",
    make: () => {
      const boss = personName();
      const toll = pick(["a bridge toll", "a ford toll", "a pass toll", "a 'guard fee' at the crossroads"]);
      return {
        title: "Bandits on the road",
        summary: "The roads are no longer safe, and merchants are paying outlaws just to pass.",
        secret: `${boss} runs the road gang and charges ${toll}. The gang hides in ${pick(["an old inn", "a watchtower", "a forest camp", "a cave behind a waterfall"])} and has a spy among the caravan drivers.`,
        flavor: "bandits, highwaymen, archers, a rogue or two, and the occasional hired brute",
        signs: [
          "Merchants talk of an unusual fee at the crossroads.",
          "A caravan vanishes, and a lone guard returns beaten.",
          `The road to ${placeName()} is closed by a fallen tree and a dozen archers.`,
        ],
        reveal: `${boss} is the boss, and the gang's inside man is a driver who works for a trading house.`,
        finale: "Take the camp, free the captives, or deal with the boss.",
        sceneTitle: "A crossroads toll",
        narration:
          "A line of wagons waits at a crossroads, where two armed men sit on a wooden barrier with a coin box between them. The merchants are paying without complaint, and the driver ahead of you leans back and says, quietly, that it used to be free.",
      };
    },
  },
  {
    id: "goblin-orc-pressure",
    category: "raiders",
    weight: 6,
    label: "Goblin and orc attacks",
    make: () => {
      const chief = firstName() + pick([" the Gnawer", " Skullsplitter", " Redtooth", " the Quiet", " Three-Fingers", " Ironjaw"]);
      const tribe = groupName(["Broken", "Red", "Grey", "Bone", "Black", "Burning"], ["Tusk", "Fang", "Hand", "Eye", "Spear", "Claw"]);
      const kind = pick([
        { t: "goblin", f: "goblins, hobgoblins, wolves, bugbears and a goblin shaman" },
        { t: "orc", f: "orcs, a few ogres, wolves and an orc war-chanter" },
        { t: "mixed", f: "goblins, orcs, wolf-riders and an ogre or two" },
      ]);
      return {
        title: `${cap(kind.t)} war bands: ${tribe}`,
        summary: "Goblins and orcs are pressing in from the wild, harder each season.",
        secret: `The ${tribe}, led by ${chief}, are driven from their home by ${pick(["a worse monster", "a famine", "a rival tribe", "human loggers"])} and are searching for a new home. They have a hidden camp near ${placeName()} and will fight hard if cornered, but a clever hero might talk, trade or turn a rival chief.`,
        flavor: kind.f,
        signs: [
          "Livestock vanish, and a goblin scout is found dead with a strange tattoo.",
          "A raid hits an outlying farm, with signs the attackers were scared and hungry.",
          `A war band marches on ${placeName()}, following a chief's banner.`,
        ],
        reveal: `${chief} leads them, and something is pressing them from behind.`,
        finale: "Break the chief's war band, or broker peace or a fight with its pursuer.",
        sceneTitle: "A frightened outpost",
        narration:
          "A wooden watch post stands at the edge of the settled lands, and its guards peer over the palisade at the dark tree line. One of them gives you a wary look and says a scout did not come back last night. At dawn, he adds, they found his spear stuck upright in the road.",
      };
    },
  },
  {
    id: "thieves-guild",
    category: "raiders",
    weight: 3,
    label: "Smugglers and a thieves' guild",
    make: () => {
      const guild = groupName(["Velvet", "Silent", "Gilded", "Midnight", "Quiet", "Copper"], ["Hand", "Lantern", "Ledger", "Key", "Mask", "Needle"]);
      const boss = personName();
      return {
        title: `A thieves' guild: ${guild}`,
        summary: "A criminal network runs the docks and markets, and bribes the watch.",
        secret: `${guild}, run by ${boss}, smuggles ${pick(["stolen goods", "poison", "slaves", "forbidden books", "weapons for a rebel"])} through ${placeName()}. The guild owns a captain of the watch.`,
        flavor: "thugs, thieves, smugglers, assassins, hired mages and corrupt guards",
        signs: [
          "A merchant is robbed in an odd, tidy way, and a shopkeeper pays 'protection' without being asked.",
          "A watchman is found dead, and the captain calls it an accident.",
          `A feud erupts between ${guild} and a rival crew, and the streets turn dangerous.`,
        ],
        reveal: `${boss} runs the guild from a respectable shop and the captain of the watch is on the payroll.`,
        finale: "Break the guild's hold, expose its watch captain, or take over the network.",
        sceneTitle: "A night market",
        narration:
          "A night market glimmers with lamp light, and a pickpocket slips out of a crowd, only to be dragged back by a laughing man with a ring of keys. A stallholder pays him without looking, and a watchman strolls past as if blind.",
      };
    },
  },

  // ===== MONSTERS =====
  {
    id: "monster-migration",
    category: "monsters",
    weight: 4,
    label: "A monster migration",
    make: () => {
      const cause = pick([
        { c: "a wildfire in the high country", f: "giant spiders, owlbear-like beasts, wolves and ogres" },
        { c: "a poisoned river upstream", f: "giant frogs, lizards, crocodiles, ankhegs and bog beasts" },
        { c: "a frightening thing that woke in a deep cavern", f: "ghouls, cave beasts, giant bats, ogres and fleeing goblins" },
        { c: "a hard winter in the far mountains", f: "wolves, winter wolves, yetis, ogres and giants' scouts" },
      ]);
      return {
        title: "A monster migration",
        summary: "Creatures from the wild are being driven into settled land.",
        secret: `Cause: ${cause.c}. The creatures are fleeing. At the source waits ${pick(["a greater monster", "a magical accident", "a rival hunter", "a cursed object"])}.`,
        flavor: cause.f,
        signs: ["Strange tracks appear near farms, and herds stampede at night.", "A hunter's party is lost, and a road is blocked by a herd of monsters.", "Villages are under siege each night, and the beasts keep coming from the same direction."],
        reveal: "The creatures all flee from one place, and the trail leads there.",
        finale: "Face the cause at its source, or turn the herd aside.",
        sceneTitle: "A trampled field",
        narration:
          "A field of ripe grain has been trampled flat, with huge prints crossing it in one direction, as if everything fled the same way. A farmer stands with a pitchfork, looking not at the ruined crop but at the horizon.",
      };
    },
  },
  {
    id: "beast-of-the-wild",
    category: "monsters",
    weight: 4,
    label: "A beast of the wild",
    make: () => {
      const name = pick(["the Hollow Stag", "Old Grey", "the Night Sow", "the Pale Mother", "Greywing", "the Thorn King"]);
      const kind = pick([
        { k: "a gigantic boar", f: "boars, wolves, bears and the beast's smaller young" },
        { k: "a monstrous bear scarred by old iron", f: "bears, wolves, giant badgers and hunters gone mad" },
        { k: "a giant spider with a hundred young", f: "giant spiders, wolf spiders, webbed cocoons and a few trapped folk" },
        { k: "an owlbear-like terror from a lost menagerie", f: "owlbears, wolves, giant owls and rangers who lost the trail" },
      ]);
      return {
        title: `A beast: ${name}`,
        summary: "A huge beast is killing travelers and hunters at the edge of the wild.",
        secret: `${name} is ${kind.k}, driven mad by ${pick(["a poisoned spring", "a trapper's cruelty", "an ancient curse", "the loss of its young"])}. It hunts near ${placeName()}. A hunter named ${personName()} wants it dead for revenge.`,
        flavor: kind.f,
        signs: ["Hunters find gouged trees and a half-eaten deer.", `A woodcutter vanishes, and the villagers say it was ${name}.`, "The beast crosses into farmland, and the militia is cut down."],
        reveal: "Its lair holds the cause of its madness. It can be killed, healed, or led away.",
        finale: "End the beast, free it of its madness, or move it.",
        sceneTitle: "A woodcutters' camp",
        narration:
          "A woodcutters' camp lies quiet under the pines, with axes stuck in their stumps and no one in sight. A cold stew still sits on a fire pit, and enormous claw marks rake the nearest tree at twice a man's height.",
      };
    },
  },
  {
    id: "awakening-ruins",
    category: "monsters",
    weight: 5,
    label: "Awakening ruins",
    make: () => {
      const place = placeName();
      const guardian = pick([
        { g: "a bound guardian construct and its curse", f: "constructs, animated armor, gargoyles, traps and ancient guards" },
        { g: "a forgotten warlord and his sleeping tomb-guard", f: "skeletons, wights, tomb guards, scarabs and traps" },
        { g: "a dormant elemental prison that is cracking", f: "elementals, mephits, constructs, cultists drawn to the power" },
        { g: "a sealed thing the old builders buried and feared", f: "aberrant things, oozes, cave horrors and mad delvers" },
      ]);
      return {
        title: `The ruins at ${place}`,
        summary: "An ancient ruin has opened, drawing treasure hunters and stirring what sleeps.",
        secret: `${cap(guardian.g)} lies beneath ${place}. A rival band of treasure hunters led by ${personName()} wants the vault first.`,
        flavor: guardian.f,
        signs: ["Treasure hunters flock to the dig and speak of glowing runes.", "A party fails to return from the lower levels.", "Things begin to climb out of the ruin at night."],
        reveal: "A vault at the bottom holds something that cannot be allowed to wake or to be taken.",
        finale: "Seal, claim or destroy what lies at the heart of the ruin.",
        sceneTitle: "The edge of a new ruin",
        narration:
          "A torn crater of old stone has opened in the hillside, and tents and campfires crowd its rim. Treasure hunters trade rumors about glowing runes, and one of them has not come back up. A weathered scholar spots you and asks whether you are here for gold or for answers.",
      };
    },
  },

  // ===== DRAGON =====
  {
    id: "territorial-dragon",
    category: "dragon",
    weight: 6,
    label: "A territorial dragon",
    make: () => {
      const color = pick(["red", "blue", "black", "green", "white"]);
      const name = pick(["", "", firstName()]);
      const lair = pick([
        { l: "a smoking mountain", c: "red" },
        { l: "a cave beyond the marshes", c: "black" },
        { l: "a storm-lashed mesa", c: "blue" },
        { l: "an old forest", c: "green" },
        { l: "a frozen peak", c: "white" },
      ]);
      const age = pick(["young", "young", "adult"]);
      return {
        title: `A ${age} ${lair.c} dragon`,
        summary: "A dragon has claimed the region, and its shadow lies on everything.",
        secret: `A ${age} ${lair.c} dragon${name ? `, called ${name} by the locals,` : ""} has claimed ${lair.l}. It wants tribute, treasure and fear, and has agents: ${pick(["a cult of worshippers", "a band of kobolds", "a human steward", "a charmed bandit chief"])}. It does not fight openly early on; it lets its servants do the work.`,
        flavor: `kobolds, ${lair.c === "red" ? "fire-touched" : "dragon-worshipping"} cultists, bandits paying tribute, and drakes or lesser dragon-kin`,
        signs: [
          "Livestock vanish at night, and merchants speak of a shadow crossing the moon.",
          "Kobolds or cultists demand a tribute 'for the Great One'.",
          "A village is scorched or frozen from above, and the dragon's name is spoken.",
        ],
        reveal: `The dragon's lair at ${lair.l}, its hoard, and its servants.`,
        finale: "Face the dragon, steal its treasure, or break its servants and force a bargain.",
        sceneTitle: "A burned shepherd's hill",
        narration:
          "A hillside of pasture has been cleared by something that left black or frosted, glassy marks across the grass. The shepherd cannot tell you what happened, only that it was fast and it did not come back for the sheep. His dog will not leave his side.",
      };
    },
  },

  // ===== CULTS =====
  {
    id: "secret-cult",
    category: "cults",
    weight: 10,
    label: "A secret cult",
    make: () => {
      const cult = groupName(["Hollow", "Silent", "Crimson", "Hungry", "Pale", "Sleeping"], ["Choir", "Flame", "Court", "Circle", "Moon", "Table", "Gate"]);
      const prophet = personName();
      const power = pick([
        { p: "a buried horror from before the first kingdoms", f: "cultists, mad priests, aberrant spawn, and summoned lesser horrors" },
        { p: "a hungry devil that offers bargains", f: "cultists, imps, hellhounds, and desperate bargainers" },
        { p: "a dead god that was forgotten", f: "cultists, skeletons, ghouls, and shadows" },
        { p: "a being that lives in a stolen star", f: "cultists, constructs, mephits, and mind-warped townsfolk" },
      ]);
      const front = pick(["a charitable society", "a theater troupe", "a merchant guild", "a healing order", "a brotherhood of fishermen"]);
      return {
        title: `A secret cult: ${cult}`,
        summary: "A hidden group has taken root in the region, and its members look like neighbors.",
        secret: `${cult}, led by ${prophet}, serve ${power.p}. They hide behind ${front} in ${placeName()}. Their rite will complete on a date they are quietly counting down to. A few members are unwilling and could be turned.`,
        flavor: power.f,
        signs: [
          "A mark is carved on a doorframe or a stone, and a few locals act oddly.",
          "A person vanishes, and a neighbor insists they moved away.",
          "Midnight chanting is heard in the hills, and an official has joined the cult.",
        ],
        reveal: `${prophet} runs ${front} as a cult, and its rite is nearly ready.`,
        finale: "Break the rite before it completes.",
        sceneTitle: "A quiet town square",
        narration:
          "A town square is crowded with a festival, and everyone smiles a little too evenly. A woman presses a small carved charm into your hand, tells you it brings luck, and slips away before you can answer. Under a banner, the mayor is clapping in time with a song nobody seems to have started.",
      };
    },
  },

  // ===== POLITICS =====
  {
    id: "corrupt-ruler",
    category: "politics",
    weight: 5,
    label: "A corrupt ruler",
    make: () => {
      const ruler = personName();
      const title = pick(["Baron", "Lady", "Margrave", "Reeve", "Count", "High Steward"]);
      return {
        title: `${title} ${ruler}'s corrupt rule`,
        summary: "The local ruler taxes the poor and shields those who pay him.",
        secret: `${title} ${ruler} is ${pick(["selling the harvest abroad", "protecting smugglers", "bleeding the people for a secret debt", "being blackmailed by a rival"])}. The magistrate, ${personName()}, is in on it. A quiet rebel group meets in ${placeName()}.`,
        flavor: "guards loyal to the ruler, thugs, informants, hired duelists and a corrupt priest or two",
        signs: ["A clerk demands an unusual tax from a farmer.", "A critic of the ruler is jailed on false charges.", "A rebel group is crushed and the ruler tightens the grip."],
        reveal: `${title} ${ruler}'s private ledger shows who pays them, and why.`,
        finale: "Expose, remove or take down the ruler.",
        sceneTitle: "A tax checkpoint on the main road",
        narration:
          "The road narrows at a stone checkpoint where armed guards wave travelers into a line. A clerk with an ink-stained ledger demands coin from a farmer who clearly has none, and the guards do nothing when he is shoved to the mud. Nobody in the line meets your eyes.",
      };
    },
  },
  {
    id: "noble-feud",
    category: "politics",
    weight: 4,
    label: "A noble feud",
    make: () => {
      const a = groupName(["Ashen", "Golden", "Silver", "Black", "Green"], ["Stag", "Rose", "Tower", "Falcon", "Bear"]);
      const b = groupName(["Crimson", "White", "Grey", "Iron", "Blue"], ["Wolf", "Crown", "Hart", "Lily", "Boar"]);
      return {
        title: `A feud: ${a} against ${b}`,
        summary: "Two noble houses are feuding, and ordinary folk are caught between them.",
        secret: `House ${a} and House ${b} fight over ${pick(["a marriage", "a stolen heir", "water rights", "an old murder", "a disputed inheritance"])}. A third party, ${personName()}, is feeding the fire for their own gain.`,
        flavor: "house guards, duelists, hired sellswords, assassins and feuding militias",
        signs: ["Two sets of colors brawl at the market.", "A mill burns, and each house blames the other.", "A noble heir is kidnapped."],
        reveal: "A third party has been feeding the feud, and their goal is ruinous.",
        finale: "End the feud by exposing the one who started it, or help one house win.",
        sceneTitle: "A market brawl",
        narration:
          "A market has erupted into a fight between men in two sets of colors, with stalls overturned and a melon rolling across the street. The watch stays at the edge of the crowd, waiting to see who wins. A lord's herald rides in and demands quiet in the name of a house you have never heard of.",
      };
    },
  },
  {
    id: "border-war",
    category: "politics",
    weight: 4,
    label: "A border war",
    make: () => {
      const realm = pick(["the eastern duchy", "the river kingdom", "the northern holds", "the coastal league", "the hill clans"]);
      return {
        title: `A border war with ${realm}`,
        summary: "A war is brewing at the border, and soldiers and refugees fill the roads.",
        secret: `The war with ${realm} was provoked by ${pick(["a forged letter", "a staged raid", "a murdered envoy", "a secret deal"])}, arranged by ${personName()}, who profits from it. Both sides could be turned toward peace if the truth is found.`,
        flavor: "soldiers, scouts, deserters, mercenaries, war-mages and ruined refugees turned bandit",
        signs: ["Recruiters arrive, and prices rise.", "Refugees on the road tell of burned border towns.", "A battle is lost, and soldiers become deserters."],
        reveal: "The war was manufactured, and proof exists.",
        finale: "Stop the war with the truth, win a decisive fight, or take a side.",
        sceneTitle: "A road of refugees",
        narration:
          "A line of refugees trudges along the road with carts, goats and crying children, all heading away from the border. A wounded soldier slumps against a fence, and a recruiter passes along the line with a drum and a smile, asking who is brave enough to sign.",
      };
    },
  },
  {
    id: "spies-coup",
    category: "politics",
    weight: 4,
    label: "Spies and a coup",
    make: () => {
      const plotter = personName();
      return {
        title: "Spies and a coup",
        summary: "A quiet plot to seize power is under way, and spies are everywhere.",
        secret: `${plotter}, ${pick(["the ruler's trusted advisor", "a general", "the ruler's own sibling", "the head of the watch"])}, plans a coup at ${pick(["a coming festival", "a wedding", "a council meeting", "a funeral"])}. Spies from ${pick(["a rival realm", "a foreign guild", "a hidden faction"])} are in play.`,
        flavor: "spies, assassins, soldiers loyal to the plotter, bribed guards and hired duelists",
        signs: ["A courier is found dead with a coded note.", "A friendly stranger asks too many questions.", "A loyal official vanishes."],
        reveal: `${plotter} is the head of the plot, and the date is set.`,
        finale: "Stop the coup, or decide who rules.",
        sceneTitle: "A courier's body",
        narration:
          "A courier lies slumped in a doorway with a purse of coin untouched, and a thin line of blood across the throat. A stranger with a very pleasant face leans over to look, and asks you, gently, whether you saw anything.",
      };
    },
  },
  {
    id: "rival-company",
    category: "politics",
    weight: 3,
    label: "A rival adventuring company",
    make: () => {
      const co = groupName(["Golden", "Bold", "Silver", "Brave", "Crimson"], ["Blades", "Banner", "Company", "Lions", "Shields"]);
      const leader = personName();
      return {
        title: `A rival company: ${co}`,
        summary: "A famous band of adventurers is more interested in glory and gold than in the people's safety.",
        secret: `${co}, led by ${leader}, are ${pick(["loved by the people but are secretly looting the region", "cheating to win fame", "hired to make sure a quest fails", "ordinary folk who got in over their heads and now hide it"])}. They will compete with, or sabotage, the hero.`,
        flavor: "rival adventurers, hired thugs, monsters the company stirred up and the people they have wronged",
        signs: ["The company's name is on everyone's lips, and a quest the hero wanted is already taken.", "Whispers hint at a deal gone wrong.", "A member of the company seeks the hero in secret."],
        reveal: `${leader} and ${co} have a secret, and the people do not know it.`,
        finale: "Beat, expose or recruit the rival company.",
        sceneTitle: "A tavern full of heroes",
        narration:
          "A tavern is packed around a table of heavily armed folk telling tall tales, and every patron seems to hang on their words. The leader raises a mug to you with a grin that does not quite reach their eyes. Somewhere behind you a quest board has the best jobs already crossed out.",
      };
    },
  },

  // ===== FEY =====
  {
    id: "fey-encroachment",
    category: "fey",
    weight: 6,
    label: "Fey encroachment",
    make: () => {
      const court = groupName(["Thorned", "Gilded", "Moonlit", "Hollow", "Laughing", "Evergreen"], ["Court", "Queen", "Host", "Prince", "Mother"]);
      const aim = pick([
        { a: "reclaiming land the mortals took long ago", f: "sprites, pixies, satyrs, dryads, twig blights and wild beasts" },
        { a: "stealing mortal children to replace its dying folk", f: "pixies, redcaps, changelings, twig blights and fey hounds" },
        { a: "pulling the region into the Feywild for a never-ending feast", f: "satyrs, sprites, dancing revelers, dryads and giant beasts" },
        { a: "avenging the cutting of a sacred grove", f: "dryads, treants, twig blights, wolves and fey knights" },
      ]);
      return {
        title: `Fey encroachment: ${court}`,
        summary: "The wild is pressing into the mortal world, and the fey are coming with it.",
        secret: `${court} is ${aim.a}. The key figure is ${firstName()}, a fey lord who can be bargained with. A mortal, ${personName()}, made a deal that started this.`,
        flavor: aim.f,
        signs: ["Fairy rings appear in fields, and milk spoils.", "People lose hours or days in the woods.", "Roads shift, and a village is found empty and dancing."],
        reveal: "A mortal made a bargain, and its price is coming due.",
        finale: "Strike a new bargain, break the old one, or end the fey lord.",
        sceneTitle: "A road of pale stones",
        narration:
          "A road of pale stones winds into the trees where a farmer swears there was only a field yesterday. Tiny lights drift between the trunks, and the villagers behind you refuse to step past the first marker stone. A voice from the leaves says your name kindly, as if it has been waiting a long time.",
      };
    },
  },

  // ===== PLAGUE =====
  {
    id: "blight-and-plague",
    category: "plague",
    weight: 5,
    label: "Blight and plague",
    make: () => {
      const cause = pick([
        { c: "a poisoned well, tainted by a hidden alchemist", f: "plague-ridden townsfolk, rats, ghouls, and the alchemist's hired guards" },
        { c: "a cursed blight-tree that rots the soil around it", f: "twig blights, vine blights, rot-touched beasts, and the sick" },
        { c: "a dead thing in a mine upriver", f: "zombies, oozes, giant rats, ghouls and the sick" },
        { c: "a cult that spreads a sickness on purpose", f: "cultists, plague-carriers, giant rats, and ghouls" },
      ]);
      return {
        title: "Blight and plague",
        summary: "Sickness and failing crops are spreading, and it may not be natural.",
        secret: `Cause: ${cause.c}, near ${placeName()}. A healer, ${personName()}, suspects it. It will spread further each season.`,
        flavor: cause.f,
        signs: ["A few people fall ill, and crops wither in one field.", "A village is quarantined, and a healer goes missing.", "A town closes its gates, and refugees pile up outside."],
        reveal: "The sickness has a source that can be found and stopped.",
        finale: "Find and destroy the source, or cure the sick.",
        sceneTitle: "A quarantined gate",
        narration:
          "A town gate is closed, with a rag tied to the handle and a guard standing well back with a cloth over his face. Beyond the bars a few figures watch silently, and a child coughs somewhere inside. A thin old healer tells you that the wells are fine, and that this is the part that bothers him.",
      };
    },
  },
  {
    id: "famine-drought",
    category: "plague",
    weight: 5,
    label: "Famine and drought",
    make: () => {
      const cause = pick([
        { c: "a river dammed upstream by a greedy lord", f: "desperate bandits, hired guards, hungry beasts and angry farmers" },
        { c: "a dying spirit of the land that needs appeasing", f: "elementals, wild beasts, twig blights and the desperate" },
        { c: "hoarders who buy and hide the grain to raise prices", f: "thugs, hired guards, thieves and hungry mobs" },
        { c: "a curse laid on the fields in anger", f: "scarecrow-like constructs, crows, twig blights and the desperate" },
      ]);
      return {
        title: "Famine and drought",
        summary: "Crops fail and rivers run low, and hungry people do desperate things.",
        secret: `Cause: ${cause.c}. The one to confront is ${personName()}, near ${placeName()}.`,
        flavor: cause.f,
        signs: ["Wells run low, and grain prices climb.", "A food riot breaks out, and a granary is looted.", "Desperate folk turn bandit, and a village is abandoned."],
        reveal: "The famine has a cause that can be found.",
        finale: "Fix the cause or deal with the one behind it.",
        sceneTitle: "An empty granary",
        narration:
          "A granary stands open and empty with a crowd of hungry faces around it, while a clerk shouts that there is no grain to give. A cracked riverbed runs past it, and a boy picks at a dried fish with a gaze too old for his face.",
      };
    },
  },

  // ===== QUIET =====
  {
    id: "quiet-region",
    category: "quiet",
    weight: 2,
    label: "A quiet region",
    make: () => ({
      title: "A quiet region",
      summary: "Nothing big is happening for now. Ordinary adventures, small trouble and local stories.",
      secret: `The region is calm. The DM may generate small local problems, rumors and side quests, and a major threat may rise much later if the story calls for it. Nearby town: ${placeName()}.`,
      flavor: "ordinary local trouble: bandits, beasts, rogues, small monsters",
      signs: ["A small local problem.", "A traveler brings a rumor of something far away.", "A hint of a bigger trouble much later."],
      reveal: "Nothing big yet.",
      finale: "None planned; follow the player's lead.",
      sceneTitle: "A peaceful crossroads",
      narration:
        "A small crossroads inn sits in warm afternoon light, with a few farmers eating at long tables and a cat asleep on the windowsill. A notice board by the door holds a handful of ordinary requests: a lost goat, a broken fence, a note asking for someone brave.",
    }),
  },
];

// ---------- public API ----------
export function variantWeights(): { id: string; category: string; label: string; weight: number }[] {
  return VARIANTS.map((v) => ({ id: v.id, category: v.category, label: v.label, weight: v.weight }));
}

function weightedPick(list: VariantDef[]): VariantDef {
  const total = list.reduce((n, v) => n + v.weight, 0);
  let roll = Math.random() * total;
  for (const v of list) {
    roll -= v.weight;
    if (roll <= 0) return v;
  }
  return list[list.length - 1];
}

const LADDER_PACE =
  "ESCALATION PACE: very slow. Do not skip a rung. Stay on each rung for many turns (roughly eight to twelve player turns, and at least a few in-story days) of other adventures and ordinary life before moving up.";

function ladderFor(b: Brief): string[] {
  return [
    `1. Distant rumors and small signs: ${b.signs[0]}`,
    `2. Local trouble: ${b.signs[1]}`,
    `3. Clear danger and named agents: ${b.signs[2]}`,
    `4. The cause is uncovered: ${b.reveal}`,
    `5. The showdown: ${b.finale}`,
  ];
}

function toSituation(v: VariantDef, b: Brief): RegionalSituation {
  return {
    id: v.id,
    title: b.title,
    summary: b.summary,
    threats: [b.flavor],
    sceneTitle: b.sceneTitle,
    narration: b.narration,
    category: v.category,
    secret: b.secret,
    flavor: b.flavor,
    ladder: ladderFor(b),
  };
}

/** One random threat. choice: "random", a category id, or a specific variant id. */
export function generateThreat(choice: string | null | undefined): RegionalSituation {
  let pool = VARIANTS;
  if (choice && choice !== "random") {
    const exact = VARIANTS.find((v) => v.id === choice);
    if (exact) return toSituation(exact, exact.make());
    const cat = VARIANTS.filter((v) => v.category === choice);
    if (cat.length > 0) pool = cat;
  }
  const v = weightedPick(pool);
  return toSituation(v, v.make());
}

/** Lines for the DM prompt: the hidden briefing, the ladder and the consistency rules. */
export function threatPromptLines(s: RegionalSituation): string[] {
  if (!s.secret) return [];
  return [
    `HIDDEN THREAT BRIEFING (never read aloud, never revealed early): ${s.secret}`,
    `THREAT FLAVOR (early encounters and most fighting side quests must use these kinds of foes so the region feels consistent; unrelated animals and random travelers are fine now and then): ${s.flavor ?? ""}`,
    `ESCALATION LADDER (the story moves up one rung at a time):\n${(s.ladder ?? []).join("\n")}`,
    LADDER_PACE,
    "Keep the villain's name, lair and goals exactly as in the briefing. Invent other details freely. The player can derail or accelerate the ladder by their actions; follow their lead, but never reveal the cause before rung 4 unless they truly uncover it.",
  ];
}

// ---------- the dragon's own story ----------
export interface DragonThreatInput {
  originId: string | null;
  originText: string;
  color: string;
}

const DRAGON_THREADS = [
  { id: "auto", title: "Follow my hatching story", summary: "The trouble grows out of where you hatched. The details are rolled in secret." },
  { id: "random", title: "Surprise me", summary: "Any trouble at all, rolled in secret." },
  { id: "dragon-hunters", title: "Hunters", summary: "People who want a young dragon's blood, scales or hoard." },
  { id: "dragon-rival", title: "A rival dragon", summary: "Another dragon has noticed you." },
];

export const DRAGON_THREAD_CHOICES = DRAGON_THREADS;

interface ThreadDef {
  id: string;
  make: (i: DragonThreatInput) => Brief;
}

function dragonBrief(title: string, summary: string, secret: string, flavor: string, signs: [string, string, string], reveal: string, finale: string, scene: [string, string]): Brief {
  return { title, summary, secret, flavor, signs, reveal, finale, sceneTitle: scene[0], narration: scene[1] };
}

const THREADS: Record<string, ThreadDef[]> = {
  captivity: [
    {
      id: "cruel-captors",
      make: (i) => {
        const owner = personName();
        return dragonBrief(
          "The cruel captors come to retake you",
          "The people who kept you want their prize back, alive or dead.",
          `${owner} and ${pick(["a hired band of hunters", "a mercenary company", "a wizard's guild", "a rich collector's agents"])} held the hero in captivity and will hunt the escaped ${i.color} dragon across the region, using ${pick(["chains and nets", "a mage with a binding rod", "hounds trained on dragon scent", "a hired monster-trapper"])}. The first agents arrive as friendly strangers.`,
          "hunters, trappers, mercenaries, trained hounds, a hired mage and bounty-seekers",
          ["A stranger asks questions about a young dragon.", "A trap is laid near the hero's resting place.", `${owner}'s hired captain demands the hero back by name.`],
          `${owner} is behind it all, and their hold on the hero is a contract or a bond that can be broken.`,
          "Defeat or destroy the captors for good, or break the hold they have over you.",
          ["A damp cave mouth at dawn", "You have just come into the region, and your stomach is a hot, hungry knot. In the distance a rider on a tall horse stops, studies the tracks, and quietly writes something down."],
        );
      },
    },
    {
      id: "kind-captors-lost",
      make: () => {
        const friend = firstName();
        return dragonBrief(
          "The ones who were kind to you are in trouble",
          "Someone who cared for you has been taken.",
          `${friend}, who was kind to the hero in captivity, has been ${pick(["kidnapped by a rival collector", "robbed of everything", "thrown in debtors' prison", "marked for death by a rich enemy"])}. The hero hears of it and decides whether to rescue, avenge or abandon them.`,
          "thugs, hired guards, collectors' agents and a few clever traps",
          [`A message in ${friend}'s hand reaches the hero.`, `${friend}'s home is found ransacked.`, `A ransom note names the hero.`],
          "The one who took them wanted the hero, and used the bond as bait.",
          `Free ${friend}, and deal with the one who took them.`,
          ["A sheltering ledge in the hills", "Hunger and fear wake you before dawn. A scrap of cloth in a thorn bush still smells of the one who was kind to you, and with it a sense that something is wrong."],
        );
      },
    },
  ],
  wild: [
    {
      id: "wild-rival",
      make: (i) => dragonBrief(
        "A rival of your hatching ground",
        "Something else claims the place you were born.",
        `${pick(["An older dragon of a rival color", "A drake pack", "A territorial giant"])} claims the hero's birthplace and hunts any young dragon as a threat. ${personName()} the hunter is hired to bring the hero's head.`,
        "drakes, wolves, hungry beasts, hired trackers and a jealous elder dragon",
        ["Something large circles overhead.", "The hero's old nest is found burned.", "A rival's servants hunt the hero."],
        "The rival wants the hero gone before it grows.",
        "Beat the rival, flee, or earn its respect.",
        ["The edge of your birthplace", `You are ${i.color}, hungry and newly hatched, and you leave the shell's warmth for the first time. High above, something very large turns in the sky and watches.`],
      ),
    },
    {
      id: "wild-egg-thief",
      make: () => {
        const thief = personName();
        return dragonBrief(
          "The egg thieves",
          "Egg thieves are looking for the clutch you came from.",
          `${thief} and a band of egg thieves raided the nest, taking siblings. They sell dragon eggs in ${placeName()}. The hero can find the siblings, free them, or leave them.`,
          "poachers, hired guards, alchemists and trained beasts",
          ["Smashed shells litter the nest.", "A poacher's camp is found.", "A buyer arrives with a cage."],
          `${thief} sells to a collector.`,
          "Free the stolen eggs, or end the trade.",
          ["A ruined nest", "Shell fragments lie scattered around the nest, and not all of them are yours. A length of rope and boot-prints lead off the ridge."],
        );
      },
    },
  ],
  legacy: [
    {
      id: "parents-fate",
      make: (i) => {
        const killer = pick([
          { k: `${personName()}, a knight and his company, who slew the parent for its hoard`, r: "A trophy room holds the parent's horn and tooth." },
          { k: "a rival dragon that took the parent's lair", r: "A rival's lair holds the parent's skull." },
          { k: "a wizard who bound and drained the parent", r: "A tower laboratory holds the parent's blood." },
          { k: "a plague that took the parent, spread by a cult", r: "A cult holds the cure and the cause." },
          { k: `a betrayal by the parent's own trusted servant ${personName()}`, r: "The servant lives well on stolen treasure." },
        ]);
        return dragonBrief(
          "How your parent died",
          "Your parent's fate is a mystery the hero must uncover.",
          `The hero's ${i.color} parent was killed by ${killer.k}. The hero uncovers the truth in stages, then chooses whether to avenge, forgive or ignore it. Hidden hints are in the old lair.`,
          "treasure-hunters, the killer's servants, scavengers in the old lair and the kin of the killer",
          ["A scavenger in the lair says someone was here first.", "A survivor of the parent's old servants recognizes the hero's scent.", "The killer learns a child survived and starts a hunt."],
          `${killer.r}`,
          "Decide to avenge your parent, take the hoard, or walk away.",
          ["Your parent's cold lair", "The lair is dark and strange and empty. Your parent is not here, and the signs of a struggle fill the floor: scorched stone, a broken lance, and old dried blood. You are hungry, and a thin trail leads toward the nearest settlement."],
        );
      },
    },
  ],
  raised: [
    {
      id: "family-in-danger",
      make: () => {
        const fam = firstName();
        return dragonBrief(
          "Your adoptive family in danger",
          "The ones who found your egg are in trouble.",
          `${fam}'s family, who raised the hero, are ${pick(["driven from their farm by a lord", "accused of witchcraft", "attacked by bandits who want the dragon", "cursed by a bitter neighbor"])}. The hero may need to help while hiding what they are.`,
          "bandits, angry mobs, a lord's soldiers, a witch-finder and hired thugs",
          ["Neighbors whisper about the family's odd child.", "Strangers watch the farm.", "The farm is attacked."],
          "Someone discovered what the family hid.",
          "Save the family, or leave them behind.",
          ["A farmstead at dusk", "You hatched in a barn, in a family's care, and the smell of hay and fear fills the air. Outside a lantern bobs closer, and voices are arguing in low tones."],
        );
      },
    },
    {
      id: "dragon-hunters-home",
      make: () => dragonBrief(
        "Discovered",
        "Hunters have learned a dragon was raised in the village.",
        `A dragon-hunter named ${personName()} learned the family hid a dragon. A hunt for the hero begins.`,
        "hunters, mercenaries, a hired mage and angry villagers",
        ["A traveler asks odd questions.", "A hunter shows up at the village.", "A reward is posted."],
        "The hunter wants the hoard that dragons gather.",
        "Defeat or outwit the hunter.",
        ["A village road", "You have hatched, and strangers are asking after you. A poster nailed to a post carries a crude drawing of a small dragon."],
      ),
    },
  ],
  road: [
    {
      id: "caravan-secret",
      make: () => {
        const owner = personName();
        return dragonBrief(
          "The caravan's secret",
          "Whoever carried your egg was hiding something.",
          `The egg was cargo for ${owner}, who meant to sell it to a rich buyer. The wagon was attacked and the survivors scattered. Both the buyer and the surviving carriers want the hero.`,
          "bandits, caravan guards, a rich buyer's agents and hired trackers",
          ["A survivor is found.", "A buyer's agent asks questions.", "A bounty is posted."],
          `${owner} knew what the egg was, and the buyer is a ${pick(["wizard", "noble", "merchant prince", "cult"])}.`,
          "Find the buyer, or break the chain of sellers.",
          ["A wrecked wagon", "You hatched in a smashed crate on a rain-soaked road, with the smell of blood and old wine. A cart wheel still spins slowly beside you."],
        );
      },
    },
  ],
  place: [
    {
      id: "strange-place",
      make: () => {
        const keeper = personName();
        return dragonBrief(
          "The strange place wants you back",
          "The odd place you hatched has an owner, or a purpose.",
          `The hero hatched in a place tied to ${keeper}, which needs a dragon for a rite, a bargain or a machine. ${keeper}'s agents will find the hero.`,
          "cultists, constructs, strange servants and hired agents",
          ["A strange symbol appears.", "A servant of the place appears.", "A ritual date is revealed."],
          `${keeper} planned the hatching.`,
          "Break the plan, or take the place's power.",
          ["The strange place", "You hatch in a place that does not feel natural, and there are marks on the walls in a hand you do not know. It feels as if something waited for you."],
        );
      },
    },
  ],
};

function threadFor(i: DragonThreatInput, forced: string | null): ThreadDef {
  const hunters: ThreadDef = {
    id: "dragon-hunters",
    make: () => dragonBrief(
      "Dragon hunters",
      "People want a young dragon's blood, scales or hoard.",
      `${personName()} leads ${groupName(["Silver", "Iron", "Grey", "Red"], ["Lances", "Nets", "Hounds", "Hooks"])}, a hunting band that sells dragon parts to ${pick(["a wizard", "a rich lord", "a guild of alchemists"])}.`,
      "hunters, trackers, mercenaries, hired mages and tame beasts",
      ["Strange traps appear.", "A tracker follows the hero.", "A bounty is posted."],
      "The hunters are paid by one person.",
      "Break the hunters, or their patron.",
      ["A narrow trail", "You are hungry, and the trail ahead has a new trap set in it, small and clever. Somebody has been paying attention."],
    ),
  };
  const rival: ThreadDef = {
    id: "dragon-rival",
    make: (inp) => dragonBrief(
      "A rival dragon",
      "An older dragon has noticed you.",
      `An older ${pick(["red", "blue", "black", "green", "white"])} dragon named ${firstName()} sees the hero as a threat or a tool and sends servants to test or capture it.`,
      "kobolds, drakes, cultists of the elder dragon and bandits paying tribute",
      ["A servant observes the hero.", "A message arrives, scorched at the edges.", "The elder visits."],
      "The elder wants something the hero's bloodline has.",
      "Bargain, battle or flee the elder.",
      ["A windy ridge", `You are a new ${inp.color} dragon and the sky feels watched. A scorch mark on the rock is not yours.`],
    ),
  };
  if (forced === "dragon-hunters") return hunters;
  if (forced === "dragon-rival") return rival;
  const list = (i.originId && THREADS[i.originId]) || ([] as ThreadDef[]).concat(...Object.values(THREADS), [hunters, rival]);
  return pick(list);
}

/** The dragon's threat. choice: "auto" (from the hatching story), "random", "dragon-hunters" or "dragon-rival". */
export function generateDragonThreat(choice: string, input: DragonThreatInput): RegionalSituation {
  let thread: ThreadDef;
  if (choice === "random") {
    thread = threadFor({ ...input, originId: null }, null);
  } else if (choice === "dragon-hunters" || choice === "dragon-rival") {
    thread = threadFor(input, choice);
  } else {
    thread = threadFor(input, null);
  }
  const b = thread.make(input);
  const s = toSituation({ id: thread.id, category: "dragon-story", weight: 1, label: b.title, make: () => b }, b);
  return {
    ...s,
    secret: `${s.secret}${input.originText ? ` (The hero's hatching story: ${input.originText})` : ""}`,
  };
}
