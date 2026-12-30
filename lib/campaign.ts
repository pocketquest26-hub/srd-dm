/**
 * lib/campaign.ts
 *
 * Campaign types, the list of regional situations, and the opening scene.
 * The regional situations are common fantasy backdrops written for this app.
 */

import { CLASSES, type ClassId, type EquipmentItem } from "@/lib/srd-data";
import { speciesLabel, type SavedSheet } from "@/lib/character-builder";
import { NEW_CAMPAIGN_CLOCK, type WorldClock } from "@/lib/world-clock";
import type { Domain } from "@/lib/domain";
import type { TrapLine } from "@/lib/traps";
import { AGES, COLORS } from "@/lib/dragon";
import { generateThreat } from "@/lib/threat-generator";

/** One class and how many levels the character has in it. */
export interface ClassLevel {
  classId: ClassId;
  level: number;
  subclass?: string;
}

/** A chance to change prepared spells (after a rest, or on gaining a level), waiting for the player. */
export interface PrepChance {
  classId: ClassId;
  /** "all": change the whole prepared list. "one": replace at most one spell. "none": prepared spells stay as they are. */
  mode: "all" | "one" | "none";
  reason: string;
  /** The character may also replace one cantrip (SRD: on gaining a level, or a Wizard after a Long Rest). */
  cantrip?: boolean;
}

/** The saved sheet plus things that change during play. */
export type PlaySheet = SavedSheet & {
  appearanceNotes?: string[];
  /** Levels in each class. If missing, the character has only their starting class. */
  classLevels?: ClassLevel[];
  /** How many of each class resource (such as Focus Points) are spent, by resource id. */
  resourceUsed?: Record<string, number>;
  /** Waiting chances to change prepared spells. */
  spellPrep?: PrepChance[];
  /** True after a Long Rest: the player may change one Weapon Mastery choice. */
  masterySwap?: boolean;
  /** True after a Long Rest: the player may offer to change Weapon Mastery choices for party members. */
  partyMasterySwap?: boolean;
  /** Up to 3 named sets of gear (for example Explore, Ranged, Melee) that can be switched in one action. */
  loadouts?: Loadout[];
  /** Name of the set currently in use. */
  activeLoadout?: string;
  /** Monster Hybrids only: Trait Points saved up, to spend on new traits. */
  traitPoints?: number;
  /** True Dragon heroes only: the dragon's age, color, perks and hoard. */
  dragon?: import("@/lib/dragon").DragonState;
};

export interface Loadout {
  name: string;
  /** Names of items in the set. */
  items: string[];
}

export interface RegionalSituation {
  id: string;
  title: string;
  summary: string;
  threats: string[];
  /** Short label for where the story opens. */
  sceneTitle: string;
  /** Opening narration, written to the player as "you". */
  narration: string;
  /** Generated threats only (all hidden from the player): the flavor group, the secret briefing, the foes to use, and the slow-escalation rungs. */
  category?: string;
  secret?: string;
  flavor?: string;
  ladder?: string[];
}

export interface NoteEntry {
  title: string;
  details: string;
}

