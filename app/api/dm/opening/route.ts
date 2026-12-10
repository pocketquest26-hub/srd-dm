/**
 * app/api/dm/opening/route.ts
 *
 * Writes the opening scene of a brand-new adventure from the character's backstory,
 * and saves it as the first Dungeon Master message. Does nothing if the story has started.
 */

import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { buildSystemBlocks, openingRequest } from "@/lib/dm-prompt";
import type { Campaign, CampaignMessage } from "@/lib/campaign";
import { getClock, TIMES, type TimeOfDay } from "@/lib/world-clock";

export const runtime = "nodejs";
export const maxDuration = 60;

const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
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
  if (!campaignId) return fail("Missing campaign.", 400);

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

  const { data: campaignRow, error: campaignError } = await supabase
    .from("campaigns")
    .select("*")
    .eq("id", campaignId)
    .single();
  if (campaignError || !campaignRow) return fail("Adventure not found.", 404);
  const campaign = campaignRow as Campaign;

  // Only for adventures that have not started: if any message exists, return the story as it is.
  const { data: existing } = await supabase
    .from("campaign_messages")
    .select("*")
    .eq("campaign_id", campaignId)
    .order("seq", { ascending: true })
    .limit(300);
  if ((existing ?? []).length > 0) {
    return NextResponse.json({ campaign, messages: existing });
  }

  const client = new Anthropic({ apiKey });
  let text = "";
  let truncated = false;
  try {
    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 4000,
      system: buildSystemBlocks(campaign, "(The adventure has not started yet. You are about to write its opening scene.)"),
      messages: [{ role: "user", content: openingRequest() }],
    });
    console.log(
      "DM opening usage",
      JSON.stringify({
        input: response.usage.input_tokens,
        cache_read: response.usage.cache_read_input_tokens,
        cache_write: response.usage.cache_creation_input_tokens,
        output: response.usage.output_tokens,
      }),
    );
    truncated = response.stop_reason === "max_tokens";
    text = response.content
      .filter((block): block is Anthropic.TextBlock => block.type === "text")
      .map((block) => block.text)
      .join("\n")
      .trim();
  } catch (e) {
    console.error("Anthropic opening error", e);
    return fail("The Dungeon Master could not write the opening. Please try again.", 502);
  }

  // Expected: "SCENE: label" on the first line, then the narration.
  let scene = campaign.current_scene;
  let narration = text;
  let time: TimeOfDay | null = null;
  const match = text.match(/^\s*SCENE:\s*(.+?)\s*\n+(?:\s*TIME:\s*(\w+)\s*\n+)?([\s\S]*)$/i);
  if (match) {
    scene = match[1].slice(0, 120);
    const t = (match[2] ?? "").toLowerCase();
    if (TIMES.includes(t as TimeOfDay)) time = t as TimeOfDay;
    narration = match[3].trim();
  }
  // If the reply hit the length limit, cut back to the last complete sentence instead of showing half a word.
  if (truncated) {
    const end = Math.max(narration.lastIndexOf(". "), narration.lastIndexOf(".\n"), narration.lastIndexOf("!"), narration.lastIndexOf("?"), narration.endsWith(".") ? narration.length - 1 : -1);
    if (end > 200) narration = narration.slice(0, end + 1).trim();
  }
  narration = narration.replace(/[\u27E6\u27E7]/g, "").replace(/\{\{\s*roll:\d+\s*\}\}/gi, "");
  if (narration.length < 40) return fail("The Dungeon Master gave an unusable opening. Please try again.", 502);

  const { data: updatedRow, error: updateError } = await supabase
    .from("campaigns")
    .update({
      current_scene: scene,
      last_narration: narration,
      notes: { ...campaign.notes, clock: { ...getClock(campaign.notes), ...(time ? { time } : {}) } },
      updated_at: new Date().toISOString(),
    })
    .eq("id", campaignId)
    .select("*")
    .single();
  if (updateError || !updatedRow) return fail("Could not save the opening. Please try again.", 500);

  const { data: saved, error: messageError } = await supabase
    .from("campaign_messages")
    .insert({ campaign_id: campaignId, user_id: user.id, role: "dm", content: narration, rolls: [] })
    .select("*");
  if (messageError) return fail("Could not save the opening. Please try again.", 500);

  return NextResponse.json({ campaign: updatedRow, messages: (saved ?? []) as CampaignMessage[] });
}
