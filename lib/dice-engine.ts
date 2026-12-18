/**
 * lib/dice-engine.ts
 *
 * Shared by the solo DM and party play: the hidden pre-rolled dice pool, the dice tool,
 * how rolls are shown inside narration, and the character_changes report schema.
 */
import type Anthropic from "@anthropic-ai/sdk";
import { randomInt } from "node:crypto";

/** The dice tool the AI can call. */
export const ROLL_DICE_TOOL: Anthropic.Tool = {
    name: "roll_dice",
    description:
      "Roll dice for the game. Fallback only: take dice from the hidden dice pool in the player message first, and use this tool only when the pool has run out of the die you need. Never invent roll results.",
    input_schema: {
      type: "object",
      properties: {
        notation: {
          type: "string",
          description: "Dice notation such as 1d20+5, 2d6+3, or 1d8. One kind of die per roll.",
        },
        mode: {
          type: "string",
          enum: ["normal", "advantage", "disadvantage"],
          description: "Only applies to a single d20 roll.",
        },
        reason: {
          type: "string",
          description: "What the roll is for, written as it should be shown, such as Persuasion Check or Longsword Attack.",
        },
        modifiers: {
          type: "array",
          description:
            "The bonuses and penalties added to the roll, one entry per source, for example [{source:'CHA',value:2},{source:'Ring',value:1},{source:'Prof',value:2}]. Use the ability short name (STR, DEX, CON, INT, WIS, CHA), Prof for Proficiency Bonus, and short names for items, feats, or spells. When you give modifiers, write plain dice in notation (such as 1d20) and the game adds them up.",
          items: {
            type: "object",
            properties: {
              source: { type: "string" },
              value: { type: "integer" },
            },
            required: ["source", "value"],
          },
        },
      },
      required: ["notation", "reason"],
    },
  };

/** What changed for one character this turn (same shape the solo DM reports). */
export const CHARACTER_CHANGES_SCHEMA = {
          type: "object",
          properties: {
            hit_point_change: { type: "integer" },
            exhaustion_change: { type: "integer", description: "Levels of exhaustion gained (+) or removed (-) this turn, for causes other than the sleep save (starvation, extreme cold, a hoard rest). One or two at most." },
            sleep_save: { type: "string", enum: ["passed", "failed"], description: "Only when the game state says SLEEP SAVE DUE: the result of the Constitution save you rolled." },
            xp_gained: { type: "integer", description: "Experience Points earned this turn." },
            conditions_added: { type: "array", items: { type: "string" } },
            conditions_removed: { type: "array", items: { type: "string" } },
            loadouts: {
              type: "object",
              description: "Up to 3 named sets of carried gear, for quick switching (for example Explore: lantern and compass; Ranged: bow; Melee: two swords). Define a set once; switch with one action instead of many equip changes.",
              properties: {
                define: {
                  type: "array",
                  items: { type: "object", properties: { name: { type: "string" }, items: { type: "array", items: { type: "string" } } }, required: ["name", "items"] },
                },
                switch_to: { type: "string", description: "Name of the set the character now uses. The game equips its items and unequips the other sets' items." },
              },
            },
            coin_changes: {
              type: "object",
              properties: {
                cp: { type: "integer" },
                sp: { type: "integer" },
                ep: { type: "integer" },
                gp: { type: "integer" },
                pp: { type: "integer" },
              },
            },
            equipment_changes: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  action: { type: "string", enum: ["add", "remove", "equip", "unequip", "store", "take_out", "update"] },
                  name: { type: "string" },
                  quantity: { type: "integer" },
                  weight_lb: { type: "number", description: "Weight of ONE in pounds, from the SRD equipment tables. Give it for every new item that is not an ordinary SRD item the game already knows." },
                  category: { type: "string", enum: ["Weapon", "Armor", "Jewelry", "Clothing", "Food", "Potion", "Scroll", "Tool", "Container", "Gear", "Quest Item", "Other"], description: "What kind of item this is. Use Quest Item for something essential to a current quest, and Other for anything that fits no other category (valuables, curiosities, trade goods). Give it for every new item." },
                  rarity: { type: "string", enum: ["Common", "Uncommon", "Rare", "Very Rare", "Legendary", "Unique"], description: "Rarity: Common for ordinary gear, then Uncommon, Rare, Very Rare, Legendary, and Unique for a one-of-a-kind, amazing item." },
                  details: { type: "string", description: "For a magic or special item: what it does in a short line (damage dice and type, bonuses, abilities, charges, modifiers). Give it for every magic item you add. Use action update to add it to an item already carried." },
                  stored_in: { type: "string", description: "Name of the Bag of Holding (or similar container) the item is kept in. Use with add or store." },
                  capacity_lb: { type: "number", description: "Extra weight in pounds the party can carry because of this item (a cart, wagon, or pack animal the SRD does not already list)." },
                  slot: { type: "string" },
                  notes: { type: "string" },
                },
                required: ["action", "name"],
              },
            },
            spell_slots_used: {
              type: "array",
              description:
                "Spell slots spent this turn: one entry per slot, with the slot level used and count 1. Use a negative count to give a slot back. Cantrips use none.",
              items: {
                type: "object",
                properties: { level: { type: "integer" }, count: { type: "integer" } },
                required: ["level", "count"],
              },
            },
            resources_used: {
              type: "array",
              description:
                "Class resources used this turn (Rage, Channel Divinity, Second Wind, Focus Points, Lay on Hands HP, and so on). Use the exact name from the CLASS AND SPECIES RESOURCES line. Use a negative count to give some back.",
              items: {
                type: "object",
                properties: { name: { type: "string" }, count: { type: "integer" } },
                required: ["name", "count"],
              },
            },
            hit_dice_spent: {
              type: "integer",
              description: "Hit Dice the character spent during a Short Rest this turn.",
            },
            rest_taken: {
              type: "string",
              enum: ["short", "long"],
              description:
                "Set when the character FINISHES a rest this turn. The game then restores spell slots, resources, and (for a long rest) hit points and Hit Dice. Do not also report those yourself.",
            },
            armor_class: { type: "integer" },
            shield_equipped: { type: "boolean" },
            appearance_changes: { type: "array", items: { type: "string" } },
          },
        } as const;

