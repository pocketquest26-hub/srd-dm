/**
 * lib/dragon-origins.ts
 *
 * Where a dragon hatched. Six origins, each with details the player can pick or roll on a d6.
 * Every table here is original to PocketQuest (not from the SRD).
 */

import type { DragonColor } from "@/lib/dragon";

export interface OriginDetail {
  id: string;
  question: string;
  /** Six options, one per face of a d6. */
  options: (color: DragonColor) => string[];
}

export interface Origin {
  id: string;
  title: string;
  blurb: string;
  details: OriginDetail[];
  /** The story sentence, with {0}, {1}... replaced by the chosen options. */
  template: string;
}

const same = (list: string[]) => () => list;

/** Six likely homes for each kind of dragon. */
const HABITAT: Record<DragonColor, string[]> = {
  red: [
    "a smoking crater high in a volcanic mountain range",
    "a cave behind a curtain of lava-warmed steam",
    "a ridge of black rock and ash above a burned valley",
    "a cliffside eyrie in a dry, jagged mountain pass",
    "a ruined fortress carved into a mountain peak",
    "a hot-spring cavern deep inside a mountain",
  ],
  blue: [
    "a burrow under the dunes of a wide desert",
    "a canyon with storm clouds that crackle every evening",
    "a dry, wind-carved rock arch above salt flats",
    "a sand-buried ruin at the edge of the desert",
    "a lightning-scarred mesa above the plains",
    "a cave in sun-baked cliffs near a dry riverbed",
  ],
  black: [
    "a rotting hollow in the heart of a swamp",
    "a half-sunken ruin in a stagnant marsh",
    "a cave mouth half under black water",
    "a mangrove island ringed with mud and reeds",
    "a bog full of old bones and sinking trees",
    "a dripping cavern beneath a fetid wetland",
  ],
  green: [
    "a hollow in the roots of an ancient forest tree",
    "a fog-wrapped glade deep in a dark woodland",
    "a ruined shrine overgrown with vines",
    "a cave in a forested ridge above a river",
    "a thicket of thorn and moss no road enters",
    "the crown of a vast fallen tree in the old woods",
  ],
  white: [
    "an ice cave in the face of a glacier",
    "a snow-buried hollow on a frozen mountainside",
    "a frozen sea cliff above black water",
    "a cavern under a tundra of wind and snow",
    "a crevasse lined with blue ice",
    "a ruined watchtower half buried in drifts",
  ],
  gold: [
    "a sunlit cave behind a high waterfall",
    "a ruined temple on a bright plateau",
    "a cliff-top ledge above a green river valley",
    "a hidden grotto in rolling hills of wildflowers",
    "a chamber under a ruined tower on a bright coast",
    "a high meadow shrine reached by a narrow stair",
  ],
  silver: [
    "a cave among the clouds on a high peak",
    "a snow-dusted ledge on a mountain pass",
    "an ice-lined hollow beside a mountain lake",
    "a cold, quiet cave above a sleepy village",
    "a ruined mountain monastery",
    "a cloud-wreathed crag where the air is thin",
  ],
  brass: [
    "a warm cave beneath a rocky desert hill",
    "a sunny canyon with a trickle of water",
    "a sandstone hollow beside a caravan road",
    "a burrow in a sun-baked ridge",
    "a dry oasis ruin with shade and an old well",
    "a cliffside cave above a dusty trade route",
  ],
  bronze: [
    "a sea cave that floods at high tide",
    "a rocky cove beneath a lighthouse cliff",
    "a wrecked ship on a quiet shore",
    "a tide-pool cavern on a wild coast",
    "a sea stack with a nest above the waves",
    "a ruined harbor tower on a stormy headland",
  ],
  copper: [
    "a cave in dry, rocky hills",
    "a canyon with a hidden cave behind a boulder pile",
    "a sun-warmed nook in a cliff above a goat trail",
    "a burrow in a rocky slope with a long view",
    "a ruined hilltop watchpost",
    "a tangled cave maze under a hill of scrub and stone",
  ],
};

