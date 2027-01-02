/**
 * app/api/dm/route.ts
 *
 * One turn of the game: takes the player's message, asks the AI Dungeon Master
 * to respond (it can roll dice), saves the story and the updated campaign state.
 */

import { skillCheckXp, auditSkillChecksReported } from "@/lib/check-xp";
import { auditAttacks, auditPointOfView, auditRollOrder, auditRollTalk, auditRoundOrder, auditLootRecorded, auditLootItemsRecorded, auditFoeCounts, auditRageRecorded, auditInitiativeRolled, auditDuplicateDamage, auditCheckModifiers, auditXpRecorded, auditPurchaseRecorded, auditSaveOutcome, auditSpellSlotSpent } from "@/lib/attack-audit";
import { callCostCents, costLine, stripCostLine, sumCostLines } from "@/lib/cost";
import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@supabase/supabase-js";
import { chargeTokens, readStatus } from "@/lib/token-server";
import { TOKENS_PER_TURN, tokensEnforced, trialRunning } from "@/lib/tokens";
import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import { applyTurn } from "@/lib/dm-state";
import { buildSystemBlocks, buildStateText, STATE_MARKER } from "@/lib/dm-prompt";
import type { Campaign, CampaignMessage, UndoSnapshot } from "@/lib/campaign";
import { fingerprint, makeSnapshot } from "@/lib/undo";
import { judgeRedo, MAX_REDO_CHECKS } from "@/lib/redo-check";

export const runtime = "nodejs";
export const maxDuration = 150;

const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";
// Thinking depth for the DM. High by default (the original behavior); set DM_EFFORT to low or medium to change it. A cut-off reply is retried at low.
// A deep-thinking attempt is stopped and redone at low thinking after this many seconds, or this much thinking text (about 5,000 tokens).
const DEEP_MAX_SECONDS = 60;
const DEEP_MAX_THINKING_CHARS = 20000;
const DM_EFFORT = ["low", "medium", "high"].includes(process.env.DM_EFFORT ?? "") ? (process.env.DM_EFFORT as string) : "high";
// A normal turn is one short action; out-of-character questions (starting with OOC:) may be longer.
const MAX_MESSAGE_LENGTH = 400;
const MAX_OOC_MESSAGE_LENGTH = 1500;
const HISTORY_LIMIT = 14; // most recent stored messages sent to the AI until the DM has written its first recap
const HISTORY_KEEP_MIN = 6; // with a recap: always send at least this many recent messages...
const HISTORY_CHUNK = 6; // ...and drop older ones in blocks of this size, so the sent history stays identical for several turns (and stays cached)
const MAX_STEPS = 10; // dice rolls plus the final report
const DAILY_PLAYER_MESSAGE_CAP = 300;

/* ------------------------------------------------------------------ */
/* Tools the AI can use                                                */
/* ------------------------------------------------------------------ */

const noteItem = {
  type: "object" as const,
  properties: {
    name: { type: "string" },
    details: { type: "string" },
  },
  required: ["name", "details"],
};

/** Marks the end of the conversation so far as cacheable; later steps in the same turn re-read it cheaply. */
function withMessageCache(messages: Anthropic.MessageParam[]): Anthropic.MessageParam[] {
  const out = [...messages];
  const last = out[out.length - 1];
  if (!last || last.role !== "user") return out;
  const blocks: Anthropic.ContentBlockParam[] =
    typeof last.content === "string" ? [{ type: "text", text: last.content }] : [...last.content];
  let i = blocks.length - 1;
  // The hidden dice pool changes every turn, so the cache breakpoint goes on the block before it
  // (and the game state block, which also changes every turn)
  while (i > 0) {
    const b = blocks[i] as { type: string; text?: string };
    if (b.type === "text" && (b.text?.startsWith(POOL_MARKER) || b.text?.startsWith(STATE_MARKER))) i -= 1;
    else break;
  }
  blocks[i] = { ...blocks[i], cache_control: { type: "ephemeral", ttl: "1h" } } as Anthropic.ContentBlockParam;
  out[out.length - 1] = { ...last, content: blocks };
  return out;
}

