/**
 * lib/party.ts
 *
 * Shared (browser and server) types and rules for party play:
 * Online Party, Table Mode (in person) and the DM Assistant (a human runs the game).
 */

export type PartyMode = "online" | "table" | "assistant";

export interface PartySettings {
  /** AI-run modes: the game rolls for the player characters. Off: players roll their own dice and type the results. */
  rollPlayers: boolean;
  /** AI-run modes: the game rolls for monsters and NPCs. Off: the host rolls them and types the results. */
  rollMonsters: boolean;
  /** AI-run modes: show monster and NPC rolls to everyone (off: the DM keeps them hidden and only tells the result). */
  showMonsterRolls: boolean;
  /** DM Assistant: roll initiative for the player characters automatically. */
  autoInitPlayers: boolean;
  /** DM Assistant: roll initiative for monsters and NPCs automatically. */
  autoInitMonsters: boolean;
  /** Regional trouble picked by the host, or null for a random one. */
  situationId: string | null;
}

export const DEFAULT_SETTINGS: Record<PartyMode, PartySettings> = {
  online: { rollPlayers: true, rollMonsters: true, showMonsterRolls: true, autoInitPlayers: false, autoInitMonsters: true, situationId: null },
  table: { rollPlayers: false, rollMonsters: true, showMonsterRolls: true, autoInitPlayers: false, autoInitMonsters: true, situationId: null },
  assistant: { rollPlayers: false, rollMonsters: true, showMonsterRolls: false, autoInitPlayers: false, autoInitMonsters: true, situationId: null },
};

export const MODE_NAMES: Record<PartyMode, string> = {
  online: "Online Party",
  table: "Table Mode",
  assistant: "DM Assistant",
};

/** Round timer choices players can vote for (seconds; 0 = no timer). */
export const TIMER_CHOICES: { seconds: number; label: string }[] = [
  { seconds: 0, label: "No timer" },
  { seconds: 60, label: "1 minute" },
  { seconds: 120, label: "2 minutes" },
  { seconds: 300, label: "5 minutes" },
  { seconds: 600, label: "10 minutes" },
  { seconds: 1800, label: "30 minutes" },
  { seconds: 3600, label: "1 hour" },
  { seconds: 86400, label: "24 hours" },
];

export function timerLabel(seconds: number): string {
  return TIMER_CHOICES.find((t) => t.seconds === seconds)?.label ?? `${Math.round(seconds / 60)} minutes`;
}

/** Tokens each player pays for one round in Online Party and Table Mode. */
export function tokensPerPlayer(players: number): number {
  if (players <= 1) return 5;
  if (players === 2) return 3;
  return 2;
}

/** Tokens the host pays for one DM Assistant request. */
export const ASSISTANT_TOKENS = 5;

/** More than half of the players. */
export function majority(players: number): number {
  return Math.floor(Math.max(players, 1) / 2) + 1;
}

export const MAX_PARTY_SIZE = 6;

/** One combatant in the DM Assistant's initiative and hit point tracker. */
export interface TrackerEntry {
  id: string;
  name: string;
  initiative: number | null;
  initiativeBonus: number;
  hp: number;
  maxHp: number;
  ac: number;
  isPlayer: boolean;
  conditions: string;
}

export interface Tracker {
  entries: TrackerEntry[];
  /** Index of whose turn it is, in initiative order. */
  turn: number;
  round: number;
}

export interface PartyState {
  recap?: string;
  scene?: string;
  situation?: { title: string; summary: string; threats: string[] };
  npcs?: { name: string; details: string }[];
  tracker?: Tracker;
  /** Table Mode with host-rolled monsters: the host's monster dice for the current round. */
  monsterDice?: { round: number; text: string };
}

/** What the party page gets from the server. */
export interface PartyView {
  id: string;
  mode: PartyMode;
  name: string;
  inviteCode: string;
  status: "lobby" | "active" | "ended";
  settings: PartySettings;
  round: number;
  roundStartedAt: string | null;
  timerSeconds: number;
  resolving: boolean;
  scene: string;
  tracker: Tracker | null;
  isHost: boolean;
  me: string;
  members: {
    userId: string;
    characterName: string;
    campaignId: string | null;
    isHost: boolean;
    acted: boolean;
    votedEnd: boolean;
    timerVote: number | null;
    summary: string;
    hero: { initiative: number; hp: number; maxHp: number; ac: number } | null;
  }[];
  messages: { id: number; round: number; kind: string; author: string; content: string; mine: boolean }[];
  myAction: { content: string; dice: string } | null;
  tokensEach: number;
  monsterDice: string;
  serverTime: string;
}