export const ORIGINS: Origin[] = [
  {
    id: "captivity",
    title: "In captivity",
    blurb: "Your egg was held by captors. Who they are, what they planned for you, and how you slip away in your first day or two are rolled or chosen.",
    template: "I hatched in captivity, in the hands of {0}. They meant to keep me {1}. They handled my egg and me {2}, and within a day or two of hatching {3}.",
    details: [
      {
        id: "captors",
        question: "Who were your captors?",
        options: same([
          "a kind but secretive order of scholars",
          "cruel collectors who prize rare beasts",
          "a traveling merchant company",
          "a cult that thinks dragons are holy",
          "a noble house that wanted a status symbol",
          "a gang of thieves who stole the egg",
        ]),
      },
      {
        id: "kept",
        question: "What did they plan for you?",
        options: same([
          "as a pampered pet",
          "as the star of a menagerie or zoo",
          "as a fighter in an illegal pit where crowds bet on me, like a dogfighting ring",
          "as a subject of magical experiments",
          "as a prisoner for a ritual",
          "as living treasure, shown off in a vault",
        ]),
      },
      {
        id: "treated",
        question: "How did they treat your egg, and you at hatching?",
        options: same([
          "kindly, with real affection",
          "fairly, if coldly",
          "as a valuable thing, fed well and watched closely",
          "roughly, with hunger and chains",
          "cruelly, with beatings and fear",
          "with one kind keeper and many cruel ones",
        ]),
      },
      {
        id: "ending",
        question: "How do you get away in your first day or two?",
        options: same([
          "I escaped in the chaos of a fire",
          "a kind keeper helped me flee",
          "my captors were attacked and I slipped free",
          "I was sold on, then slipped away on the road",
          "I broke out and no one knows I am gone",
          "adventurers raided the place and I fled in the confusion",
        ]),
      },
    ],
  },
  {
    id: "wild",
    title: "In the wild",
    blurb: "A natural lair that suits your kind of dragon. Your surroundings, food and neighbors are rolled or chosen.",
    template: "I hatched in the wild, in {0}. Around me there was {1}. Food is {2}, and nearby live {3}.",
    details: [
      { id: "habitat", question: "Where did you hatch?", options: (c) => HABITAT[c] },
      {
        id: "resources",
        question: "What resources were around you?",
        options: same([
          "a clean spring and plenty of game",
          "veins of ore and glittering stones",
          "old coins lying in the dust of a ruin",
          "a deep cave system with hidden chambers",
          "rich fishing waters",
          "little but bare rock and wind",
        ]),
      },
      {
        id: "food",
        question: "How available was food?",
        options: same([
          "abundant",
          "plentiful in good seasons",
          "enough if I hunted well",
          "lean and uncertain",
          "scarce, and I was always hungry",
          "so scarce I had to raid herds to live",
        ]),
      },
      {
        id: "neighbors",
        question: "Who lived nearby?",
        options: same([
          "a peaceful village of good folk",
          "friendly woodland or hill folk who left me offerings",
          "a wary mixed settlement",
          "a trade road busy with merchants of all kinds",
          "raiders and monsters of the wicked kind",
          "no one for many miles",
        ]),
      },
    ],
  },
  {
    id: "legacy",
    title: "In a parent's lair",
    blurb: "You hatched where your parent once ruled. What happened to them, and what is left, is rolled or chosen.",
    template: "I hatched in my parent's lair, but my parent was gone: {0}. What was left was {1}, and {2}.",
    details: [
      {
        id: "parent",
        question: "What became of your parent?",
        options: same([
          "slain by adventurers",
          "dead of old age",
          "killed by a rival dragon",
          "gone hunting and never came back",
          "driven out by an army",
          "lost in a magical catastrophe",
        ]),
      },
      {
        id: "left",
        question: "What was left behind?",
        options: same([
          "a looted, half-empty hoard",
          "a few treasured heirlooms",
          "scorched bones and silence",
          "traps still guarding the lair",
          "a secret chamber only a hatchling could squeeze into",
          "the shells of eggs that never hatched",
        ]),
      },
      {
        id: "knows",
        question: "Who knows about you?",
        options: same([
          "no one knows I exist",
          "the slayers know an egg was left",
          "a rival dragon is hunting the lair",
          "a local lord claims the land",
          "scavengers pick through the ruins",
          "a local cult worships the lair",
        ]),
      },
    ],
  },
  {
    id: "raised",
    title: "Found by humanoids",
    blurb: "Someone found your egg and it hatched in their care. Who they are, and what they make of you, are rolled or chosen.",
    template: "My egg was found by {0}, and I hatched in their care. They {1}. As for the rest of the world, it {2}.",
    details: [
      {
        id: "family",
        question: "Who found your egg?",
        options: same([
          "a mountain village",
          "monks in a quiet monastery",
          "a traveling circus",
          "a thieves' guild",
          "a wizard in a lonely tower",
          "a lonely hermit",
        ]),
      },
      {
        id: "attitude",
        question: "What do they think of you?",
        options: same([
          "knew exactly what I was and loved me",
          "hid what I was from everyone",
          "feared me but fed me",
          "worshiped me",
          "planned to use me as a weapon",
          "thought I was just a large lizard",
        ]),
      },
      {
        id: "world",
        question: "What does the world know?",
        options: same([
          "has no idea",
          "has heard rumors",
          "hunts for me",
          "would pay dearly for me",
          "is kind to those who raised me",
          "sees me as a legend come true",
        ]),
      },
    ],
  },
  {
    id: "road",
    title: "On the road",
    blurb: "Your egg was smuggled, traded or carried from place to place before it hatched.",
    template: "My egg was moved from place to place. It was carried by {0}, hatched {1}, and now {2}.",
    details: [
      {
        id: "carriers",
        question: "Who carried your egg?",
        options: same([
          "a smuggler ring",
          "a band of mercenaries",
          "a pilgrim caravan",
          "a lone thief",
          "a ship's crew",
          "a runaway noble",
        ]),
      },
      {
        id: "hatched",
        question: "Where did you hatch?",
        options: same([
          "in a ship's hold during a storm",
          "on a lonely road at night",
          "in an inn's kitchen",
          "in a burning wagon",
          "in a ruin they sheltered in",
          "in front of horrified buyers at an auction",
        ]),
      },
      {
        id: "now",
        question: "How are things now?",
        options: same([
          "my carriers fled in terror",
          "my carriers are dead",
          "my carriers still travel with me",
          "my buyers are hunting me",
          "my carriers are fiercely protective",
          "I am alone and far from home",
        ]),
      },
    ],
  },
  {
    id: "place",
    title: "In a strange place",
    blurb: "You hatched somewhere old, dangerous or magical. The place and its dangers are rolled or chosen.",
    template: "I hatched in {0}. The place is {1}, and in my first day or two, {2}.",
    details: [
      {
        id: "where",
        question: "Where did you hatch?",
        options: same([
          "an ancient ruin",
          "the depths of a dungeon",
          "a battlefield after the fighting",
          "a ring of standing stones humming with magic",
          "a sunken temple by the sea",
          "a volcanic vent or hot spring",
        ]),
      },
      {
        id: "state",
        question: "What is the place like?",
        options: same([
          "abandoned and quiet",
          "haunted by restless dead",
          "claimed by monsters",
          "watched by a hidden guardian",
          "wild with raw magic",
          "slowly collapsing",
        ]),
      },
      {
        id: "shaped",
        question: "What happens in your first day or two?",
        options: same([
          "I scavenge bones and scraps to survive",
          "an old spirit watches over me",
          "a rival hatchling or sibling challenges me for food",
          "wandering magic touches my scales",
          "hunters find the place",
          "a stranger leaves food and never shows their face",
        ]),
      },
    ],
  },
];

