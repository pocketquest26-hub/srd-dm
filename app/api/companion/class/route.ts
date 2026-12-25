/**
 * app/api/companion/class/route.ts
 *
 * The player chooses a new companion's class from the two the story offered. The game rebuilds the companion
 * as that class (same name, story, level and gear) and clears the pending choice.
 */

import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { isClassId } from "@/lib/companions";
import { reclassCompanion } from "@/lib/dm-state";
import type { Campaign, CampaignMessage } from "@/lib/campaign";
import { CLASSES } from "@/lib/srd-data";

export const runtime = "nodejs";
export const maxDuration = 30;

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail("Invalid request.", 400);
  }
  const input = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
  const campaignId = typeof input.campaignId === "string" ? input.campaignId : "";
  const companionId = typeof input.companionId === "string" ? input.companionId : "";
  const classId = typeof input.classId === "string" ? input.classId : "";
  if (!campaignId || !companionId || !classId) return fail("Missing adventure, companion or class.", 400);

  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return fail("You are signed out. Reload the page.", 401);

  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userError } = await supabase.auth.getUser(token);
  if (userError || !userData.user) return fail("You are signed out. Reload the page.", 401);

  const { data: row, error: rowError } = await supabase.from("campaigns").select("*").eq("id", campaignId).single();
  if (rowError || !row) return fail("Adventure not found.", 404);
  const campaign = row as Campaign;

  const pending = (campaign.notes.classChoice ?? []).find((x) => x.companionId === companionId);
  if (!pending) return fail("There is no class choice waiting for this companion.", 400);
  if (!isClassId(classId) || !pending.options.includes(classId)) return fail("That class was not one of the choices.", 400);

  const companions = campaign.notes.companions ?? [];
  const companion = companions.find((c) => c.id === companionId);
  if (!companion) return fail("That companion was not found.", 404);

  let rebuilt = companion;
  if (companion.sheet.classId !== classId) {
    const next = reclassCompanion(companion, classId);
    if (!next) return fail(`${companion.sheet.name} could not be rebuilt as a ${CLASSES[classId].name}.`, 500);
    rebuilt = next;
  }

  const remaining = (campaign.notes.classChoice ?? []).filter((x) => x.companionId !== companionId);
  const notes = {
    ...campaign.notes,
    companions: companions.map((c) => (c.id === companionId ? rebuilt : c)),
    ...(remaining.length > 0 ? { classChoice: remaining } : {}),
  };
  if (remaining.length === 0) delete (notes as { classChoice?: unknown }).classChoice;

  const { data: updated, error: updateError } = await supabase
    .from("campaigns")
    .update({ notes, updated_at: new Date().toISOString() })
    .eq("id", campaignId)
    .select("*")
    .single();
  if (updateError || !updated) return fail("Could not save the class. Please try again.", 500);

  const { data: message } = await supabase
    .from("campaign_messages")
    .insert({
      campaign_id: campaignId,
      role: "dm",
      content: `${rebuilt.sheet.name} is a ${CLASSES[classId].name}.`,
      rolls: [],
    })
    .select("*")
    .single();

  return NextResponse.json({ campaign: updated as Campaign, message: (message as CampaignMessage | null) ?? null });
}