const TOOLS: Anthropic.Tool[] = [
  {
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
  },
  {
    name: "report_turn",
    description:
      "Report the result of this turn. Call this exactly once, last, after any dice rolls. It sends your narration to the player and records what changed.",
    input_schema: {
      type: "object",
      properties: {
        round_order: {
          type: "array",
          description:
            "Fill this FIRST whenever Initiative is rolled or a combat round is played: one entry per combatant (the player, every ally, every enemy group) in turn order, highest Initiative first. action = what that combatant does this round; for the player's allies it must carry out exactly what the player told them to do. Narrate the round in this same order, skipping nobody.",
          items: {
            type: "object",
            properties: {
              name: { type: "string", description: 'The combatant\'s name, or "You" for the player.' },
              initiative: { type: "integer" },
              action: { type: "string" },
            },
            required: ["name", "initiative", "action"],
          },
        },
        attack_log: {
          type: "array",
          description:
            "Fill this right after round_order and BEFORE you write the narration: one entry per attack roll made by anyone this turn (the player, allies and enemies). Decide hit or miss here, from the numbers, then narrate exactly what this log says. die = the d20 face value you used, total = die plus modifiers, target_ac = the target's Armor Class (an enemy's from the FOES IN THIS FIGHT list, the player's or an ally's from the sheet). hit is true only when die is 20, or die is not 1 and total is equal to or higher than target_ac. A miss has no damage roll and no Sneak Attack.",
          items: {
            type: "object",
            properties: {
              attacker: { type: "string" },
              target: { type: "string" },
              die: { type: "integer" },
              total: { type: "integer" },
              target_ac: { type: "integer" },
              hit: { type: "boolean" },
            },
            required: ["attacker", "target", "die", "total", "target_ac", "hit"],
          },
        },
        narration: { type: "string", description: "Your narration and reply to the player." },
        corrected_dm_error: {
          type: "boolean",
          description:
            "TRUE only when the player's message points out a real mistake YOU made in an earlier turn (a broken SRD rule, wrong numbers, an item or fact that contradicts the sheet, the notes or the story so far, a missed record) and this turn admits and fixes it. FALSE when no real mistake was made, when the player only dislikes a result or a roll, when they just ask a rules question, or when the message also takes a new in-story action beyond the fix. A true value is checked by a referee.",
        },
        current_scene: { type: "string", description: "Short label for the current scene (under 12 words)." },
        fight_foes: { ...{ type: "array", items: { type: "object", properties: { name: { type: "string" }, xp: { type: "integer", description: "XP value of ONE such foe, from its SRD stat block or the CR table." }, ac: { type: "integer", description: "Armor Class of ONE such foe, from its SRD stat block (adjusted only for armor or a shield the story shows). It stays the same all fight." }, count: { type: "integer" }, carries: { type: "string", description: "EVERYTHING ONE such foe carries and wears, decided now and kept for the whole story: weapons and ammunition with exact numbers, armor, shield, clothes (cloak, boots, gloves), coins in gp/sp/cp, pouch and pocket items, and any hidden item or intel (a letter, a key, a tally, a cup). Keep it short, as a comma list. Bodies are searched from this list, so nothing may be added or dropped later." } }, required: ["name", "xp", "ac"] } }, description: "HIDDEN FIGHT LEDGER. Report every enemy the moment it enters a fight (all of them when the fight starts, and each reinforcement when it arrives), with the XP and the Armor Class of one such foe and how many. Report each foe only once. The game keeps the Armor Class list and shows it to you every turn." },
        fight_foes_remove: { ...{ type: "array", items: { type: "object", properties: { name: { type: "string" }, xp: { type: "integer", description: "XP value of ONE such foe, from its SRD stat block or the CR table." }, count: { type: "integer" } }, required: ["name", "xp"] } }, description: "Foes registered earlier that left the fight alive and will come back later (fled, escaped), or that turned out not to be enemies. Their XP is taken off the ledger." },
        mastery_marks: { type: "array", description: "Weapon mastery effects your characters or the foes just put on a creature THIS turn: one entry per hit (or miss for Graze) that left a lingering effect. Vex (an attacker's hit: its next attack against that creature has Advantage), Sap (the creature has Disadvantage on its next attack), Slow (its Speed is cut by 10), Topple (it was knocked Prone). The game remembers them and shows them back to you next turn.", items: { type: "object", properties: { foe: { type: "string", description: "The creature the effect is on, named the same way as in fight_foes." }, effect: { type: "string", enum: ["vex", "sap", "slow", "topple"] }, by: { type: "string", description: "Name of the attacker who applied it." } }, required: ["foe", "effect", "by"] } },
        mastery_used: { type: "array", description: "Mastery effects that were USED UP or ENDED this turn (for example the Advantage from Vex was spent on the next attack, or the foe took its attacked turn after Sap).", items: { type: "object", properties: { foe: { type: "string" }, effect: { type: "string", enum: ["vex", "sap", "slow", "topple"] } }, required: ["foe", "effect"] } },
        fight_foe_status: { type: "array", description: "FOE STATUS LEDGER. Report in the SAME turn each time foes registered in fight_foes are killed, flee, or are captured: one entry per kind of foe, with the status (dead, fled or captured), how many, and where it happened (a few words, such as the culvert mouth or the north gate). Dead foes stay where they fell and their position never changes; the game then knows exactly which bodies lie where and which foes are still alive. When the fight ends, make sure every foe that died has been reported dead and every foe that ran off or was taken has been reported fled or captured.", items: { type: "object", properties: { name: { type: "string", description: "The foe's name exactly as in fight_foes." }, status: { type: "string", enum: ["dead", "fled", "captured"] }, count: { type: "integer" }, where: { type: "string" } }, required: ["name", "status"] } },
        skill_check_dcs: { type: "array", items: { type: "object", properties: { check: { type: "string", description: "The exact label of the roll token, for example Stealth Check (Alastur)." }, dc: { type: "integer", description: "The DC you fixed before the roll." }, obstacle: { type: "string", description: "A few words naming what stands in the way (the same words for every roll against the same obstacle)." } }, required: ["check", "dc"] }, description: "Every skill or ability CHECK (never a saving throw, attack or initiative) the player or a party member rolled this turn: the roll label, the DC and the obstacle. The game compares the rolled total to the DC and pays the experience itself, so never put skill-check XP in xp_gained." },
        fight_resolved: { type: "boolean", description: "TRUE in the turn the last enemy of the fight is defeated, driven off, captured or surrenders. The game then adds up the ledger and pays the party's share itself." },
        trap_changes: {
          type: "object",
          description:
            "Snares, iron hunting traps and fish traps the player sets out for FOOD (see the TRAPLINE rule). Traps meant for people go in base_changes.defense instead. The game keeps the list, takes the traps out of the pack, rolls the catches itself and moves the food.",
          properties: {
            set: {
              type: "array",
              description: "Traps the player sets out this turn.",
              items: {
                type: "object",
                properties: {
                  kind: { type: "string", enum: ["snare", "iron", "fish"] },
                  count: { type: "integer" },
                  where: { type: "string", description: "Optional. Leave out; locations are not tracked." },
                  made_on_the_spot: { type: "boolean", description: "True only for snares the player just made from rope and wire, so none leave the pack." },
                },
                required: ["kind", "count"],
              },
            },
            pick_up: {
              type: "array",
              description: "Traps the player takes back up. They return to the pack.",
              items: {
                type: "object",
                properties: { kind: { type: "string", enum: ["snare", "iron", "fish"] }, count: { type: "integer" }, where: { type: "string" } },
                required: ["kind", "count"],
              },
            },
            collect: { type: "string", enum: ["player", "members"], description: "In the turn the traps are checked and emptied: \"player\" when the player checks them (the catches go in their pack), \"members\" when people of their organization check them (the catches go to the camp inventory, or the hoard for a dragon). The traps stay set." },
          },
        },
        domain_changes: {
          type: "object",
          description:
            "Groups the player runs (see the ORGANIZATIONS rule). The game keeps the numbers and does the weekly math.",
          properties: {
            create: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  kind: { type: "string", enum: ["guild", "farm", "smithy", "army", "workshop", "court", "temple", "other"] },
                  members: { type: "integer" },
                  task: { type: "string" },
                  resources: { type: "string" },
                  income_gp_30: { type: "number" },
                  upkeep_gp_30: { type: "number" },
                  loyalty: { type: "integer" },
                  secrets: { type: "string" },
                },
                required: ["name", "kind", "members"],
              },
            },
            update: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  ref: { type: "string", description: "The group's id (such as o1) or name." },
                  task: { type: "string" },
                  resources: { type: "string" },
                  members_change: { type: "integer" },
                  income_gp_30: { type: "number" },
                  upkeep_gp_30: { type: "number" },
                  loyalty_change: { type: "integer" },
                  secrets: { type: "string" },
                },
                required: ["ref"],
              },
            },
            collect: { type: "array", items: { type: "string" }, description: "Ids or names of groups whose treasury the player collects." },
            reveal_finances: { type: "array", items: { type: "string" }, description: "Ids or names of groups whose finances a steward just told the player." },
            remove: { type: "array", items: { type: "string" } },
          },
        },
        dragon_changes: {
          type: "object",
          description:
            "True Dragon heroes only (see the HOARD LEDGER and BRUMATION rules). The game keeps the numbers.",
          properties: {
            hoard: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  action: { type: "string", enum: ["add", "update", "remove"] },
                  name: { type: "string" },
                  value_gp: { type: "number", description: "Value in gold pieces (add only, set once)." },
                  where: { type: "string", description: "main, carried, or the name of a cache." },
                  status: { type: "string", enum: ["in hoard", "attuned", "stolen", "recovered"] },
                  magic_permanent: { type: "boolean" },
                  note: { type: "string" },
                },
                required: ["action", "name"],
              },
            },
            lair: { type: "string", enum: ["entered", "left"], description: "The turn the dragon arrives inside its main lair ('entered') or sets out from it ('left'). The game then moves items the player marked for the hoard in, and items marked Take out. Never list those items yourself." },
            deposit: { type: "array", items: { type: "string" }, description: "Names of carried items the player tells you to put into the hoard right now, while the dragon is in its lair. The game moves them in; never list them in equipment_changes." },
            deposit_gold: { type: "integer", description: "Gold pieces the player tells you to put into the hoard right now, while the dragon is in its lair." },
            deposit_coins: { type: "object", description: "Coins of any kind the player tells you to put into the hoard right now, while the dragon is in its lair (copper, silver, electrum, gold and platinum all count). Use this instead of deposit_gold when the player names any coin besides gold.", properties: { cp: { type: "integer" }, sp: { type: "integer" }, ep: { type: "integer" }, gp: { type: "integer" }, pp: { type: "integer" } } },
            layout: { type: "string", description: "The main lair's full layout text, rewritten whenever something is dug, built, changed, damaged or first described (1 to 3 short sentences, under 400 characters: chambers, entrances, defenses, where the hoard lies). Replaces the old text." },
            merchants_killed: { type: "integer", description: "Merchants the dragon killed or ate this turn (1 per merchant). Report once, the turn it happens." },
            brumated_days: { type: "integer", description: "Days the dragon slept this turn (heals it fully)." },
          },
        },
        difficulty_change: {
          type: "string",
          enum: ["increase", "decrease"],
          description: "Only when the player asks, out of character, to make the game harder or easier: one step per request.",
        },
        story_recap: {
          type: "string",
          description:
            "Your private memory of the story so far, rewritten every turn (never shown to the player). Terse fragments, no prose, under 150 words. See the STORY RECAP rule.",
        },
        time_passed_minutes: {
          type: "integer",
          description:
            "How many minutes of story time really passed during this turn, realistically (see the TIME rule). 0 or leave out when it was seconds. The game adds minutes up across turns and moves the calendar itself. Use this instead of time_passed_periods.",
        },
        time_passed_periods: {
          type: "integer",
          description:
            "How much in-game time passed during this turn, in four-hour blocks (six to a day: morning, afternoon, evening, dusk, midnight, pre-dawn). 0 for most turns; 1 for about four hours; 2 for about eight hours (such as a long rest); 3 for half a day; 6 for a full day. A long rest for a character with the Trance trait (Elf) takes only 4 hours, so use 1. Leave out or use 0 if little time passed.",
        },
        main_threat_resolved: {
          type: "string",
          enum: ["minor", "moderate", "major", "epic"],
          description:
            "Set ONLY on the turn the central storyline threat (the enemy or crisis driving the campaign) has truly been overcome. The value is how big that threat was. Never set it for small side quests.",
        },
        party_changes: {
          type: "object",
          description:
            "Use when someone joins or leaves the player's travelling party, when a party ally's gear changes, and (hp) every time a party ally takes damage or is healed. The game builds a full character sheet for each recruit. Do not invent stats yourself.",
          properties: {
            recruit: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  species: { type: "string", description: "SRD species id, lowercase (for example human, elf, dwarf, halfling, gnome, orc, goliath, dragonborn, tiefling)." },
                  class: { type: "string", description: "SRD class id, lowercase (barbarian, bard, cleric, druid, fighter, monk, paladin, ranger, rogue, sorcerer, warlock, wizard)." },
                  class_choices: { type: "array", items: { type: "string" }, description: "Two SRD class ids the player may choose between for this recruit, the first being the same as class: a fighter type (fighter or barbarian), a magic user (two of wizard, sorcerer, warlock, bard, druid), a holy person (paladin or cleric), a wanderer or loner (ranger or rogue). Other types: the two classes that fit the story best." },
                  background: { type: "string", enum: ["acolyte", "criminal", "sage", "soldier"] },
                  gender: { type: "string", enum: ["Male", "Female"] },
                  level: { type: "integer", description: "Defaults to 1. Villagers, rescued captives or slaves, farmers, servants and other ordinary folk are level 1. Only battle-hardened veterans, soldiers, caravan guards, sellswords hired in taverns or recruited through a quest may be higher, and never above 5 (level 2 to 3 for seasoned fighters, 4 to 5 only for clear veterans or elites)." },
                  temperament: { type: "string", description: "A few words on general demeanor and attitude only (for example friendly, wary, blunt, loyal). No habits, tics or things they talk about or do while working (no humming, no talking about relatives or animals)." },
                  backstory: { type: "string" },
                  appearance: { type: "string" },
                  gear_taken: { type: "boolean", description: "TRUE when the recruit was a captive, prisoner, slave, or was otherwise stripped of their belongings. They then join with no weapons, armor, shield, kit or coin." },
                  gear_kept: { type: "array", items: { type: "string" }, description: "GEAR AUDIT: for a recruit who still has SOME of their belongings, list ONLY the items they would plausibly still have from the story (for example a caravan guard hit in an ambush: Shortsword, Leather Armor, Dagger). Everything else in the standard kit is removed from their sheet. Use this whenever the story says part of their gear was lost, burned, stolen or left behind. Omit it only when they truly carry their full kit." },
                  gear_location: { type: "string", description: "With gear_taken: where their gear most likely is, in a few words, from the story (for example: stacked in the store behind the tower, on the gate guard's belt, in the raiders' camp)." },
                },
                required: ["name", "species", "class", "gender", "temperament"],
              },
            },
            dismiss: { type: "array", items: { type: "string" }, description: "Names of companions who leave the party." },
            xp: {
              type: "array",
              description: "Experience for a deed a companion did on their own (stabilizing the player, saving someone, a clever solution): one entry per companion. Everything the player earns is already shared with the companions by the game, so use this only for the companion's own deed. Small helps are worth 10, 25 or 50 at low levels.",
              items: { type: "object", properties: { name: { type: "string" }, xp: { type: "integer" } }, required: ["name", "xp"] },
            },
            gear: {
              type: "array",
              description:
                "Item changes for a COMPANION (never for the player, who uses character_changes.equipment_changes): something they took from a defeated enemy, were handed, picked up, bought, equipped, put away or lost. Add and equip are separate: to arm or armor them use add, then equip. Armor Class and weapon attacks update automatically.",
              items: {
                type: "object",
                properties: {
                  companion: { type: "string", description: "The companion's name." },
                  action: { type: "string", enum: ["add", "remove", "equip", "unequip", "update"] },
                  name: { type: "string", description: "Use the SRD item name, for example Shortsword, Dagger, Light Crossbow, Crossbow Bolts, Leather Armor, Shield." },
                  quantity: { type: "integer" },
                  weight_lb: { type: "number" },
                  category: { type: "string", enum: ["Weapon", "Armor", "Jewelry", "Clothing", "Food", "Potion", "Scroll", "Tool", "Container", "Gear", "Quest Item", "Other"] },
                  details: { type: "string" },
                  slot: { type: "string" },
                  notes: { type: "string" },
                },
                required: ["companion", "action", "name"],
              },
            },
            hp: {
              type: "array",
              description: "Hit point changes for party ALLIES (never the player, who uses character_changes.hit_point_change). Report one entry for every ally who took damage or was healed this turn: the exact damage that landed as a negative number (an enemy hit for 9 is -9) or the healing as a positive number. Never leave a hurt ally out.",
              items: {
                type: "object",
                properties: { companion: { type: "string", description: "The ally's name." }, change: { type: "integer", description: "Negative for damage, positive for healing." } },
                required: ["companion", "change"],
              },
            },
            restore_gear: { type: "array", items: { type: "string" }, description: "Names of companions whose taken gear the player has now actually recovered and handed back." },
          },
        },
        loyalty_changes: {
          type: "object",
          description:
            "Use for a group the player leads (a gang, guild, crew, army, order). Set or adjust its hidden Loyalty when the player's deeds change it. The player never sees the number.",
          properties: {
            set: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  group: { type: "string", description: "The group's name." },
                  value: { type: "integer", description: "Loyalty from 0 (ready to betray) to 10 (would die for you). 5 is neutral. Start new groups near 5, or 3 to 4 if the player has barely earned them." },
                  basis: { type: "string", enum: ["devotion", "fear", "mixed"] },
                  note: { type: "string", description: "A few words on why, for your own memory." },
                },
                required: ["group", "value", "basis"],
              },
            },
          },
        },
        regional_threat_emerged: {
          type: "object",
          description:
            "Use ONLY while the WORLD CLOCK says the regional threat is DORMANT, and only when the player deliberately went looking for what could become the regional situation and entered or provoked it (or the backstory itself holds a regional-scale threat on the first turn). Never use it for ordinary side quests, dungeons or caves.",
          properties: {
            reason: { type: "string", description: "A few words: what the player found or woke." },
          },
          required: ["reason"],
        },
        default_attacks: {
          type: "object",
          description:
            "Use ONLY when the player agrees to make a character's repeated attacks their Default Attack, asks to set or change one, or asks to clear one. Never set one the player did not agree to.",
          properties: {
            set: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  character: { type: "string", description: "The exact name of the player's character or a companion." },
                  attack: { type: "string", description: "The full sequence in a short sentence: the attack with weapon and Weapon Mastery property, any bonus action attack with its mastery, hiding, and who or what it targets by default. No spells that use a slot, and nothing with limited uses." },
                },
                required: ["character", "attack"],
              },
            },
            clear: { type: "array", items: { type: "string" }, description: "Names of characters whose Default Attack is removed." },
          },
        },
        quest_updates: {
          type: "array",
          description:
            "The main quest and side quests the player sees in Notes. Use the same title to update one. status done when finished. xp is paid by the game once on done; milestones add major progress points with XP; milestones_done lists the texts of milestones just reached.",
          items: {
            type: "object",
            properties: {
              title: { type: "string" },
              kind: { type: "string", enum: ["main", "side"] },
              detail: { type: "string", description: "One or two short sentences: what to do." },
              from: { type: "string", description: "Who gave it." },
              where: { type: "string", description: "The place the party was when it was given." },
              xp: { type: "integer" },
              status: { type: "string", enum: ["active", "done"] },
              links: { type: "array", items: { type: "string" }, description: "Subjects of related leads, or place or person names." },
              milestones: { type: "array", items: { type: "object", properties: { text: { type: "string" }, xp: { type: "integer" } }, required: ["text", "xp"] } },
              milestones_done: { type: "array", items: { type: "string" } },
            },
            required: ["title"],
          },
        },
        cast_updates: {
          type: "array",
          description: "Where each named person is (hidden from the player). Report each named person you introduce, and any change: moved, captured, fled, killed.",
          items: {
            type: "object",
            properties: {
              name: { type: "string" },
              status: { type: "string", enum: ["alive", "dead", "captive", "fled", "away", "unknown"] },
              where: { type: "string" },
              note: { type: "string", description: "Under 12 words." },
            },
            required: ["name", "status"],
          },
        },
        intel_updates: {
          type: "array",
          description:
            "What the party has just been told or discovered that must stay consistent (where captives or prisoners are held, who is hiding where, the location of a hideout, who knows what). One entry per subject; use the SAME subject text to update or finish it (status done once resolved). Never report the same fact twice.",
          items: {
            type: "object",
            properties: {
              subject: { type: "string", description: "Short label, such as 'Captives from the north cellar'." },
              detail: { type: "string", description: "One short sentence of what is known, including who said it." },
              where: { type: "string", description: "The place it concerns." },
              status: { type: "string", enum: ["open", "done"] },
            },
            required: ["subject", "detail"],
          },
        },
        trading: {
          type: "object",
          description:
            "Whether the party can sell goods right now. here true when they are with a buyer (shop, market, fence, traveling merchant); here false when they leave. rapport -2 to 4 from the place note.",
          properties: {
            here: { type: "boolean" },
            merchant: { type: "string" },
            place: { type: "string" },
            rapport: { type: "integer" },
          },
          required: ["here"],
        },
        base_changes: {
          type: "object",
          description:
            "Use ONLY for the player's home, camp, or other base: gaining one, storing or collecting gear and coins there, arriving or leaving, guard changes, or losing it.",
          properties: {
            establish: {
              type: "object",
              properties: {
                name: { type: "string" },
                guarded: { type: "boolean", description: "True only if someone reliable watches it." },
                guard_note: { type: "string", description: "Who guards it, in a few words." },
                layout: { type: "string", description: "What the camp or home looks like and has built so far, 1 to 3 short sentences (structures, walls, gate, fire pit, what is unfinished)." },
              },
              required: ["name"],
            },
            guarded: { type: "boolean" },
            guard_note: { type: "string", description: "Who guards it now; empty string if no one." },
            layout: { type: "string", description: "The camp's or home's full layout text, rewritten whenever something is built, finished, changed, damaged or moved (1 to 3 short sentences, under 400 characters). Replaces the old text." },
            defense: { type: "object", description: "The base's defenses, counted, whenever they are set up or change (the game rolls thieves against them). guards: alert guards on duty (hired guards, family, companions staying behind); captain: true if a captain or leader commands them; traps: mundane locks, traps, alarms, and barriers such as a finished palisade, wall or barred gate (count each finished barrier as one); wards: magical wards or guardian creatures.", properties: { guards: { type: "integer" }, captain: { type: "boolean" }, traps: { type: "integer" }, wards: { type: "integer" } } },
            player_here: { type: "boolean", description: "True when the party is at the base, false when they leave it." },
            store: {
              type: "array",
              items: {
                type: "object",
                properties: { name: { type: "string" }, quantity: { type: "integer" } },
                required: ["name", "quantity"],
              },
              description: "Gear moved from the character into storage (exact item names).",
            },
            take_out: {
              type: "array",
              items: {
                type: "object",
                properties: { name: { type: "string" }, quantity: { type: "integer" } },
                required: ["name", "quantity"],
              },
              description: "Gear moved from storage back to the character.",
            },
            coins_to_storage: {
              type: "object",
              description: "Coins moved into storage as positive numbers, or out of storage as negative numbers.",
              properties: {
                cp: { type: "integer" },
                sp: { type: "integer" },
                ep: { type: "integer" },
                gp: { type: "integer" },
                pp: { type: "integer" },
              },
            },
            abandon: { type: "boolean", description: "Only if the base is lost for good; its contents return to the party." },
          },
        },
        world_changes: {
          type: "object",
          description:
            "The region plan and the player's properties. Create the plan once when the WORLD line says there is no map yet; later report moves, changes, new places, and properties.",
          properties: {
            create: {
              type: "object",
              properties: {
                region_name: { type: "string" },
                start: { type: "string", description: "Id of the place where the story begins." },
                places: {
                  type: "array",
                  description: "5 to 8 places.",
                  items: {
                    type: "object",
                    properties: {
                      id: { type: "string", description: "Short id such as p1." },
                      name: { type: "string" },
                      kind: { type: "string", description: "hamlet, village, town, city, fortress, ruin, cave, and so on." },
                      note: { type: "string", description: "One sentence under 220 characters." },
                      links: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: { to: { type: "string" }, days: { type: "integer", description: "Travel time in days." } },
                          required: ["to", "days"],
                        },
                      },
                    },
                    required: ["id", "name", "kind", "note", "links"],
                  },
                },
              },
              required: ["region_name", "start", "places"],
            },
            move_to: { type: "string", description: "Id of the place the party has arrived at." },
            place_updates: {
              type: "array",
              items: {
                type: "object",
                properties: { id: { type: "string" }, note: { type: "string" }, state: { type: "string", description: "What changed, in a few words." }, damage: { type: "string", description: "Lasting damage the party caused or saw here (burned down, flooded, collapsed), a few words. Leave out if none." } },
                required: ["id"],
              },
            },
            add_places: {
              type: "array",
              description: "New places that appear in the story, same shape as create.places.",
              items: {
                type: "object",
                properties: {
                  id: { type: "string" },
                  name: { type: "string" },
                  kind: { type: "string" },
                  note: { type: "string" },
                  links: {
                    type: "array",
                    items: { type: "object", properties: { to: { type: "string" }, days: { type: "integer" } }, required: ["to", "days"] },
                  },
                },
                required: ["id", "name", "kind", "note", "links"],
              },
            },
            property: {
              type: "object",
              description: "A business, holding, or kingdom the player owns. Repeat the same name to change it.",
              properties: {
                name: { type: "string" },
                kind: { type: "string" },
                where: { type: "string" },
                note: { type: "string" },
                staff: { type: "string" },
                income_gp: { type: "integer", description: "Gold per 30 days." },
                upkeep_gp: { type: "integer", description: "Gold per 30 days." },
              },
              required: ["name"],
            },
            property_lost: { type: "string", description: "Name of a property that is gone." },
          },
        },
        dungeon_changes: {
          type: "object",
          description:
            "Use ONLY for a multi-room site the party is exploring: create the plan once when they commit to enter, then report moves and changes.",
          properties: {
            create: {
              type: "object",
              properties: {
                name: { type: "string" },
                start: { type: "string", description: "Id of the entrance room." },
                rooms: {
                  type: "array",
                  description: "6 to 12 rooms.",
                  items: {
                    type: "object",
                    properties: {
                      id: { type: "string", description: "Short id such as r1." },
                      name: { type: "string" },
                      note: { type: "string", description: "One sentence under 240 characters: monsters, treasure, traps, features." },
                      exits: { type: "array", items: { type: "string" }, description: "Ids of connected rooms." },
                    },
                    required: ["id", "name", "note", "exits"],
                  },
                },
              },
              required: ["name", "start", "rooms"],
            },
            move_to: { type: "string", description: "Id of the room the party has now entered." },
            room_updates: {
              type: "array",
              items: {
                type: "object",
                properties: { id: { type: "string" }, state: { type: "string", description: "What changed, in a few words." } },
                required: ["id", "state"],
              },
            },
            finished: { type: "boolean", description: "True when the dungeon is cleared or the party leaves for good." },
          },
        },
        npc_updates: { type: "array", items: noteItem },
        group_updates: { type: "array", items: noteItem },
        npc_remove: { type: "array", items: { type: "string" }, description: "Names of NPCs that no longer matter and should be removed from the notes." },
        item_updates: { type: "array", items: noteItem },
        deaths: {
          type: "array",
          description: "DEATH LEDGER. Every named person, and every individually described person or creature, that dies in the story this turn (killed by the party, by an ally, by the enemy, by fire or any other cause): the name or short description, and where. Report each death ONCE, the turn it happens, even if it is also in fight_foe_status. The game keeps this list forever and shows it to you every turn; the dead stay dead.",
          items: { type: "object", properties: { name: { type: "string", description: "Name or short description, such as the gray-gloved buyer, or the guard with the pipe." }, where: { type: "string", description: "Where they died, a few words." } }, required: ["name"] },
        },
        event_log: {
          type: "array",
          items: {
            type: "object",
            properties: { title: { type: "string" }, details: { type: "string" } },
            required: ["title", "details"],
          },
        },
        character_changes: {
          type: "object",
          properties: {
            hit_point_change: { type: "integer" },
            xp_gained: { type: "integer", description: "Experience Points earned this turn. FILL THIS IN whenever the player finishes a small task, errand, favor, repair, rescue, healing or other help for someone (10 XP trivial, 25 XP small errand with some effort, 50 XP real work or danger at levels 1-2, scaled up at higher levels), or overcomes an obstacle with a successful skill check (the game pays skill checks itself from skill_check_dcs, so do not add it here). The sheet changes ONLY from this number; saying XP in the story does nothing. Not for fights (the game pays those from the foe ledger)." },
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
                properties: { name: { type: "string" }, count: { type: "integer" }, character: { type: "string", description: "A party companion's name when it is theirs; leave out for the player's character." } },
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
        },
      },
      required: ["narration", "current_scene"],
    },
  },
];