export interface OriginChoice {
  id: string | null;
  /** The chosen option (0 to 5) for each detail, or null if not chosen yet. */
  picks: (number | null)[];
  /** The d6 result last rolled for each detail, if it was rolled. */
  rolled: (number | null)[];
}

export const NO_ORIGIN: OriginChoice = { id: null, picks: [], rolled: [] };

export function findOrigin(id: string | null): Origin | undefined {
  return ORIGINS.find((o) => o.id === id);
}

export function originComplete(c: OriginChoice): boolean {
  const o = findOrigin(c.id);
  if (!o) return true; // choosing no origin is allowed
  return o.details.every((_d, i) => c.picks[i] !== null && c.picks[i] !== undefined);
}

/** The finished sentence for the sheet, or an empty string if nothing is chosen. */
export function originText(c: OriginChoice, color: DragonColor): string {
  const o = findOrigin(c.id);
  if (!o || !originComplete(c)) return "";
  let out = o.template;
  o.details.forEach((d, i) => {
    out = out.replace(`{${i}}`, d.options(color)[c.picks[i] ?? 0] ?? "");
  });
  return out;
}

/** A d6 roll: returns 0 to 5. */
export function rollD6(): number {
  const buf = new Uint32Array(1);
  globalThis.crypto.getRandomValues(buf);
  return buf[0] % 6;
}

export function emptyChoice(originId: string): OriginChoice {
  const o = findOrigin(originId);
  const n = o ? o.details.length : 0;
  return { id: originId, picks: Array<number | null>(n).fill(null), rolled: Array<number | null>(n).fill(null) };
}

/** Surprise me: a random origin with every detail rolled. */
export function surpriseOrigin(): OriginChoice {
  const o = ORIGINS[Math.floor((rollD6() / 6) * ORIGINS.length)] ?? ORIGINS[0];
  const rolls = o.details.map(() => rollD6());
  return { id: o.id, picks: rolls, rolled: rolls };
}