export interface CampaignNotes {
  /** How many companions may be in the party at once, when this story allows more than the usual 3. */
  maxCompanions?: number;
  npcs: NoteEntry[];
  items: NoteEntry[];
  events: NoteEntry[];
  /** Other groups the player has met or heard of (a bandit gang, a thieves' guild, a rival house). */
  groups?: NoteEntry[];
  /** Hidden total XP value of the foes registered for the fight in progress. Kept by the game; paid out when the fight ends. */
  fightXp?: number;
  /** Armor Class of each foe in the fight in progress (fixed for the whole fight), so the AI has a quick reference. Kept by the game. */
  fightFoes?: { name: string; ac: number; count: number; xp?: number; down?: number; away?: number; where?: string; carries?: string }[];
  /** Weapon mastery effects (Vex, Sap, Slow, Topple) currently on foes, so the AI honors them on the next attack or turn. */
  masteryMarks?: { foe: string; effect: string; by: string; left: number }[];
  /** People and creatures the story has killed, by name, so nobody who died is ever narrated alive again. Kept by the game. */
  deaths?: { name: string; where?: string }[];
  /** Foes of the fight that just ended, kept for a few turns so a search of the bodies is complete and exact. Kept by the game. */
  fallenFoes?: { name: string; count: number; left: number; where?: string; carries?: string }[];
  /** A short, abbreviated memory of the story so far, written by the AI for itself each turn. Never shown to the player. */
  recap?: string;
  /** Groups the player runs (guild, farms, army...). Exact numbers are hidden from the player. Kept by the game. */
  domain?: Domain;
  /** Snares and iron hunting traps the player has set out. Kept by the game. */
  traps?: TrapLine;
  /** New companions whose class the player may still choose between two options (cleared once chosen or kept). */
  classChoice?: { companionId: string; name: string; options: string[] }[];
  /** Day, time of day, and the threat/calm timer. Kept by the game, not the AI. */
  clock?: WorldClock;
  /** Hidden loyalty of each group the player leads (0 to 10), with its basis. Never shown to the player. */
  loyalty?: Record<string, { value: number; basis: string; note: string }>;
  /** Default attacks the player set, by character name: the attack, bonus attack, masteries and targeting, in words. */
  defaultAttacks?: Record<string, string>;
  /** Characters travelling with the player. Their sheets are built by the game. */
  companions?: Companion[];
  /** What the party has been told (captives, hideouts, who knows what). Kept by the game. */
  intel?: IntelEntry[];
  /** Dropped quests the player just tried to take up again, with the dice result, told to the Dungeon Master once. */
  questReclaim?: { title: string; ok: boolean; roll: number }[];
  /** The main quest and side quests the player sees in the Notes tab. Kept by the game. */
  quests?: Quest[];
  /** Where every named person is (hidden from the player). Kept by the game. */
  cast?: CastEntry[];
  /** The last game day the Dungeon Master did its consistency review. */
  reviewDay?: number;
  /** A place where the party can sell things right now (set by the Dungeon Master, used by the sell window). */
  trade?: { id: number; merchant: string; place: string; rapport: number };
  /** What the game did in the sell window, told to the Dungeon Master once on the next turn. */
  tradeNote?: string;
  /** Mounts and pack animals the party left behind, and where, so they can be found again. */
  mounts?: { name: string; count: number; where: string; note?: string }[];
  /** A home, camp, or other base with a Storage section. Kept by the game. */
  base?: BaseStash;
  /** Game difficulty: -2 Gentle, -1 Easy, 0 Normal, 1 Hard, 2 Brutal. Changes encounter budgets. */
  difficulty?: number;
  /** The dungeon blueprint the party is exploring right now. Kept by the game. */
  dungeon?: Dungeon;
  /** The region's places and anything the player owns. Kept by the game. */
  world?: World;
  /** How things stood just before the latest turn, so that turn can be redone. Kept by the game. */
  undo?: UndoSnapshot;
}

/** The state before the latest turn, and a fingerprint of the state after it. */
export interface UndoSnapshot {
  sheet: PlaySheet;
  notes: Omit<CampaignNotes, "undo">;
  scene: string;
  lastNarration: string;
  playerText: string;
  /** How many redo requests for this turn were turned down. */
  tries?: number;
  /** Fingerprint of the sheet and notes right after the turn; if they differ later, the player changed something. */
  after: string;
}

/** A settlement or site in the region. */
export interface Place {
  id: string;
  name: string;
  /** hamlet, village, town, city, fortress, ruin, and so on. */
  kind: string;
  note: string;
  /** Roads and trails to other places, with travel time in days. */
  links: { to: string; days: number }[];
  visited?: boolean;
  /** The story has named this place to the player, so it shows in their Places notes even before they visit. */
  known?: boolean;
  /** What has changed since the plan. */
  state?: string;
  /** What has happened here that must stay true: fights, deaths, damage. Kept by the game. */
  record?: PlaceRecord;
}

/** Short facts about a place so the story stays consistent when the party returns or hears of it. */
export interface PlaceRecord {
  battles: number;
  /** Enemies killed here in all fights. */
  slain: number;
  /** Named or unusual enemies killed here. */
  named?: string[];
  /** Lasting damage: burned down, flooded, collapsed. */
  damage?: string[];
}

/** Something the party was told (where captives are held, who knows what), kept so it is never forgotten or contradicted. */
export interface IntelEntry {
  subject: string;
  detail: string;
  where?: string;
  status?: "open" | "done";
}

/** A business, holding, or kingdom the player owns (a home used for storage is a BaseStash instead). */
export interface Property {
  name: string;
  kind: string;
  where: string;
  note: string;
  staff: string;
  /** Gold per 30 days. */
  incomeGp: number;
  upkeepGp: number;
}

