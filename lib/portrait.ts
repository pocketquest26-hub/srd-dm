import { AGES } from "@/lib/dragon";
/**
 * lib/portrait.ts
 *
 * Builds the text prompt for a character's portrait (stomach up, with the armor they wear), and a short
 * fingerprint of the look. When the fingerprint changes, the portrait is painted again.
 * Pure functions, safe to use in the browser and on the server.
 */

import { CLASSES, SPECIES } from "@/lib/srd-data";
import { speciesLabel, type SavedSheet } from "@/lib/character-builder";
import type { PlaySheet } from "@/lib/campaign";

const ARMOR_WORDS = /(armor|mail|plate|leather|hide|shirt|breastplate|splint|scale|padded|robe)/i;

/** The armor, shield and main weapon the character visibly carries. */
function visibleGear(sheet: PlaySheet): string[] {
  const out: string[] = [];
  for (const e of sheet.equipment ?? []) {
    if (!e.equipped) continue;
    if (/^shield$/i.test(e.name.trim()) || ARMOR_WORDS.test(e.name)) out.push(e.name.trim());
  }
  const weapon = sheet.attacks?.[0]?.name;
  if (weapon) out.push(weapon.trim());
  return out.slice(0, 4);
}

/** Words that ask for nudity or sexual content. Matched loosely so common spellings and plurals are caught. */
const NUDITY = /\b(nude|nudes|nudity|naked|nakedness|unclothed|undressed|topless|bottomless|bare[- ]?(chest|chested|breast|breasts|butt|bottom|skin all)|breasts?|boobs?|nipples?|genitals?|genitalia|buttocks|butt[- ]?naked|thong|lingerie|underwear|undies|nsfw|porn|erotic|sexy|seductive|sensual|explicit|lewd|fetish|strip(ped|ping)?|without (any )?(clothes|clothing)|no (clothes|clothing|shirt|top))\b/i;

/** True when text asks for nudity or sexual content. */
export function mentionsNudity(text: string | null | undefined): boolean {
  return NUDITY.test(text ?? "");
}

/** Removes every sentence or clause that asks for nudity, so it never reaches the picture painter. */
function cleanLook(text: string): string {
  return text
    .split(/[.!?;,]\s+/)
    .filter((part) => !NUDITY.test(part))
    .join(", ");
}

/**
 * For the painter only: removes comparisons to creatures ("like an owl's or a cat's", "like a gecko") so the
 * picture shows the described features, not the animals. Not part of the portrait fingerprint, so older
 * portraits are not repainted because of it.
 */
export function withoutCreatureNames(text: string): string {
  const poss = /,?\s*\b(?:like|as|similar to|resembling)\s+(?:an?|the)\s+[A-Za-z-]+(?: [A-Za-z-]+)?(?:'s|s')(?:\s*(?:,|or|and)\s*(?:an?|the)\s+[A-Za-z-]+(?: [A-Za-z-]+)?(?:'s|s'))*/gi;
  const animals = "owl|cat|gecko|armadillo|bat|hawk|eagle|wolf|bear|lion|tiger|snake|viper|cobra|lizard|frog|toad|spider|scorpion|mantis|octopus|squid|fish|shark|pike|otter|badger|elephant|ape|monkey|hare|rabbit|stag|deer|ram|goat|bull|boar|horse|dragon|tortoise|turtle|crocodile|croc|bird|raven|crow|squirrel|rat|mouse|fox|dog|hound|beetle|ant|bee|wasp|moth|bison|rhino|hippo|ox|ibex";
  const bare = new RegExp(`,?\\s*\\b(?:like|as|similar to|resembling)\\s+(?:an?|the)\\s+(?:${animals})\\b`, "gi");
  const adj = new RegExp(`\\b(${animals})(?:ish|like)\\b`, "gi");
  return text.replace(poss, "").replace(bare, "").replace(adj, "").replace(/\s{2,}/g, " ").replace(/\s+([.,;:])/g, "$1").trim();
}

export function lookText(sheet: PlaySheet): string {
  const notes = (sheet.appearanceNotes ?? []).join(" ");
  return cleanLook(`${sheet.appearance ?? ""} ${notes}`.replace(/\s+/g, " ").trim()).slice(0, 900);
}

// Keep this wording positive. Naming forbidden things ("no nudity", "no breasts") makes the painting service's adult-content filter reject the whole prompt.
const SAFE_TAIL = "Wholesome, family-friendly artwork suitable for all ages.";

/** Bumped when the way portraits are framed or painted changes, so every older portrait is painted again. */
export const PORTRAIT_VERSION = "v2";

export function isCurrentPortraitVersion(hash: string | null | undefined): boolean {
  return typeof hash === "string" && hash.startsWith(`${PORTRAIT_VERSION}-`);
}

