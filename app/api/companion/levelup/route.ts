/**
 * app/api/companion/levelup/route.ts
 *
 * "DM chooses": levels a companion up to the player's level. The AI picks the direction of growth
 * from the companion's temperament and background (which abilities, feats, subclass, spells), then the
 * game applies it with the normal level-up rules. Anything illegal is replaced by a safe default.
 */

import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { ABILITY_KEYS, CLASSES, type AbilityKey } from "@/lib/srd-data";
import { describeClassLevels, getClassLevels, xpForLevel } from "@/lib/leveling";
import { COMPANION_ROLES } from "@/lib/companion-roles";
import { customSubclassesFor } from "@/lib/custom-subclasses";
import { levelCompanionTo, type ProgressionPrefs } from "@/lib/companions";
import type { Campaign, CampaignMessage } from "@/lib/campaign";

export const runtime = "nodejs";
export const maxDuration = 60;

const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

const strings = (v: unknown, max: number): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").map((x) => x.slice(0, 60)).slice(0, max) : [];

function readPrefs(input: unknown): { prefs: ProgressionPrefs; note: string } {
  const o = typeof input === "object" && input !== null ? (input as Record<string, unknown>) : {};
  const priority = strings(o.ability_priority, 6).filter((k): k is AbilityKey =>
    (ABILITY_KEYS as readonly string[]).includes(k),
  );
  return {
    prefs: {
      abilityPriority: priority,
      feats: strings(o.feats, 4),
      subclass: typeof o.subclass === "string" ? o.subclass.slice(0, 80) : undefined,
      fightingStyle: typeof o.fighting_style === "string" ? o.fighting_style.slice(0, 80) : undefined,
      epicBoon: typeof o.epic_boon === "string" ? o.epic_boon.slice(0, 80) : undefined,
      spells: strings(o.spells, 40),
    },
    note: typeof o.note === "string" ? o.note.slice(0, 300) : "",
  };
}