/** A short plan of the region the adventure takes place in. */
export interface World {
  regionName: string;
  places: Place[];
  current: string;
  properties: Property[];
}

/** One room of a dungeon blueprint. */
export interface DungeonRoom {
  id: string;
  name: string;
  /** What is here: monsters, treasure, traps, features. Hidden from the player. */
  note: string;
  exits: string[];
  visited?: boolean;
  /** What has changed since the plan, such as "goblins dead" or "chest looted". */
  state?: string;
}

/** A short plan of the dungeon being explored. */
export interface Dungeon {
  name: string;
  rooms: DungeonRoom[];
  current: string;
}

/** A base the party works out of, and the gear and coins kept there instead of carried. */
export interface BaseStash {
  name: string;
  /** True only when someone reliable watches it (family, a hired guard, a companion staying behind). */
  guarded: boolean;
  guardNote?: string;
  /** What the camp or home looks like and has built (structures, walls, gates, fire pit), kept short; the DM rewrites it when it changes. */
  layout?: string;
  /** The defenses, counted, so the game can roll a theft attempt against them. Reported by the DM. */
  defense?: { guards: number; captain: boolean; traps: number; wards: number };
  /** True while the party is at the base. */
  playerHere: boolean;
  items: EquipmentItem[];
  coins: { cp: number; sp: number; ep: number; gp: number; pp: number };
  /** Set by the game when thieves struck; told to the DM on the next turn, then cleared. */
  pendingTheft?: string;
}

/** A character who has joined the player's party. */
export interface Companion {
  id: string;
  sheet: PlaySheet;
  /** Temperament and outlook, used when the DM chooses how this companion grows. */
  temperament: string;
  inParty: boolean;
  /** Gear taken from this companion before they joined (for example in captivity), kept until the player recovers it. */
  heldGear?: HeldGear;
}

/** What a companion owned before it was taken away, and where the story says it is. */
export interface HeldGear {
  equipment: EquipmentItem[];
  attacks: PlaySheet["attacks"];
  armorClass: number;
  shieldEquipped: boolean;
  coins: PlaySheet["coins"];
  where: string;
}

export const EMPTY_NOTES: CampaignNotes = { npcs: [], items: [], events: [], clock: NEW_CAMPAIGN_CLOCK };

/** A row in the Supabase "campaigns" table. */
export interface Campaign {
  id: string;
  user_id: string;
  character_id: string;
  title: string;
  character_sheet: PlaySheet;
  regional_situation: RegionalSituation;
  notes: CampaignNotes;
  current_scene: string;
  last_narration: string;
  /** Public address of the painted portrait, and the fingerprint of the look it was painted from. */
  portrait_url?: string | null;
  portrait_hash?: string | null;
  /** UTC day of the last player-requested recreate, and how many look-change repaints were done on a day. */
  portrait_recreated_on?: string | null;
  portrait_changed_on?: string | null;
  portrait_changes_today?: number;
  created_at: string;
  updated_at: string;
}

/** A row in the Supabase "campaign_messages" table. */
export interface CampaignMessage {
  id: string;
  campaign_id: string;
  role: "player" | "dm";
  content: string;
  /** Dice results the DM rolled before this narration, as readable lines. */
  rolls: string[];
  created_at: string;
  /** Order of the message within the adventure. */
  seq?: number;
}