/** A short fingerprint of everything that shows in the portrait. */
export function portraitHash(sheet: PlaySheet): string {
  const raw = [
    (sheet as SavedSheet).gender,
    sheet.speciesId,
    sheet.speciesOptionId,
    (sheet.hybridTraits ?? []).join(","),
    lookText(sheet),
    visibleGear(sheet).join("|"),
  ].join("~");
  let h = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return `${PORTRAIT_VERSION}-${(h >>> 0).toString(36)}`;
}

/** Limits per UTC day (the same moment Free.ai refreshes its own daily allowance). */
export const MAX_LOOK_CHANGES_PER_DAY = 2;
export const MAX_RECREATES_PER_DAY = 1;
export const REQUEST_MAX_CHARS = 900;

export function utcDay(d: Date = new Date()): string {
  return d.toISOString().slice(0, 10);
}

/** Short, calm backdrops. Each character keeps ONE of these for every portrait, so repaints do not change the setting. */
const BACKGROUNDS = [
  "a softly lit dark stone wall",
  "a misty dark forest at dusk",
  "a dim candlelit stone hall",
  "a stormy dusk sky over distant hills",
  "a dark rocky cave wall with faint glowing embers",
  "a dark charcoal backdrop with faint warm firelight",
  "a quiet moonlit courtyard in shadow",
  "a dark wooden tavern wall with warm lantern glow",
];

/** The character's fixed portrait background: set on the sheet when known, otherwise chosen steadily from the adventure's id. */
export function portraitBackground(sheet: PlaySheet, campaignId?: string): string {
  const custom = (sheet as { portraitBackground?: unknown }).portraitBackground;
  if (typeof custom === "string" && custom.trim()) return custom.trim().slice(0, 120);
  const key = campaignId || sheet.name || "x";
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return BACKGROUNDS[(h >>> 0) % BACKGROUNDS.length];
}

export function portraitPrompt(sheet: PlaySheet, requestedChanges?: string, campaignId?: string): string {
  const backdrop = portraitBackground(sheet, campaignId);
  const paintLook = withoutCreatureNames(lookText(sheet));
  if (sheet.dragon) {
    const dr = sheet.dragon;
    const age = AGES[dr.age].name.toLowerCase();
    return [
      `Digital art fantasy portrait of ${/^[aeiou]/.test(age) ? "an" : "a"} ${age} ${dr.color} dragon, painterly style, soft dramatic lighting, The background is ${backdrop}, the same backdrop every time. Show the whole upper body, head, neck, wings and claws, facing the viewer. ${AGES[dr.age].size} size.`,
      paintLook ? `Appearance: ${paintLook}` : "",
      requestedChanges && !mentionsNudity(requestedChanges) ? `Requested changes: ${withoutCreatureNames(requestedChanges.replace(/\s+/g, " ").trim().slice(0, REQUEST_MAX_CHARS))}.` : "",
      "No people, no text, no watermark.",
      SAFE_TAIL,
    ]
      .filter(Boolean)
      .join(" ")
      .slice(0, 1800);
  }
  const gender = ((sheet as SavedSheet).gender ?? "").toLowerCase();
  const isHybrid = sheet.speciesId === "hybrid";
  const species = isHybrid
    ? ""
    : speciesLabel(sheet.speciesId, sheet.speciesOptionId) || SPECIES[sheet.speciesId]?.name || "humanoid";
  const cls = CLASSES[sheet.classId]?.name ?? "adventurer";
  // Not part of the fingerprint, so older portraits are not repainted: an unarmed strike is not an item to paint.
  const gear = visibleGear(sheet).filter((g) => !/unarmed/i.test(g));
  const article = (w: string) => (/^[aeiou]/i.test(w) ? "an" : "a");
  const subject = isHybrid ? "monstrous hybrid humanoid made of several different creatures" : species;
  const who = `${gender ? gender + " " : ""}${subject}`;
  const parts = [
    // The player's own description comes first, because the painter pays most attention to the start of the prompt.
    paintLook ? `Appearance: ${paintLook}` : "",
    requestedChanges && !mentionsNudity(requestedChanges) ? `Requested changes: ${withoutCreatureNames(requestedChanges.replace(/\s+/g, " ").trim().slice(0, REQUEST_MAX_CHARS))}.` : "",
    `The character is ${article(who)} ${who}, ${article(cls)} ${cls.toLowerCase()}.`,
    gear.length > 0 ? `Wearing and carrying: ${gear.join(", ")}.` : "",
    "Digital art fantasy character portrait, painterly style, soft dramatic lighting. " + "The background is " + backdrop + ", the same backdrop every time" + ". WIDE WAIST-UP FRAMING: a three-quarter body shot from the head down to the belt and hips, showing the upper body, both shoulders, the arms and the hands at the waist, with the head taking up only the top fifth of the picture. Do not crop at the shoulders and do not make a close-up of the face. Facing the viewer.",
    "No text, no watermark.",
    SAFE_TAIL,
  ];
  return parts.filter(Boolean).join(" ").slice(0, 1800);
}