export async function POST(request: Request) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return fail("The server is missing ANTHROPIC_API_KEY.", 500);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("Invalid request.", 400);
  }
  const input = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
  const campaignId = typeof input.campaignId === "string" ? input.campaignId : "";
  const companionId = typeof input.companionId === "string" ? input.companionId : "";
  if (!campaignId || !companionId) return fail("Missing adventure or companion.", 400);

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

  const { data: campaignRow, error: campaignError } = await supabase
    .from("campaigns")
    .select("*")
    .eq("id", campaignId)
    .single();
  if (campaignError || !campaignRow) return fail("Adventure not found.", 404);
  const campaign = campaignRow as Campaign;

  const companions = campaign.notes.companions ?? [];
  const companion = companions.find((c) => c.id === companionId);
  if (!companion) return fail("That companion was not found.", 404);
  const target = campaign.character_sheet.level;
  const sheet = companion.sheet;
  if (sheet.level >= target) return fail(`${sheet.name} is already at your level.`, 400);

  // Ask the AI which way this companion grows
  const classId = getClassLevels(sheet)[0].classId;
  const subclasses = [CLASSES[classId].srdSubclass, ...customSubclassesFor(classId).map((c) => c.name)];
  const roleLabel = typeof input.role === "string" ? input.role : "";
  const roleWish = COMPANION_ROLES[classId].find((r) => r.label === roleLabel)?.wish;
  const scores = ABILITY_KEYS.map((k) => `${k.toUpperCase()} ${sheet.abilities[k].score}`).join(", ");
  const profileLines: string[] = [
            `Companion: ${sheet.name}, a level ${sheet.level} ${sheet.speciesId} ${CLASSES[classId].name} (${sheet.backgroundId} background), growing to level ${target}.`,
            ...(roleWish
              ? [`The player wants this companion to grow into ${roleWish}. Follow this wish when choosing subclass, abilities, feats and spells.`]
              : []),
            `Temperament: ${companion.temperament || "unknown"}`,
            `Backstory: ${(sheet as { backstoryAndPersonality?: string }).backstoryAndPersonality ?? ""}`.slice(0, 1200),
            `Current scores: ${scores}`,
            `Subclass options (chosen at class level 3): ${subclasses.join("; ")}`,
            "Feats available instead of an Ability Score Improvement: Alert, Savage Attacker, Grappler (Strength or Dexterity 13+).",
            "Fighting Style, Epic Boon and spell names must be real SRD names; anything unavailable is ignored.",
  ];
  const client = new Anthropic({ apiKey });

  // Suggest mode: ask up to two follow-up questions, then recommend a subclass. Nothing is saved.
  if (input.mode === "suggest") {
    const answers = Array.isArray(input.answers)
      ? (input.answers as unknown[])
          .filter((x): x is { question: string; answer: string } => {
            const o = x as Record<string, unknown>;
            return !!o && typeof o.question === "string" && typeof o.answer === "string";
          })
          .slice(0, 2)
          .map((x) => ({ question: x.question.slice(0, 200), answer: x.answer.slice(0, 200) }))
      : [];
    const mustRecommend = answers.length >= 2;
    const tools: Anthropic.Tool[] = [
      {
        name: "ask_player",
        description: "Ask the player one short multiple-choice question that helps decide between the subclass options.",
        input_schema: {
          type: "object",
          properties: {
            question: { type: "string" },
            options: { type: "array", items: { type: "string" }, description: "Two or three short answers." },
          },
          required: ["question", "options"],
        },
      },
      {
        name: "recommend_subclass",
        description: "Recommend the best subclass for this companion and how they grow.",
        input_schema: {
          type: "object",
          properties: {
            subclass: { type: "string", description: "Exactly one of the subclass options." },
            reason: { type: "string", description: "One or two plain sentences on why it fits the player's answers." },
            ability_priority: { type: "array", items: { type: "string", enum: ["str", "dex", "con", "int", "wis", "cha"] } },
            feats: { type: "array", items: { type: "string" } },
            fighting_style: { type: "string" },
            epic_boon: { type: "string" },
            spells: { type: "array", items: { type: "string" } },
            note: { type: "string" },
          },
          required: ["subclass", "reason", "ability_priority"],
        },
      },
    ];
    const history = answers.map((x) => `Question: ${x.question}\nPlayer answered: ${x.answer}`).join("\n");
    try {
      const response = await client.messages.create({
        model: MODEL,
        max_tokens: 700,
        system:
          "You are the Dungeon Master helping the player choose a subclass for their companion (D&D 5e 2024 SRD). Use the player's wishes and the companion's temperament. Ask at most two short follow-up questions that tell the subclass options apart, then recommend one subclass. Always call the companion by name (never the generic words your companion), in both the questions and the reason, because the player may have several companions. Reply only by calling a tool.",
        messages: [{ role: "user", content: [...profileLines, history].filter(Boolean).join("\n") }],
        tools: mustRecommend ? tools.filter((t) => t.name === "recommend_subclass") : tools,
        tool_choice: mustRecommend ? { type: "tool", name: "recommend_subclass" } : { type: "any" },
      });
      const use = response.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
      if (use?.name === "ask_player") {
        const o = use.input as { question?: unknown; options?: unknown };
        const options = strings(o.options, 3);
        if (typeof o.question === "string" && options.length >= 2) {
          return NextResponse.json({ type: "question", question: o.question.slice(0, 200), options });
        }
      }
      if (use?.name === "recommend_subclass") {
        const o = use.input as Record<string, unknown>;
        const subclass = typeof o.subclass === "string" && subclasses.includes(o.subclass) ? o.subclass : subclasses[0];
        const reason = typeof o.reason === "string" ? o.reason.slice(0, 400) : "";
        return NextResponse.json({ type: "recommend", subclass, reason, prefs: { ...o, subclass } });
      }
    } catch (e) {
      console.error("Companion subclass suggestion error", e);
    }
    return NextResponse.json({ type: "recommend", subclass: subclasses[0], reason: "", prefs: { ability_priority: [], subclass: subclasses[0] } });
  }

  let prefs: ProgressionPrefs = {};
  let note = "";
  if (input.prefs && typeof input.prefs === "object") {
    // The player already confirmed a recommendation; apply it without asking the AI again
    ({ prefs, note } = readPrefs(input.prefs));
  } else try {
    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 700,
      system:
        "You are the Dungeon Master deciding how a companion character grows as they gain levels (D&D 5e 2024 SRD). Choose what fits their temperament, background and backstory. Reply only by calling choose_progression.",
      messages: [
        {
          role: "user",
          content: profileLines.join("\n"),
        },
      ],
      tools: [
        {
          name: "choose_progression",
          description: "Record how the companion grows.",
          input_schema: {
            type: "object",
            properties: {
              ability_priority: {
                type: "array",
                items: { type: "string", enum: ["str", "dex", "con", "int", "wis", "cha"] },
                description: "Abilities in the order they should be raised with Ability Score Improvements.",
              },
              feats: { type: "array", items: { type: "string" }, description: "Feats to take instead of an increase, in order (optional)." },
              subclass: { type: "string" },
              fighting_style: { type: "string" },
              epic_boon: { type: "string" },
              spells: { type: "array", items: { type: "string" }, description: "Favourite spells and cantrips, best first." },
              note: { type: "string", description: "One short sentence on why they grow this way." },
            },
            required: ["ability_priority", "note"],
          },
        },
      ],
      tool_choice: { type: "tool", name: "choose_progression" },
    });
    const use = response.content.find(
      (b): b is Anthropic.ToolUseBlock => b.type === "tool_use" && b.name === "choose_progression",
    );
    if (use) ({ prefs, note } = readPrefs(use.input));
  } catch (e) {
    // The game still levels the companion with sensible defaults
    console.error("Companion level-up AI error", e);
  }

  // The player may have picked the subclass themselves
  const chosenSubclass = typeof input.subclass === "string" ? input.subclass.slice(0, 80) : "";
  if (chosenSubclass && subclasses.includes(chosenSubclass)) prefs = { ...prefs, subclass: chosenSubclass };

  let result;
  try {
    result = levelCompanionTo(sheet, target, prefs);
  } catch (e) {
    console.error("Companion level-up failed", e);
    return fail(`${sheet.name} could not be levelled up automatically. Try choosing yourself.`, 500);
  }

  const newSheet = { ...result.sheet, xp: Math.max(result.sheet.xp, campaign.character_sheet.xp, xpForLevel(result.sheet.level) ?? 0) };
  const notes = {
    ...campaign.notes,
    companions: companions.map((c) => (c.id === companionId ? { ...c, sheet: newSheet } : c)),
    events: [
      ...(campaign.notes.events ?? []),
      { title: `${newSheet.name} reached level ${newSheet.level}`, details: describeClassLevels(getClassLevels(newSheet)) },
    ].slice(-200),
  };
  const { data: updated, error: updateError } = await supabase
    .from("campaigns")
    .update({ notes, updated_at: new Date().toISOString() })
    .eq("id", campaignId)
    .select("*")
    .single();
  if (updateError || !updated) return fail("Could not save the level up. Please try again.", 500);

  const { data: message } = await supabase
    .from("campaign_messages")
    .insert({
      campaign_id: campaignId,
      role: "dm",
      content: `${newSheet.name} grows to level ${newSheet.level}. ${note} ${result.summary.join(" ")}`.replace(/\s+/g, " ").trim(),
      rolls: [],
    })
    .select("*")
    .single();

  return NextResponse.json({ campaign: updated as Campaign, message: (message as CampaignMessage | null) ?? null });
}