/* ------------------------------------------------------------------ */
/* Pre-rolled dice                                                     */
/* ------------------------------------------------------------------ */

/** Start of the hidden block of dice added to the player's message each turn. */
export const POOL_MARKER = "[HIDDEN DICE POOL";

export type DicePool = Record<number, number[]>;
export const POOL_SIDES = [20, 4, 6, 8, 10, 12, 100];

/** Rolls a batch of dice before the AI is called, so it does not have to stop and ask for each roll. */
export function buildPool(partySize: number, combat: boolean): DicePool {
  const counts: Record<number, number> = combat
    ? { 20: 14 + 5 * Math.min(Math.max(partySize, 1), 6), 4: 6, 6: 14, 8: 10, 10: 8, 12: 8, 100: 2 }
    : { 20: 6, 4: 3, 6: 4, 8: 3, 10: 3, 12: 3, 100: 1 };
  const pool: DicePool = {};
  for (const sides of POOL_SIDES) {
    pool[sides] = Array.from({ length: counts[sides] }, () => randomInt(1, sides + 1));
  }
  return pool;
}

/** The pool as the AI sees it (never shown to the player). */
export function poolText(pool: DicePool): string {
  const lines = POOL_SIDES.map(
    (sides) => `d${sides}: ${pool[sides].map((v, i) => `${i + 1}=${v}`).join(" ")}`,
  );
  return `${POOL_MARKER} for this turn. Never quote or mention it to the player. Use each numbered die at most once.]\n${lines.join("\n")}`;
}

/** Angles for the flourish before an attack. A few are picked at random each fight turn so the wording does not repeat. */
export const FLOURISH_SEEDS = [
  "a predator's movement", "a sound the weapon or body makes", "a held breath or a word muttered", "the character's temper",
  "speed, nearly too fast to follow", "weight and momentum", "a memory of training", "a small animal's quickness",
  "the weather or light", "the ground underfoot", "stillness before the strike", "a snarl or a laugh",
  "a dancer's footwork", "a craftsman's care", "reckless abandon", "cold calm",
  "the weapon's own character", "a prayer or curse", "a heartbeat", "wind or breath through the teeth",
  "a snake or a bird of prey", "a bull's rush", "a mason or a smith at work", "a gambler's throw",
  "silence", "a flash of metal or bone", "a stumble turned into a lunge", "dust or ash kicked up",
  "a sideways step", "a pivot on the heel", "a shout swallowed", "a rope snapping taut",
  "water or ice", "a drumbeat", "something the character cares about", "a feint that is not quite a feint",
  "a low crouch", "a leap", "fury held in check", "a grin",
  "an old scar aching", "the slow turn of a wheel", "a lightning flash", "the crack of a whip",
  "a sprint's last stride", "shoulders rolling", "fingers tightening on the grip", "a step that eats the distance",
];