export const REGIONAL_SITUATIONS: RegionalSituation[] = [
  {
    id: "corrupt-ruler",
    title: "A Corrupt Local Ruler",
    summary:
      "The lord who governs this region taxes the poor, shields smugglers who pay him, and has the local magistrate in his pocket. Honest folk are afraid to speak.",
    threats: ["Hired guards loyal to the ruler", "Courts that convict on false charges", "Informants in every tavern"],
    sceneTitle: "A tax checkpoint on the main road",
    narration:
      "The road narrows at a stone checkpoint where armed guards wave travelers into a line. A clerk with an ink-stained ledger demands coin from a farmer who clearly has none, and the guards do nothing when he is shoved to the mud. Nobody in the line meets your eyes. When it is your turn, the clerk looks you over and smiles a little too warmly.",
  },
  {
    id: "marauder-bands",
    title: "Marauder Bands",
    summary:
      "Roving bands of armed raiders strike farms and caravans, then vanish into the hills. The region's militia is too thin to answer them all.",
    threats: ["Night raids on outlying farms", "Ambushes along the trade roads", "A rumored warlord uniting the bands"],
    sceneTitle: "A burned farmstead at the edge of the hills",
    narration:
      "Smoke still curls from the blackened beams of a farmstead beside the road. A few survivors huddle near a well, and a boy points toward the hills where the raiders fled. An older woman grips a rusted pitchfork and looks at you like a last hope she does not quite trust.",
  },
  {
    id: "goblin-orc-pressure",
    title: "Goblin and Orc Pressure",
    summary:
      "Goblin and orc warbands are pushing out of the badlands, raiding border villages and claiming old watchtowers. Something is driving them to move.",
    threats: ["Goblin ambushes in the woods", "Orc war parties near the border", "A new leader gathering the tribes"],
    sceneTitle: "A frightened border village at dusk",
    narration:
      "Dusk settles over a border village where every door is barred and a lone sentry watches the tree line. Someone has scratched crude warning marks into the village gate, and fresh tracks cross the muddy road, too many and too fast to be a hunting party. A tavern keeper waves you inside and bolts the door behind you.",
  },
  {
    id: "rising-undead",
    title: "The Dead Are Rising",
    summary:
      "Graves are opening across the region and the restless dead wander at night. Priests argue about the cause while the living bury their dead with iron and fear.",
    threats: ["Skeletons and zombies near graveyards", "A necromancer in hiding", "Haunted roads after dark"],
    sceneTitle: "A fog-bound graveyard outside town",
    narration:
      "Thin fog clings to the old graveyard beside the road, and the earth over several graves has been churned from below. A grave-keeper stands nearby with a lantern and a shaking hand, insisting he saw something walk out last night. The bell in the village chapel tolls once, though no one is there to ring it.",
  },
  {
    id: "territorial-dragon",
    title: "A Territorial Dragon",
    summary:
      "A dragon has claimed the mountains above the region. Livestock vanish, mines have gone silent, and every village wonders whose turn comes next.",
    threats: ["Sudden aerial attacks", "Cultists and kobolds serving the dragon", "Abandoned mines and scorched passes"],
    sceneTitle: "A mountain village beneath a scorched ridge",
    narration:
      "A great shadow once crossed the sun above this village, and the people have not stopped looking up since. The ridge behind the houses is scorched black, and a half-eaten ox lies in a field no one dares approach. The village elder greets you with tired eyes and asks quietly whether you have come to run or to help.",
  },
  {
    id: "secret-cult",
    title: "A Secret Cult",
    summary:
      "A hidden cult is recruiting among the desperate, and people have begun to vanish. Its true patron and purpose are still a mystery.",
    threats: ["Cultists posing as ordinary townsfolk", "Disappearances at night", "Strange rituals in forgotten places"],
    sceneTitle: "A quiet market town with too many missing faces",
    narration:
      "The market square is busy but uneasy, and handbills for missing people flutter from posts and doors. A woman presses a worn charm into your hand and whispers that her brother went to a meeting in the old chapel three nights ago. When you look up, a stranger across the square is watching you and slips away into the crowd.",
  },
  {
    id: "blight-and-plague",
    title: "Blight and Plague",
    summary:
      "A wasting sickness spreads through the villages while crops rot in the fields. Some say it is a natural plague, and others whisper that it was sent.",
    threats: ["Quarantined villages", "Desperate folk hoarding food and medicine", "A hidden source of the blight"],
    sceneTitle: "A quarantined village road",
    narration:
      "Villagers have stacked carts across the road and hung white rags from the fence posts. Behind them, you can see fields turned gray and sunken, and a healer in a cloth mask who raises a hand to stop you. She says the sickness began near the old mill, and nobody who went to look has come back.",
  },
  {
    id: "bandit-road",
    title: "Bandits on the Trade Road",
    summary:
      "Organized bandits control the main trade road and demand tolls from every caravan. Prices climb and travel slows to a crawl.",
    threats: ["Roadside ambushes", "Bandit scouts in nearby towns", "A hidden fortress or camp"],
    sceneTitle: "A stalled caravan at a roadside inn",
    narration:
      "A line of wagons sits idle in the yard of a roadside inn, and the drivers argue over whether to risk the next stretch of road. A merchant spots you and offers coin for an escort, speaking low so the others will not hear. Across the room, a quiet traveler by the fire has not touched his drink and keeps glancing at the door.",
  },
  {
    id: "noble-feud",
    title: "A Feud Between Noble Houses",
    summary:
      "Two noble houses are one insult away from open war. Commoners are caught between their soldiers, taxes, and schemes.",
    threats: ["Soldiers from both houses on the roads", "Assassinations and sabotage", "Rumors fed by a third party"],
    sceneTitle: "A town square divided by two banners",
    narration:
      "Two banners hang on opposite sides of the town square, and soldiers in matching colors eye one another across the cobblestones. A merchant mutters that a duel is set for tomorrow, and a young page tugs your sleeve, saying her mistress needs someone who is not sworn to either house. Somewhere nearby a bell begins to ring, and the crowd goes still.",
  },
  {
    id: "fey-encroachment",
    title: "Fey Encroachment",
    summary:
      "The border of an ancient forest is creeping outward, and fey bargains are tempting and trapping travelers. Paths no longer lead where they used to.",
    threats: ["Lost travelers and changed roads", "Fey creatures offering dangerous deals", "Villagers who made promises they cannot keep"],
    sceneTitle: "A forest road that was not here yesterday",
    narration:
      "A road of pale stones winds into the trees where a farmer swears there was only a field yesterday. Tiny lights drift between the trunks, and the villagers behind you refuse to step past the first marker stone. A voice from the leaves says your name kindly, as if it has been waiting a long time.",
  },
  {
    id: "awakened-ruins",
    title: "Awakening Ruins",
    summary:
      "An earthquake has split open an ancient ruin, drawing treasure hunters and stirring things best left asleep.",
    threats: ["Monsters spilling from the ruin", "Rival treasure hunters", "An ancient guardian or curse"],
    sceneTitle: "A camp at the edge of a newly opened ruin",
    narration:
      "A torn crater of old stone has opened in the hillside, and tents and campfires crowd its rim. Treasure hunters trade rumors about glowing runes and strange sounds from below, and one of them has not come back up. A weathered scholar spots you and asks whether you are here for gold or for answers.",
  },
];

