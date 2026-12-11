/**
 * lib/redo-check.ts
 *
 * Before a turn is redone, a small separate check decides whether the player's complaint is real:
 * the narration must contradict the story so far, the character sheet, or the SRD 5.2.1 rules.
 * Disliking a result, a failed roll, bad luck, or wanting a different outcome never counts.
 */

import Anthropic from "@anthropic-ai/sdk";
import { callCostCents } from "@/lib/cost";
import type { Campaign, UndoSnapshot } from "@/lib/campaign";
import { notesForDm, sheetForDm } from "@/lib/dm-view";

export const MAX_REDO_CHECKS = 2;

const SYSTEM = `You are a strict, fair rules referee for a solo text D&D game that follows the SRD 5.2.1 (2024 rules). A player says the Dungeon Master made a mistake in its latest turn, and wants that turn redone. Decide whether the complaint is a real mistake.

UPHOLD the complaint only when the narration clearly does one of these:
1. Contradicts the story so far: something said earlier in the conversation, the campaign notes, or who and where things are (for example a dead character speaking, an item the character does not have, a place described differently than before).
2. Breaks the SRD rules or the character sheet (for example the wrong effect for a spell, item, or condition, an action the character cannot take, wrong numbers, a creature healed or harmed in a way the rules do not allow, or touch alone producing a result that only magic could).
3. Does not make physical or logical sense in a way a careful reader would call an error.

REJECT the complaint when the player only dislikes what happened: a failed roll, bad luck, a harsh or easy outcome, a death or injury that follows the rules, a twist they did not want, or a different result they would prefer. Dice results shown in the narration were really rolled and are never a mistake. A vague complaint with no clear error is rejected. The DM's creative choices within the rules are not mistakes.

Call the ruling tool. In explanation, write one or two plain sentences for the player: if upheld, say exactly what was wrong so the DM can fix it; if rejected, say why the turn stands.`;

const RULING_TOOL: Anthropic.Tool = {
  name: "ruling",
  description: "Your decision on the player's complaint.",
  input_schema: {
    type: "object",
    properties: {
      upheld: { type: "boolean", description: "True only if the narration really made a mistake." },
      explanation: { type: "string" },
    },
    required: ["upheld", "explanation"],
  },
};

function clip(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n)}…` : s;
}

export async function judgeRedo(args: {
  client: Anthropic;
  model: string;
  campaign: Campaign;
  undo: UndoSnapshot;
  earlier: { role: string; content: string }[];
  narration: string;
  complaint: string;
}): Promise<{ upheld: boolean; explanation: string; costCents: number }> {
  const { client, model, campaign, undo, earlier, narration, complaint } = args;
  const state: Campaign = { ...campaign, character_sheet: undo.sheet, notes: undo.notes };
  const text = [
    "CHARACTER SHEET (before the turn):",
    JSON.stringify(sheetForDm(undo.sheet)),
    "",
    "CAMPAIGN NOTES (before the turn):",
    JSON.stringify(notesForDm(state)),
    `Current scene before the turn: ${undo.scene}`,
    "",
    "THE STORY JUST BEFORE THE TURN:",
    ...earlier.map((m) => `${m.role === "player" ? "PLAYER" : "DM"}: ${clip(m.content, 900)}`),
    "",
    `PLAYER'S ACTION: ${undo.playerText}`,
    "",
    `THE DM'S NARRATION (the turn in question): ${clip(narration, 5000)}`,
    "",
    `PLAYER'S COMPLAINT: ${clip(complaint, 600)}`,
  ].join("\n");

  const response = await client.messages.create({
    model,
    max_tokens: 400,
    system: SYSTEM,
    messages: [{ role: "user", content: text }],
    tools: [RULING_TOOL],
    tool_choice: { type: "tool", name: "ruling" },
  });
  const costCents = callCostCents(model, {
    input: response.usage.input_tokens ?? 0,
    cacheRead: response.usage.cache_read_input_tokens ?? 0,
    cacheWrite: response.usage.cache_creation_input_tokens ?? 0,
    output: response.usage.output_tokens ?? 0,
  });
  const call = response.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
  const out = (call?.input ?? {}) as { upheld?: unknown; explanation?: unknown };
  // If the check gives no clear answer, the turn stands.
  return {
    upheld: out.upheld === true,
    explanation: typeof out.explanation === "string" && out.explanation.trim() ? out.explanation.trim() : "The check found no clear mistake.",
    costCents,
  };
}