export function flourishSeedText(): string {
  const picks = new Set<string>();
  while (picks.size < 5) picks.add(FLOURISH_SEEDS[randomInt(0, FLOURISH_SEEDS.length)]);
  return `[STYLE SEEDS for this turn's attack flourishes. Never quote them: ${[...picks].join(" | ")}]`;
}

/** True when the turn looks like it may involve a fight, so a bigger pool is rolled. */
export function looksLikeCombat(...texts: string[]): boolean {
  const text = texts.join(" ").slice(-2500);
  return /\b(attack|fight|battle|combat|initiative|ambush|strike|swing|shoot|slash|stab|duel|enemy|enemies|foe|foes|round|bandit|goblin|orc|wolf|monster|raid|skeleton|zombie|bugbear|kobold|spider|cultist|undead|draw (?:my|your|his|her) (?:sword|bow|weapon)|cast)/i.test(
    text,
  );
}

/** Marks where a roll starts and ends inside stored narration, so the page can style it. */
export const ROLL_OPEN = "\u27E6";
export const ROLL_CLOSE = "\u27E7";

export interface RollOutcome {
  /** What the AI is told (it needs the numbers to narrate the result). */
  summary: string;
  /** What the player sees inside the narration, such as 4/20+4=8. Null if the roll was invalid. */
  inline: string | null;
}

/** Rolls dice with real randomness. */
export function rollDice(input: unknown, token: string): RollOutcome {
  const obj = typeof input === "object" && input !== null ? (input as Record<string, unknown>) : {};
  const notation = typeof obj.notation === "string" ? obj.notation.replace(/\s+/g, "").toLowerCase() : "";
  const mode = obj.mode === "advantage" || obj.mode === "disadvantage" ? obj.mode : "normal";
  const reason = typeof obj.reason === "string" ? obj.reason.slice(0, 120) : "";

  const match = /^(\d{1,2})d(\d{1,3})([+-]\d{1,3})?$/.exec(notation);
  if (!match) {
    return { summary: `Invalid dice notation "${notation}". Use a form like 1d20+5.`, inline: null };
  }

  const count = Number(match[1]);
  const sides = Number(match[2]);
  const parts = Array.isArray(obj.modifiers)
    ? (obj.modifiers as unknown[])
        .map((m) => {
          const o = typeof m === "object" && m !== null ? (m as Record<string, unknown>) : {};
          const value = typeof o.value === "number" && Number.isFinite(o.value) ? Math.trunc(o.value) : 0;
          const source = typeof o.source === "string" ? o.source.replace(/[\u27E6\u27E7]/g, "").slice(0, 24) : "";
          return { source, value };
        })
        .filter((m) => m.value !== 0)
        .slice(0, 8)
    : [];
  const modifier = parts.length > 0 ? parts.reduce((t, m) => t + m.value, 0) : match[3] ? Number(match[3]) : 0;
  // Shown as "+2 (CHA)+1 (Ring)-1 (Fatigue)"; falls back to a plain "+3" when no sources were given
  const partsText =
    parts.length > 0
      ? parts.map((m) => `${m.value > 0 ? "+" : "-"}${Math.abs(m.value)}${m.source ? ` (${m.source})` : ""}`).join("")
      : "";
  if (count < 1 || count > 20 || sides < 2 || sides > 100) {
    return { summary: "Dice out of range.", inline: null };
  }

  const modText = modifier === 0 ? "" : modifier > 0 ? `+${modifier}` : `${modifier}`;
  const shownMod = partsText || modText;
  const label = reason || notation;
  const instruction = `Write ${token} in your narration right after the sentence describing the attempt, then narrate the outcome to match this result.`;

  // One d20 with advantage or disadvantage
  if (mode !== "normal" && count === 1 && sides === 20) {
    const a = randomInt(1, 21);
    const b = randomInt(1, 21);
    const kept = mode === "advantage" ? Math.max(a, b) : Math.min(a, b);
    const total = kept + modifier;
    return {
      summary: `${token} ${label}: d20 with ${mode}, rolled ${a} and ${b}, kept ${kept}${modText} = ${total}. ${instruction}`,
      inline: `${ROLL_OPEN}${label}: ${kept}/20${shownMod}${shownMod ? `=${total}` : ""} (${mode}: ${a}/20, ${b}/20)${ROLL_CLOSE}`,
    };
  }

  const dice = Array.from({ length: count }, () => randomInt(1, sides + 1));
  const sum = dice.reduce((x, y) => x + y, 0);
  const total = sum + modifier;

  // Single die reads like 14+2 (STR)+2 (Prof)=18; several dice read like (3+5)+3 (STR)=11
  // Each die is shown out of its sides (for example 5/20), so every roll can be checked
  const shown = count === 1 ? `${dice[0]}/${sides}` : `(${dice.map((d) => `${d}/${sides}`).join("+")})`;
  return {
    summary: `${token} ${label}: ${count}d${sides}${modText} = [${dice.join(", ")}]${modText} = ${total}. ${instruction}`,
    inline: `${ROLL_OPEN}${label}: ${shown}${shownMod}${shownMod || count > 1 ? `=${total}` : ""}${ROLL_CLOSE}`,
  };
}