/* ------------------------------------------------------------------ */
/* Pre-rolled dice                                                     */
/* ------------------------------------------------------------------ */

/** Start of the hidden block of dice added to the player's message each turn. */
const POOL_MARKER = "[HIDDEN DICE POOL";

type DicePool = Record<number, number[]>;
const POOL_SIDES = [20, 4, 6, 8, 10, 12, 100];

/** Rolls a batch of dice before the AI is called, so it does not have to stop and ask for each roll. */
function buildPool(partySize: number, combat: boolean): DicePool {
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
function poolText(pool: DicePool): string {
  const lines = POOL_SIDES.map(
    (sides) => `d${sides}: ${pool[sides].map((v, i) => `${i + 1}=${v}`).join(" ")}`,
  );
  return `${POOL_MARKER} for this turn. Never quote or mention it to the player. Use each numbered die at most once.]\n${lines.join("\n")}`;
}

/** Angles for the flourish before an attack. A few are picked at random each fight turn so the wording does not repeat. */
const FLOURISH_SEEDS = [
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

const WOUND_PLACES = [
  "the shin", "the thigh", "the knee", "the calf", "the ankle", "the foot", "the hip", "the gut", "the flank", "the ribs",
  "the sternum", "the collarbone", "the throat", "the jaw", "the cheek", "the temple", "the eye", "the ear", "the scalp", "the nose and teeth",
  "the forearm", "the wrist", "the sword hand", "the fingers", "the elbow", "the upper arm", "the back of the knee", "the small of the back", "the kidney", "the neck",
  "the shoulder", "the chest plate", "the helm", "the shield arm", "the belt and buckle", "the groin guard", "the heel", "the lip", "the brow", "the spine",
];
const WOUND_ENDINGS = [
  "he staggers and the leg gives out", "she is hurled back off her feet", "he spins and drops", "he crawls, then stops", "she sags to her knees first",
  "he stumbles over something and goes down hard", "she clutches the wound and keeps standing a moment too long", "he pitches face first", "he drops the weapon and stares at his hands",
  "she is thrown against the wall", "he dies on his feet, then falls", "she lurches sideways, cursing", "he reels away and collapses against a cart or rock",
  "she tries to scream and cannot", "he backs away, then sits down heavily", "she whirls twice and drops", "he sinks slowly, eyes still open", "she slams into the ground and slides",
  "he topples like a cut tree", "she folds around the wound and slides down the wall", "his weapon rings away across the stones", "she is dead before the sword leaves her hand", "he falls against the fire and the sparks go up", "she drops into the mud with a wet sound", "his horse bolts, dragging the empty stirrup", "he sags in the saddle and slips sideways", "she grabs a doorframe, then lets go", "he sits, quite calmly, and is gone", "she coughs once and the fight goes out of her", "she goes limp all at once", "he tries to fight on one-handed, then fails", "she staggers into her friends and falls with them", "he is lifted and flung aside",
];

function woundSeedText(): string {
  const pick = (list: string[], n: number) => {
    const set = new Set<string>();
    while (set.size < n) set.add(list[randomInt(0, list.length)]);
    return [...set];
  };
  return `[WOUND SEEDS for this turn's hits. Never quote them: places ${pick(WOUND_PLACES, 6).join(" | ")}. Endings ${pick(WOUND_ENDINGS, 5).join(" | ")}. Give each hit or kill a DIFFERENT place and a DIFFERENT ending from these, in your own words.]`;
}

function flourishSeedText(): string {
  const picks = new Set<string>();
  while (picks.size < 5) picks.add(FLOURISH_SEEDS[randomInt(0, FLOURISH_SEEDS.length)]);
  return `[STYLE SEEDS for this turn's attack flourishes. Never quote them: ${[...picks].join(" | ")}]`;
}

/** True when the turn looks like it may involve a fight, so a bigger pool is rolled. */
function looksLikeCombat(...texts: string[]): boolean {
  const text = texts.join(" ").slice(-2500);
  return /\b(attack|fight|battle|combat|initiative|ambush|strike|swing|shoot|slash|stab|duel|enemy|enemies|foe|foes|round|bandit|goblin|orc|wolf|monster|raid|skeleton|zombie|bugbear|kobold|spider|cultist|undead|draw (?:my|your|his|her) (?:sword|bow|weapon)|cast)/i.test(
    text,
  );
}

/** Marks where a roll starts and ends inside stored narration, so the page can style it. */
const ROLL_OPEN = "\u27E6";
const ROLL_CLOSE = "\u27E7";

interface RollOutcome {
  /** What the AI is told (it needs the numbers to narrate the result). */
  summary: string;
  /** What the player sees inside the narration, such as 4/20+4=8. Null if the roll was invalid. */
  inline: string | null;
}

/** Rolls dice with real randomness. */
function rollDice(input: unknown, token: string): RollOutcome {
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
function renderPoolRoll(label: string, diceSpec: string, modSpec: string, pool: DicePool, taken: Record<number, Set<number>>): string {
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
  const modsText = parts.map((m) => `${m.value > 0 ? "+" : "-"}${Math.abs(m.value)}${m.source ? ` (${m.source})` : ""}`).join("");
  // A check or save with a real bonus of zero still shows "+0", so a missing bonus can be told from a zero one.
  const shownMod = modsText || (/\b(check|save|saving throw|initiative)\b/i.test(cleanLabel) ? "+0" : "");

  // Two d20s in one roll can only mean advantage or disadvantage, never a sum. If the AI forgot to say which, advantage is the usual reason (attacks from hiding).
  const mode = spec[3]?.toLowerCase().startsWith("adv") ? "advantage" : spec[3] ? "disadvantage" : sides === 20 && dice.length >= 2 ? "advantage" : "normal";
  if (mode !== "normal" && sides === 20 && dice.length >= 2) {
    const [a, b] = dice;
    const kept = mode === "advantage" ? Math.max(a, b) : Math.min(a, b);
    const total = kept + modifier;
    return `${ROLL_OPEN}${cleanLabel}: ${kept}/20${shownMod}${shownMod ? `=${total}` : ""} (${mode}: ${a}/20, ${b}/20)${ROLL_CLOSE}`;
  }
  // Savage Attacker: the damage dice are rolled twice and only the higher set counts, never both added together.
  if (/savage attacker/i.test(cleanLabel) && dice.length >= 2 && dice.length % 2 === 0) {
    const half = dice.length / 2;
    const first = dice.slice(0, half);
    const second = dice.slice(half);
    const sumA = first.reduce((x, y) => x + y, 0);
    const sumB = second.reduce((x, y) => x + y, 0);
    const keep = Math.max(sumA, sumB);
    const showSet = (set: number[]) => (set.length === 1 ? `${set[0]}/${sides}` : `(${set.map((d) => `${d}/${sides}`).join("+")})`);
    const total = keep + modifier;
    return `${ROLL_OPEN}${cleanLabel}: (${showSet(first)} or ${showSet(second)}, keep ${keep})${shownMod}=${total}${ROLL_CLOSE}`;
  }
  const total = dice.reduce((x, y) => x + y, 0) + modifier;
  const shown = dice.length === 1 ? `${dice[0]}/${sides}` : `(${dice.map((d) => `${d}/${sides}`).join("+")})`;
  return `${ROLL_OPEN}${cleanLabel}: ${shown}${shownMod}${shownMod || dice.length > 1 ? `=${total}` : ""}${ROLL_CLOSE}`;
}

/**
 * Initiative rolls are shown short: "Name: roll+modifier=total", no ability or item names, and a run of them
 * back to back is sorted from the highest total to the lowest, so the list itself is the turn order.
 */
function compactInitiative(text: string, initBonus: Record<string, number> = {}): string {
  const tidy = (tok: string) => {
    const at = tok.indexOf(": ");
    if (at < 0) return tok;
    const head = tok.slice(0, at + 2);
    let tail0 = tok.slice(at + 2).replace(/\u27E7$/, "");
    // A party member's roll shown as a bare d20: the game adds the Initiative bonus from their sheet.
    const bare = /^(\d+)\/20(\s*\((?:dis)?advantage:[^)]*\))?\s*$/.exec(tail0);
    if (bare) {
      const who = /\(([^)]*)\)/.exec(head)?.[1]?.trim().toLowerCase() ?? "";
      const b = initBonus[who] ?? initBonus[who.split(/\s+/)[0]];
      if (typeof b === "number") tail0 = `${tail0.trim()}${b >= 0 ? "+" : "-"}${Math.abs(b)}=${Number(bare[1]) + b}`;
    }
    const tail = (tok.endsWith("\u27E7") ? tail0 + "\u27E7" : tail0).replace(/\s*\((?!advantage|disadvantage)[A-Za-z][A-Za-z' ]*\)/g, "");
    const merged = tail.replace(/(?<=\/20|\))((?:[+-]\d+){2,})/g, (run) => {
      const sum = (run.match(/[+-]\d+/g) ?? []).reduce((x, y) => x + Number(y), 0);
      return sum === 0 ? "+0" : `${sum > 0 ? "+" : "-"}${Math.abs(sum)}`;
    });
    return head + merged;
  };
  const totalOf = (tok: string) => {
    const eq = /=\s*(-?\d+)/.exec(tok);
    if (eq) return Number(eq[1]);
    const d = /:\s*(\d+)\/20/.exec(tok);
    return d ? Number(d[1]) : 0;
  };
  return text.replace(/(?:\u27E6Initiative[^\u27E7]*\u27E7[ \t]*(?:\r?\n[ \t]*)*){1,}/g, (block) => {
    const toks = (block.match(/\u27E6Initiative[^\u27E7]*\u27E7/g) ?? []).map(tidy);
    const order = toks.map((tok, i) => ({ tok, i, n: totalOf(tok) })).sort((x, y) => y.n - x.n || x.i - y.i);
    const trailing = /\s*$/.exec(block)?.[0] ?? "";
    return order.map((o) => o.tok).join("\n") + trailing;
  });
}

/** Swaps roll tokens in the narration for the real rolls, and returns the rolls that were never used. */
function insertRolls(narration: string, rolls: string[], pool: DicePool, initBonus: Record<string, number> = {}): { text: string; unused: string[] } {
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
  const text = compactInitiative(withTool.replace(/\{\{[^}]*\}\}/g, ""), initBonus);
  return { text, unused: rolls.filter((_r, i) => !used.has(i)) };
}

/* ------------------------------------------------------------------ */
/* Route                                                               */
/* ------------------------------------------------------------------ */

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return fail("The server is missing ANTHROPIC_API_KEY.", 500);

  // 1. Read and check the request
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("Invalid request.", 400);
  }
  const input = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
  const campaignId = typeof input.campaignId === "string" ? input.campaignId : "";
  const redo = input.redo === true;
  const redoReason = typeof input.reason === "string" ? input.reason.trim() : "";
  if (redo && redoReason.length < 8) return fail("Tell the Dungeon Master what was wrong with that turn.", 400);
  let playerText = typeof input.message === "string" ? input.message.trim() : "";
  // Resources the player just spent with the sheet's Use button: the DM is told once, but the note is not shown in the chat.
  const spentUses = Array.isArray(input.spentUses)
    ? input.spentUses.filter((n): n is string => typeof n === "string").map((n) => n.replace(/[^\w' ()-]/g, "").slice(0, 60)).filter(Boolean).slice(0, 5)
    : [];
  const spentNote = spentUses.length > 0 ? ` (The player's sheet already shows ${spentUses.join(", ")} as spent, so do not spend it again.)` : "";
  if (!campaignId || (!playerText && !redo)) return fail("Missing campaign or message.", 400);
  const maxLength = /^\s*ooc\s*:/i.test(playerText) ? MAX_OOC_MESSAGE_LENGTH : MAX_MESSAGE_LENGTH;
  if (playerText.length > maxLength) {
    return fail(`Please keep messages under ${maxLength} characters, and give one turn at a time.`, 400);
  }

  // 2. Identify the user from their Supabase session token
  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return fail("You are signed out. Reload the page.", 401);

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  const { data: userData, error: userError } = await supabase.auth.getUser(token);
  if (userError || !userData.user) return fail("You are signed out. Reload the page.", 401);
  const user = userData.user;

  // 3. Load the campaign (row level security makes sure it belongs to this user)
  const { data: campaignRow, error: campaignError } = await supabase
    .from("campaigns")
    .select("*")
    .eq("id", campaignId)
    .single();
  if (campaignError || !campaignRow) return fail("Adventure not found.", 404);
  let campaign = campaignRow as Campaign;

  // 3b. Tokens: when they are switched on, a turn needs a token, and dragons need Dragon Access.
  const enforced = tokensEnforced();
  let paysTokens = false;
  if (enforced) {
    const status = await readStatus(supabase);
    paysTokens = !status?.is_owner;
    if (status && !status.is_owner) {
      if (campaign.character_sheet.dragon && !status.dragon_active && !trialRunning(status.dragon_trial_until)) {
        return NextResponse.json(
          { error: "Dragon characters need Dragon Access. Your dragon is safe and stays saved. Get Dragon Access on the Tokens page to play it.", code: "dragon_locked" },
          { status: 402 },
        );
      }
      if (!redo && status.balance < TOKENS_PER_TURN) {
        return NextResponse.json({ error: "You are out of tokens. Get more on the Tokens page to keep playing.", code: "no_tokens" }, { status: 402 });
      }
    }
  }

  // 4. Simple daily limit to protect your API bill
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count: recentCount } = await supabase
    .from("campaign_messages")
    .select("id", { count: "exact", head: true })
    .eq("role", "player")
    .gte("created_at", since);
  if ((recentCount ?? 0) >= DAILY_PLAYER_MESSAGE_CAP) {
    return fail("You have reached today's message limit. Please come back tomorrow.", 429);
  }

  // 5. Load the story so far
  const { data: recentRows } = await supabase
    .from("campaign_messages")
    .select("*")
    .eq("campaign_id", campaignId)
    .order("seq", { ascending: false })
    .limit((redo ? HISTORY_LIMIT + 2 : HISTORY_LIMIT) + 4);
  const fetched = ((recentRows ?? []) as (CampaignMessage & { seq: number })[]).reverse();
  // The newest saved message when this turn began. If a newer one exists when this turn finishes, another turn was saved meanwhile (a double send).
  const startSeq = fetched.length > 0 ? fetched[fetched.length - 1].seq : 0;
  let recent: (CampaignMessage & { seq: number })[];
  if (campaign.notes.recap && fetched.length > 0) {
    // The DM keeps its own recap of older events, so only a short, steady window of recent messages is sent.
    const newest = fetched[fetched.length - 1].seq;
    const cut = Math.floor((newest - HISTORY_KEEP_MIN) / HISTORY_CHUNK) * HISTORY_CHUNK;
    recent = fetched.filter((m) => m.seq > cut);
  } else {
    recent = fetched.slice(-(redo ? HISTORY_LIMIT + 2 : HISTORY_LIMIT));
  }

  // Redo: put back how things stood before the latest turn, and play that turn again.
  let dropIds: string[] = [];
  let redoNote = "";
  // Money spent on earlier attempts that failed (and so saved no turn) waits here and is added to the next saved turn's cost.
  const diskNotes = campaign.notes;
  const pendingCostBefore = Number((diskNotes as unknown as Record<string, unknown>).pendingCostCents) || 0;
  let redoCostCents = 0;
  if (redo) {
    const undo = campaign.notes.undo;
    if (!undo) return fail("There is no turn to redo.", 409);
    const lastDm = recent[recent.length - 1];
    const lastPlayer = recent[recent.length - 2];
    if (!lastDm || !lastPlayer || lastDm.role !== "dm" || lastPlayer.role !== "player" || lastPlayer.content !== undo.playerText) {
      return fail("Only the latest turn can be redone, and something has been added since.", 409);
    }
    if (fingerprint(campaign.character_sheet, campaign.notes) !== undo.after) {
      return fail("You changed your character after that turn (for example a level-up, a spell change, or an item), so it cannot be redone safely.", 409);
    }
    if ((undo.tries ?? 0) >= MAX_REDO_CHECKS) {
      return fail("This turn has already been checked and stands. Carry on from here and say what you want to change.", 409);
    }

    // The complaint must be a real mistake, not just a result the player dislikes.
    let ruling: Awaited<ReturnType<typeof judgeRedo>>;
    try {
      ruling = await judgeRedo({
        client: new Anthropic({ apiKey }),
        model: MODEL,
        campaign,
        undo,
        earlier: recent.slice(0, -2).map((m) => ({ role: m.role, content: stripCostLine(m.content) })),
        narration: stripCostLine(lastDm.content),
        complaint: redoReason,
      });
    } catch (e) {
      console.error("Redo check error", e);
      return fail("The check could not be made right now. Please try again.", 502);
    }
    if (!ruling.upheld) {
      const next: Campaign["notes"] = { ...campaign.notes, undo: { ...undo, tries: (undo.tries ?? 0) + 1 } };
      await supabase.from("campaigns").update({ notes: next }).eq("id", campaignId);
      return NextResponse.json(
        { error: `The turn stands. ${ruling.explanation}`, rejected: true, campaign: { ...campaign, notes: next } },
        { status: 422 },
      );
    }
    redoNote = `\n\n[Correction, not from the player: your previous version of this turn was rejected because: ${ruling.explanation} Write the turn again from scratch and fix that. The previous version is gone and never happened.]`;
    redoCostCents = ruling.costCents;

    dropIds = [lastDm.id, lastPlayer.id];
    recent = recent.slice(0, -2);
    playerText = undo.playerText;
    campaign = {
      ...campaign,
      character_sheet: undo.sheet,
      notes: undo.notes,
      current_scene: undo.scene,
      last_narration: undo.lastNarration,
    };
  }
  const stateBeforeTurn = {
    sheet: campaign.character_sheet,
    notes: campaign.notes,
    scene: campaign.current_scene,
    lastNarration: campaign.last_narration,
  };

  const { data: firstRows } = await supabase
    .from("campaign_messages")
    .select("*")
    .eq("campaign_id", campaignId)
    .order("seq", { ascending: true })
    .limit(1);
  const firstMessage = ((firstRows ?? []) as CampaignMessage[])[0];
  const hasStoredOpening = firstMessage?.role === "dm";
  const openingScene = hasStoredOpening ? firstMessage.content : campaign.last_narration;

  // The AI conversation must start with the player, so skip any leading DM messages.
  const history = [...recent];
  while (history.length > 0 && history[0].role === "dm") history.shift();

  // Roll the dice for this turn up front (a bigger batch when a fight is likely)
  const partySize = 1 + (campaign.notes.companions?.length ?? 0);
  const inFight = looksLikeCombat(playerText, campaign.last_narration ?? "");
  const pool = buildPool(partySize, inFight);

  const conversation: Anthropic.MessageParam[] = [
    ...history.map<Anthropic.MessageParam>((m) => ({
      role: m.role === "player" ? "user" : "assistant",
      content: stripCostLine(m.content).replace(/[\u27E6\u27E7]/g, ""),
    })),
    {
      role: "user",
      content: [
        { type: "text", text: playerText + spentNote + redoNote },
        { type: "text", text: buildStateText(campaign, playerText) },
        { type: "text", text: poolText(pool) + (inFight ? `\n${flourishSeedText()}\n${woundSeedText()}` : "") },
      ],
    },
  ];

  // 6. Ask the AI Dungeon Master (it may roll dice first)
  const client = new Anthropic({ apiKey });
  const system = buildSystemBlocks(campaign, openingScene, false);
  const rolls: string[] = [];
  let report: unknown = null;
  let fallbackText = "";
  let auditPasses = 0;
  let turnCostCents = redoCostCents;
  /** This request failed after calling the AI: remember what it cost so the next saved turn shows it. */
  const rememberFailedCost = async () => {
    const spent = turnCostCents - redoCostCents;
    if (spent <= 0) return;
    const total = Math.round((pendingCostBefore + spent) * 10000) / 10000;
    await supabase.from("campaigns").update({ notes: { ...diskNotes, pendingCostCents: total } }).eq("id", campaignId);
  };
  const turnStartedAt = Date.now();
  // Each party member's Initiative bonus from their sheet, by name, so a bare Initiative d20 can be completed by the game.
  const initBonusMap: Record<string, number> = {};
  {
    const put = (name: unknown, bonus: unknown) => {
      if (typeof name === "string" && typeof bonus === "number" && Number.isFinite(bonus)) {
        initBonusMap[name.trim().toLowerCase()] = bonus;
        initBonusMap[name.trim().toLowerCase().split(/\s+/)[0]] = bonus;
      }
    };
    put("you", campaign.character_sheet.initiative);
    put(campaign.character_sheet.name, campaign.character_sheet.initiative);
    for (const c of campaign.notes.companions ?? []) if (c.inParty) put(c.sheet.name, c.sheet.initiative);
  }
  let ranTooLong = false;
  // After a reply is cut off (usually the model thinking for its whole budget), the retry thinks briefly instead of repeating it.
  let cutOffs = 0;
  // Every attempt that ran too long is noted here and saved once the turn is settled, for the weekly report.
  const overruns: { kind: string; cause: string; detail: Record<string, unknown> }[] = [];
  const playerWantsSeveralTurns = playerText.length > 250 || (playerText.match(/\b(?:then|after that|afterwards|next|and then)\b/gi) ?? []).length >= 3;

  try {
    for (let step = 0; step < MAX_STEPS && report === null; step++) {
      // Streamed, so that if the reply is cut off we still have the half-written report to look at.
      let partialSnapshot: unknown = null;
      let partialJsonTail = "";
      let partialTextLen = 0;
      let partialThinkingLen = 0;
      // A deep-thinking attempt that runs too long (in time, or in thinking text) is stopped and redone at low thinking, so the player still gets a reply.
      const deep = cutOffs === 0 && DM_EFFORT !== "low";
      const stopDeep = new AbortController();
      let switchedToLow = false;
      const switchToLow = (why: string) => {
        if (switchedToLow) return;
        switchedToLow = true;
        console.error("DM thinking too long, switching to low thinking:", why);
        stopDeep.abort();
      };
      const deepTimer = deep ? setTimeout(() => switchToLow(`over ${DEEP_MAX_SECONDS}s`), DEEP_MAX_SECONDS * 1000) : null;
      const stream = client.messages.stream(
        {
          model: MODEL,
          max_tokens: 10000,
          system,
          messages: withMessageCache(conversation),
          tools: TOOLS,
          ...({ output_config: { effort: DM_EFFORT } } as Record<string, unknown>),
          ...(cutOffs > 0 ? ({ output_config: { effort: "low" } } as Record<string, unknown>) : {}),
        },
        deep ? { signal: stopDeep.signal } : undefined,
      );
      stream.on("streamEvent", (event: unknown) => {
        const e = event as { type?: string; delta?: { type?: string; thinking?: string } };
        if (e.type === "content_block_delta" && e.delta?.type === "thinking_delta") {
          partialThinkingLen += e.delta.thinking?.length ?? 0;
          if (deep && partialThinkingLen > DEEP_MAX_THINKING_CHARS) switchToLow(`thinking over ${DEEP_MAX_THINKING_CHARS} characters`);
        }
      });
      stream.on("inputJson", (partial: string, snapshot: unknown) => {
        partialSnapshot = snapshot;
        partialJsonTail = (partialJsonTail + partial).slice(-1500);
      });
      stream.on("text", (delta: string) => {
        partialTextLen += delta.length;
      });
      let response: Awaited<ReturnType<typeof stream.finalMessage>>;
      try {
        response = await stream.finalMessage();
      } catch (err) {
        if (!switchedToLow) throw err;
        cutOffs += 1; // the next attempt runs at low thinking
        overruns.push({
          kind: Date.now() - turnStartedAt >= DEEP_MAX_SECONDS * 1000 && partialThinkingLen <= DEEP_MAX_THINKING_CHARS ? "too slow (time limit)" : "too much thinking",
          cause: playerWantsSeveralTurns ? "player asked for several actions in one turn" : "runaway thinking by the DM",
          detail: { seconds: Math.round((Date.now() - turnStartedAt) / 1000), thinkingChars: partialThinkingLen, playerChars: playerText.length, effort: DM_EFFORT },
        });
        continue;
      } finally {
        if (deepTimer) clearTimeout(deepTimer);
      }
      const usage = {
        input: response.usage.input_tokens ?? 0,
        cacheRead: response.usage.cache_read_input_tokens ?? 0,
        cacheWrite: response.usage.cache_creation_input_tokens ?? 0,
        output: response.usage.output_tokens ?? 0,
        cacheWrite1h:
          (response.usage as { cache_creation?: { ephemeral_1h_input_tokens?: number } }).cache_creation
            ?.ephemeral_1h_input_tokens ?? 0,
      };
      turnCostCents += callCostCents(MODEL, usage);
      console.log(
        "DM usage",
        JSON.stringify({
          input: response.usage.input_tokens,
          cache_read: response.usage.cache_read_input_tokens,
          cache_write: response.usage.cache_creation_input_tokens,
          output: response.usage.output_tokens,
        }),
      );

      const toolUses = response.content.filter(
        (block): block is Anthropic.ToolUseBlock => block.type === "tool_use",
      );
      // The reply ran out of room mid-report: the report may be cut off, so never trust it. Ask again, shorter.
      if (response.stop_reason === "max_tokens") {
        console.error("DM reply cut off at max_tokens");
        // A cut-off this late leaves no time for a second try inside the 150 second limit: stop now instead of timing out.
        if (Date.now() - turnStartedAt > 75000) {
          ranTooLong = true;
          break;
        }
        // Work out which part ran long, so the retry can aim at it and the log shows the cause.
        const parts: { label: string; size: number }[] = [];
        for (const block of response.content) {
          if (block.type === "text") parts.push({ label: "narration text", size: block.text.length });
          else if (block.type === "tool_use" && block.input && typeof block.input === "object") {
            for (const [k, v] of Object.entries(block.input as Record<string, unknown>)) {
              parts.push({ label: k, size: JSON.stringify(v ?? "").length });
            }
          }
        }
        // The cut-off tool call usually comes back empty, so read the half-written report from the stream instead.
        if (partialSnapshot && typeof partialSnapshot === "object" && !Array.isArray(partialSnapshot)) {
          for (const [k, v] of Object.entries(partialSnapshot as Record<string, unknown>)) {
            parts.push({ label: k, size: JSON.stringify(v ?? "").length });
          }
        }
        parts.sort((a, b) => b.size - a.size);
        console.error("DM cut-off parts", JSON.stringify(parts.slice(0, 8)));
        console.error("DM cut-off text length", partialTextLen, "thinking length", partialThinkingLen);
        cutOffs += 1;
        overruns.push({
          kind: "reply hit the token cap",
          cause: playerWantsSeveralTurns
            ? "player asked for several actions in one turn"
            : partialThinkingLen > DEEP_MAX_THINKING_CHARS
              ? "runaway thinking by the DM"
              : parts[0] && parts[0].label !== "narration" && parts[0].label !== "narration text"
                ? `over-long report field (${parts[0].label})`
                : "over-long narration by the DM",
          detail: { biggest: parts.slice(0, 3), thinkingChars: partialThinkingLen, narrationChars: partialTextLen, playerChars: playerText.length, seconds: Math.round((Date.now() - turnStartedAt) / 1000) },
        });
        console.error("DM cut-off tail", partialJsonTail.slice(-700));
        const biggest = parts[0];
        const aim =
          biggest && biggest.label !== "narration" && biggest.label !== "narration text"
            ? ` The longest part was the report field "${biggest.label}". Fill in only what changed this turn and leave every unchanged item out: do not list horses, gear, notes or people again unless the story changed them.`
            : " Write the narration shorter (about 300 words or fewer).";
        const tooLong =
          "Your last reply was cut off because it was too long, so it was not recorded. Call report_turn again, with the same rolls." +
          aim +
          " Keep every report field the story really needs, but nothing else.";
        // The cut-off reply is thrown away, not sent back: it could be thousands of tokens, and a bigger prompt costs far more
        // (Haiku charges 5 times the rate once a prompt passes 100,000 tokens). The instruction rides on the last user message instead.
        const lastMsg = conversation[conversation.length - 1];
        const note: Anthropic.ContentBlockParam = { type: "text", text: tooLong };
        if (lastMsg && lastMsg.role === "user") {
          const blocks: Anthropic.ContentBlockParam[] =
            typeof lastMsg.content === "string" ? [{ type: "text", text: lastMsg.content }] : [...lastMsg.content];
          conversation[conversation.length - 1] = { role: "user", content: [...blocks, note] };
        } else {
          conversation.push({ role: "user", content: [note] });
        }
        continue;
      }
      const reportCall = toolUses.find((t) => t.name === "report_turn");
      const rollCalls = toolUses.filter((t) => t.name === "roll_dice");

      // The normal ending: the AI reported the turn without asking for more dice.
      if (reportCall && rollCalls.length === 0) {
        // Check the narration against the dice it shows; ask for one rewrite if it contradicts them.
        const reported = reportCall.input as { narration?: unknown };
        if (auditPasses < 2 && typeof reported.narration === "string") {
          const ac = typeof campaign.character_sheet.armorClass === "number" ? campaign.character_sheet.armorClass : null;
          const shown = insertRolls(reported.narration, rolls, pool, initBonusMap).text;
          // The foes still standing in a recorded fight: if they share one Armor Class, the player's attacks are checked against it.
          const livingFoes = (campaign.notes.fightFoes ?? []).filter((f) => (f.count ?? 1) - (f.down ?? 0) > 0);
          const foeAcs = [...new Set(livingFoes.map((f) => f.ac))];
          const foeCheck = {
            ac: foeAcs.length === 1 && typeof foeAcs[0] === "number" ? (foeAcs[0] as number) : null,
            attackNames: ((campaign.character_sheet as { attacks?: { name: string }[] }).attacks ?? []).map((a) => a.name.toLowerCase()),
          };
          const problems = [
            ...auditAttacks(shown, ac, foeCheck),
            ...auditRageRecorded(playerText, reportCall.input as { character_changes?: unknown }, (campaign.character_sheet as { conditions?: string[] }).conditions ?? []),
            ...auditFoeCounts(shown, reportCall.input as { fight_foes?: unknown; fight_foe_status?: unknown }, campaign.notes.fightFoes ?? []),
            ...auditRollOrder(shown),
            ...auditRollTalk(shown),
            ...auditLootRecorded(shown, reportCall.input),
            ...auditLootItemsRecorded(shown, reportCall.input),
            ...auditXpRecorded(shown, reportCall.input),
            ...auditPurchaseRecorded(shown, reportCall.input),
            ...auditSkillChecksReported(shown, reportCall.input, [(campaign.character_sheet as { name?: string }).name ?? "", ...(campaign.notes.companions ?? []).filter((c) => c.inParty).map((c) => c.sheet.name)]),
            ...auditSaveOutcome(
              shown,
              typeof campaign.character_sheet.spellcasting?.saveDC === "number" ? campaign.character_sheet.spellcasting.saveDC : null,
              [(campaign.character_sheet as { name?: string }).name ?? "", ...(campaign.notes.companions ?? []).filter((c) => c.inParty).map((c) => c.sheet.name)],
            ),
            ...auditSpellSlotSpent(
              shown,
              reportCall.input,
              (campaign.character_sheet.spellcasting?.spells ?? []).map((sp) => ({ name: sp.name, level: sp.level, ritual: Boolean((sp as { ritual?: boolean }).ritual) })),
            ),
            ...auditRoundOrder(
              shown,
              (reported as { round_order?: unknown }).round_order,
              (campaign.notes.companions ?? []).filter((c) => c.inParty).map((c) => c.sheet.name),
              (campaign.character_sheet as { name?: string }).name ?? "",
            ),
            ...auditInitiativeRolled(
              shown,
              (reported as { round_order?: unknown }).round_order,
              recent.filter((m) => m.role === "dm").map((m) => m.content),
            ),
            ...auditDuplicateDamage(shown),
            ...auditPointOfView(shown, (campaign.character_sheet as { name?: string }).name),
            ...auditCheckModifiers(shown, [
              { name: (campaign.character_sheet as { name?: string }).name ?? "You", skills: campaign.character_sheet.skills as never },
              ...(campaign.notes.companions ?? []).filter((c) => c.inParty).map((c) => ({ name: c.sheet.name, skills: c.sheet.skills as never })),
            ]),
          ];
          if (problems.length > 0) {
            auditPasses++;
            conversation.push({ role: "assistant", content: response.content });
            conversation.push({
              role: "user",
              content: [
                {
                  type: "tool_result",
                  tool_use_id: reportCall.id,
                  is_error: true,
                  content: `Not recorded: the narration contradicts the dice. Fix it and call report_turn again with the SAME rolls (do not roll new ones). Problems: ${problems.join(" ")} A hit needs a damage roll; a miss has none; never turn a high roll into a miss or a natural 1 into a hit.`,
                },
              ],
            });
            continue;
          }
        }
        report = reportCall.input;
        break;
      }

      conversation.push({ role: "assistant", content: response.content });

      // The AI answered in plain text instead of using the tools: keep it as a backup and ask again.
      if (toolUses.length === 0) {
        const plain = response.content
          .filter((block): block is Anthropic.TextBlock => block.type === "text")
          .map((block) => block.text)
          .join("\n")
          .trim();
        if (plain) fallbackText = plain;
        conversation.push({
          role: "user",
          content: "Call report_turn now with your narration and any changes. Do not reply with plain text.",
        });
        continue;
      }

      // Answer every tool call: roll the dice, and ask for the report again if it came too early.
      const results = toolUses.map((t): Anthropic.ToolResultBlockParam => {
        if (t.name === "roll_dice") {
          const token = `{{roll:${rolls.length + 1}}}`;
          const outcome = rollDice(t.input, token);
          if (!outcome.inline) {
            return { type: "tool_result", tool_use_id: t.id, content: outcome.summary, is_error: true };
          }
          rolls.push(outcome.inline);
          return { type: "tool_result", tool_use_id: t.id, content: outcome.summary };
        }
        if (t.name === "report_turn") {
          return {
            type: "tool_result",
            tool_use_id: t.id,
            content:
              "Not recorded: you called report_turn in the same step as dice rolls. Call report_turn again now, using the roll results.",
            is_error: true,
          };
        }
        return { type: "tool_result", tool_use_id: t.id, content: "Unknown tool.", is_error: true };
      });
      conversation.push({ role: "user", content: results });
    }
  } catch (e) {
    const detail = e instanceof Anthropic.APIError ? `(${e.status ?? "error"}: ${e.message})` : "";
    console.error("Anthropic error", e);
    await rememberFailedCost();
    return fail(`The Dungeon Master is unavailable right now ${detail}. Please try again.`, 502);
  }

  // Save what ran too long this turn, and how it ended (never blocks the turn).
  if (overruns.length > 0) {
    const resolution = report
      ? cutOffs > 0 && overruns.some((o) => o.kind !== "reply hit the token cap")
        ? "finished at low thinking"
        : "finished after a shorter retry at low thinking"
      : ranTooLong
        ? "failed: out of time, player told to shorten the prompt"
        : "failed: no usable report";
    try {
      await supabase.from("dm_overruns").insert(overruns.map((o) => ({ campaign_id: campaignId, kind: o.kind, cause: o.cause, resolution, detail: o.detail })));
    } catch {
      /* logging only */
    }
  }

  // 7. Apply the turn report to the campaign state
  if (ranTooLong && report === null) {
    await rememberFailedCost();
    return fail("There was an error with the DM's narration. Check that you are only giving a prompt for one turn and possibly shorten your prompt.", 502);
  }
  let toApply: unknown = report ?? (fallbackText ? { narration: fallbackText, current_scene: campaign.current_scene } : null);
  // Safety net: the player asked for a rest and enough time passed, but the DM forgot to report it.
  if (toApply && typeof toApply === "object") {
    const rep = toApply as Record<string, unknown>;
    const cc = (rep.character_changes && typeof rep.character_changes === "object" ? rep.character_changes : {}) as Record<string, unknown>;
    const mins =
      (typeof rep.time_passed_minutes === "number" ? rep.time_passed_minutes : 0) +
      (typeof rep.time_passed_periods === "number" ? rep.time_passed_periods * 240 : 0);
    if (cc.rest_taken !== "short" && cc.rest_taken !== "long") {
      const wantsLong = /\blong rest\b/i.test(playerText);
      const wantsShort = /\bshort rest\b/i.test(playerText);
      const kind = wantsLong && mins >= 420 ? "long" : wantsShort ? "short" : null;
      if (kind) toApply = { ...rep, character_changes: { ...cc, rest_taken: kind } };
    }
  }
  // Safety net: the dragon reached or left its lair in the story, but the DM forgot to report it. The game moves the hoard items.
  if (toApply && typeof toApply === "object" && campaign.character_sheet.dragon) {
    const rep = toApply as Record<string, unknown>;
    const dc = (rep.dragon_changes && typeof rep.dragon_changes === "object" ? rep.dragon_changes : {}) as Record<string, unknown>;
    if (dc.lair !== "entered" && dc.lair !== "left" && typeof rep.narration === "string") {
      const atLair = Boolean(campaign.character_sheet.dragon.atLair);
      const prose = rep.narration.replace(/\u27e6[^\u27e7]*\u27e7/g, " ").replace(/\{\{r\|[^}]*\}\}/g, " ");
      const place = "(?:(?:your|its) (?:main )?(?:lair|hoard|den|cavern|roost)|the (?:main )?(?:lair|hoard))";
      const unsure = /\b(if|when|once|until|toward|towards|on the way|before|could|would|will|plan|plans|planning|should|might|want|wants|intend|intends)\b/i;
      const arrive = new RegExp(`\\b(?:arriv\\w+|reach\\w+|return\\w*|enter\\w*|step\\w*|settl\\w*|slip\\w*|glid\\w*|land\\w*|come\\w* home|came home)\\b[^.!?\\n]{0,80}\\b${place}`, "i");
      const depart = new RegExp(`\\b(?:leav\\w+|left|depart\\w*|set(?:s|ting)? out|head\\w* out|fly\\w* (?:out|off|away)|flew (?:out|off|away)|exit\\w*|emerg\\w+)\\b[^.!?\\n]{0,80}\\b${place}`, "i");
      const sentences = prose.split(/(?<=[.!?])\s+/);
      const kind = !atLair && sentences.some((x) => arrive.test(x) && !unsure.test(x)) ? "entered" : atLair && sentences.some((x) => depart.test(x) && !unsure.test(x)) ? "left" : null;
      if (kind) toApply = { ...rep, dragon_changes: { ...dc, lair: kind } };
    }
  }
  // Experience for passed skill checks: the game reads each rolled total against the DC the DM reported, and pays it itself.
  if (toApply && typeof toApply === "object") {
    const rep = toApply as Record<string, unknown>;
    if (typeof rep.narration === "string") {
      const names = [(campaign.character_sheet as { name?: string }).name ?? "", ...(campaign.notes.companions ?? []).filter((c) => c.inParty).map((c) => c.sheet.name)];
      const paid = skillCheckXp(insertRolls(rep.narration, rolls, pool, initBonusMap).text, rep, names);
      if (paid.xp > 0) {
        const cc = (rep.character_changes && typeof rep.character_changes === "object" ? rep.character_changes : {}) as Record<string, unknown>;
        const partySize = 1 + (campaign.notes.companions ?? []).filter((c) => c.inParty).length;
        toApply = {
          ...rep,
          character_changes: { ...cc, xp_gained: (Number(cc.xp_gained) > 0 ? Number(cc.xp_gained) : 0) + paid.xp },
          narration: `${rep.narration}\n\nSkill check passed: ${paid.obstacles.join(", ")}. ${partySize > 1 ? "Each of you earns" : "You earn"} ${paid.xp} experience.`,
        };
      }
    }
  }
  const turn = applyTurn(campaign, toApply, (max) => randomInt(max), playerText);
  if (!turn) {
    await rememberFailedCost();
    return fail("The Dungeon Master gave an unusable reply. Please try again.", 502);
  }

  // 7b. The player called out a mistake and the DM fixed it: that turn is free, once a referee agrees it was real.
  let freeCorrection = false;
  const claimsFix = Boolean(toApply && typeof toApply === "object" && (toApply as Record<string, unknown>).corrected_dm_error === true);
  if (claimsFix && !redo && enforced && paysTokens) {
    const lastDm = recent[recent.length - 1];
    const lastPlayer = recent[recent.length - 2];
    if (lastDm?.role === "dm") {
      const prior = campaign.notes.undo;
      const snapshot: UndoSnapshot =
        prior && lastPlayer?.role === "player" && prior.playerText === lastPlayer.content
          ? prior
          : {
              sheet: campaign.character_sheet,
              notes: campaign.notes,
              scene: campaign.current_scene,
              lastNarration: campaign.last_narration,
              playerText: lastPlayer?.role === "player" ? lastPlayer.content : "",
              after: "",
            };
      try {
        const ruling = await judgeRedo({
          client,
          model: MODEL,
          campaign,
          undo: snapshot,
          earlier: recent.slice(0, -2).map((m) => ({ role: m.role, content: stripCostLine(m.content) })),
          narration: stripCostLine(lastDm.content),
          complaint: playerText,
        });
        turnCostCents += ruling.costCents;
        freeCorrection = ruling.upheld;
      } catch (e) {
        console.error("Correction check error", e);
      }
    }
  }

  const inserted = insertRolls(turn.narration, rolls, pool, initBonusMap);
  turn.narration = inserted.text;

  // Keep a copy of how things stood before this turn, so the player can redo it.
  turn.notes.undo = makeSnapshot(stateBeforeTurn, playerText, turn.sheet, turn.notes);
  delete (turn.notes as unknown as Record<string, unknown>).pendingCostCents;
  turnCostCents += pendingCostBefore;

  // Two turns for the same adventure can run at once (a double tap on Send). Both start from the same sheet, so the one that
  // finishes second would silently wipe the first one's changes (items bought, coins, HP). Refuse the late one instead.
  {
    const { data: newestRow } = await supabase
      .from("campaign_messages")
      .select("seq")
      .eq("campaign_id", campaignId)
      .order("seq", { ascending: false })
      .limit(1);
    const newestSeq = (newestRow?.[0] as { seq: number } | undefined)?.seq ?? 0;
    if (newestSeq > startSeq) {
      return fail("Another message in this adventure was saved while the DM was writing this one, so this reply was thrown away to keep your sheet correct. Read the latest reply, then send again if you still need to.", 409);
    }
  }

  const now = new Date().toISOString();
  const { data: updatedRow, error: updateError } = await supabase
    .from("campaigns")
    .update({
      notes: turn.notes,
      character_sheet: turn.sheet,
      current_scene: turn.currentScene,
      last_narration: turn.narration,
      updated_at: now,
    })
    .eq("id", campaignId)
    .select("*")
    .single();
  if (updateError || !updatedRow) return fail("Could not save the adventure. Please try again.", 500);

  // Turn counter and running cost: read the cost lines already saved in this adventure.
  const { data: pastDm } = await supabase
    .from("campaign_messages")
    .select("content")
    .eq("campaign_id", campaignId)
    .eq("role", "dm");
  const costBefore = sumCostLines(((pastDm ?? []) as { content: string }[]).map((m) => m.content));
  // A redone turn replaces the old one; its cost stays in the running total.
  if (dropIds.length > 0) await supabase.from("campaign_messages").delete().in("id", dropIds);
  const { count: pastTurns } = await supabase
    .from("campaign_messages")
    .select("id", { count: "exact", head: true })
    .eq("campaign_id", campaignId)
    .eq("role", "player");

  // 8. Save the messages (and the opening scene, the first time)
  const rows = [
    ...(hasStoredOpening || recent.length > 0
      ? []
      : [{ campaign_id: campaignId, user_id: user.id, role: "dm", content: campaign.last_narration, rolls: [] }]),
    { campaign_id: campaignId, user_id: user.id, role: "player", content: playerText, rolls: [] },
    {
      campaign_id: campaignId,
      user_id: user.id,
      role: "dm",
      content: `${turn.narration}\n\n${costLine(turnCostCents, (pastTurns ?? 0) + 1, costBefore)}${freeCorrection ? " · Mistake fixed: no token used" : ""}`,
      rolls: inserted.unused,
    },
  ];
  const { data: savedMessages, error: messageError } = await supabase
    .from("campaign_messages")
    .insert(rows)
    .select("*");
  if (messageError) return fail("Could not save the story. Please try again.", 500);

  const messages = ((savedMessages ?? []) as (CampaignMessage & { seq: number })[]).sort(
    (a, b) => a.seq - b.seq,
  );

  // Charge the token only now that the turn worked (a failed turn costs nothing).
  // Fixing a mistake is free: the Redo button, or a message calling out a real DM error that this turn fixed.
  const tokensLeft = enforced && !redo && !freeCorrection ? await chargeTokens(supabase, TOKENS_PER_TURN, "turn") : null;

  return NextResponse.json({
    campaign: updatedRow,
    messages,
    ...(tokensLeft !== null ? { tokens: tokensLeft } : {}),
    ...(freeCorrection ? { freeCorrection: true } : {}),
  });
}