/** The situation the player chose, or a random one when they chose "random" (or the id is unknown). */
export function situationFor(id: string | null | undefined): RegionalSituation {
  return generateThreat(id);
}

export function pickRandomSituation(): RegionalSituation {
  return generateThreat("random");
}

/** Builds the starting scene label and the opening narration. */
export function buildOpeningScene(
  sheet: SavedSheet,
  situation: RegionalSituation,
): { currentScene: string; lastNarration: string } {
  const dr = (sheet as PlaySheet).dragon;
  if (dr) {
    const label = `${AGES[dr.age].name} ${COLORS[dr.color].name} Dragon`;
    return {
      currentScene: situation.sceneTitle,
      lastNarration: `${sheet.name}, you are a ${label}, newly hatched and hungry, and you have just come into a region that is in trouble.\n\n${situation.narration}`,
    };
  }
  const cls = CLASSES[sheet.classId];
  const identity = `${speciesLabel(sheet.speciesId, sheet.speciesOptionId)} ${cls.name}`;
  const article = /^[AEIOU]/i.test(identity) ? "an" : "a";

  const intro = `${sheet.name}, you are ${article} ${identity}, and you have just arrived in a region that is in trouble.`;

  return {
    currentScene: situation.sceneTitle,
    lastNarration: `${intro}\n\n${situation.narration}`,
  };
}
/** A goal the party is working on. The main quest comes first; side quests follow in the order they were given. */
export interface Quest {
  id: string;
  title: string;
  kind: "main" | "side";
  /** What to do, in a sentence or two. */
  detail: string;
  status: "active" | "done" | "abandoned";
  /** Experience paid to the party when the quest is finished. */
  xp: number;
  /** Who gave it. */
  from?: string;
  /** The place the party was when it was given. */
  where?: string;
  /** Set when the player tried to take a dropped quest up again and the dice said it is gone. */
  unavailable?: boolean;
  /** Subjects of leads (and names of places or people) this quest is tied to; they are settled when it is done or dropped. */
  links?: string[];
  /** Major progress points, each worth experience once. */
  milestones?: { text: string; xp: number; done?: boolean }[];
}

/** Where a named person is, kept by the game and never shown to the player. */
export interface CastEntry {
  name: string;
  status: "alive" | "dead" | "captive" | "fled" | "away" | "unknown";
  where?: string;
  note?: string;
}