/** Turns the AI's pool-roll token into the roll the player sees, using the real dice and adding the total itself. */
export function renderPoolRoll(label: string, diceSpec: string, modSpec: string, pool: DicePool, taken: Record<number, Set<number>>): string {
  const spec = /^d(\d{1,3})\s*:\s*([\d,\s]+?)(?:\s+(adv|dis|advantage|disadvantage))?\s*$/i.exec(diceSpec.trim());
  const cleanLabel = label.replace(/[⟦⟧|]/g, "").trim().slice(0, 120) || "Roll";
  if (!spec) return "";
  const sides = Number(spec[1]);
  const list = pool[sides];
  const wanted = spec[2]
    .split(",")
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isInteger(n))
    .slice(0, 20);
  if (!list || wanted.length === 0) return "";
  const used = (taken[sides] ??= new Set<number>());

  // Each die comes from the pool. If the AI named one that is already used or missing, take the next free one instead.
  const dice = wanted.map((n) => {
    let idx = n - 1;
    if (idx < 0 || idx >= list.length || used.has(idx)) idx = list.findIndex((_v, k) => !used.has(k));
    if (idx < 0) return randomInt(1, sides + 1);
    used.add(idx);
    return list[idx];
  });

  const parts = modSpec
    .split(",")
    .map((m) => /^\s*([^+-]*?)\s*([+-])\s*(\d{1,3})\s*$/.exec(m))
    .filter((m): m is RegExpExecArray => Boolean(m))
    .map((m) => ({ source: m[1].replace(/[⟦⟧]/g, "").slice(0, 24), value: (m[2] === "-" ? -1 : 1) * Number(m[3]) }))
    .filter((m) => m.value !== 0)
    .slice(0, 8);
  const modifier = parts.reduce((t, m) => t + m.value, 0);
  const shownMod = parts.map((m) => `${m.value > 0 ? "+" : "-"}${Math.abs(m.value)}${m.source ? ` (${m.source})` : ""}`).join("");

  const mode = spec[3]?.toLowerCase().startsWith("adv") ? "advantage" : spec[3] ? "disadvantage" : "normal";
  if (mode !== "normal" && sides === 20 && dice.length >= 2) {
    const [a, b] = dice;
    const kept = mode === "advantage" ? Math.max(a, b) : Math.min(a, b);
    const total = kept + modifier;
    return `${ROLL_OPEN}${cleanLabel}: ${kept}/20${shownMod}${shownMod ? `=${total}` : ""} (${mode}: ${a}/20, ${b}/20)${ROLL_CLOSE}`;
  }
  const total = dice.reduce((x, y) => x + y, 0) + modifier;
  const shown = dice.length === 1 ? `${dice[0]}/${sides}` : `(${dice.map((d) => `${d}/${sides}`).join("+")})`;
  return `${ROLL_OPEN}${cleanLabel}: ${shown}${shownMod}${shownMod || dice.length > 1 ? `=${total}` : ""}${ROLL_CLOSE}`;
}

/** Swaps roll tokens in the narration for the real rolls, and returns the rolls that were never used. */
export function insertRolls(narration: string, rolls: string[], pool: DicePool): { text: string; unused: string[] } {
  const used = new Set<number>();
  const taken: Record<number, Set<number>> = {};
  // Pool rolls: {{r|Label|d20:3|STR+3,Prof+2}}
  const withPool = narration.replace(/\{\{\s*r\s*\|([^|}]*)\|([^|}]*)(?:\|([^}]*))?\}\}/gi, (_m, label: string, dice: string, mods?: string) =>
    renderPoolRoll(label, dice, mods ?? "", pool, taken),
  );
  // Rolls made with the dice tool: {{roll:N}}
  const withTool = withPool.replace(/\{\{\s*roll:(\d+)\s*\}\}/gi, (_m, n: string) => {
    const index = Number(n) - 1;
    if (index >= 0 && index < rolls.length) {
      used.add(index);
      return rolls[index];
    }
    return "";
  });
  // Never show a broken token to the player.
  const text = withTool.replace(/\{\{[^}]*\}\}/g, "");
  return { text, unused: rolls.filter((_r, i) => !used.has(i)) };
}

