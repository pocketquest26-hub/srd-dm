/**
 * app/api/party/route.ts
 *
 * GET: the signed-in player's parties.
 * POST { op: "create" | "join" }: start a party or join one with an invite code.
 */

import { NextResponse } from "next/server";
import { randomInt } from "node:crypto";
import type { Campaign } from "@/lib/campaign";
import { DEFAULT_SETTINGS, MAX_PARTY_SIZE, type PartyMode, type PartySettings } from "@/lib/party";
import { activeMembers, partyOfCampaign, type PartyRow } from "@/lib/party-server";
import { adminClient } from "@/lib/stripe";
import { readStatus, signedIn } from "@/lib/token-server";
import { tokensEnforced } from "@/lib/tokens";

export const runtime = "nodejs";

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

const CODE_LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function newCode(): string {
  return Array.from({ length: 6 }, () => CODE_LETTERS[randomInt(CODE_LETTERS.length)]).join("");
}

function cleanSettings(mode: PartyMode, raw: unknown): PartySettings {
  const base = DEFAULT_SETTINGS[mode];
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const bool = (k: keyof PartySettings) => (typeof r[k] === "boolean" ? (r[k] as boolean) : (base[k] as boolean));
  return {
    rollPlayers: bool("rollPlayers"),
    rollMonsters: bool("rollMonsters"),
    showMonsterRolls: bool("showMonsterRolls"),
    autoInitPlayers: bool("autoInitPlayers"),
    autoInitMonsters: bool("autoInitMonsters"),
    situationId: typeof r.situationId === "string" && r.situationId !== "random" ? r.situationId.slice(0, 60) : null,
  };
}

/** Checks that a hero belongs to the player, is free to join, and (for dragons) that Dragon Access is on. */
async function checkHero(
  admin: NonNullable<ReturnType<typeof adminClient>>,
  who: NonNullable<Awaited<ReturnType<typeof signedIn>>>,
  campaignId: string,
): Promise<{ campaign: Campaign } | { error: string; status: number }> {
  const { data } = await admin.from("campaigns").select("*").eq("id", campaignId).eq("user_id", who.user.id).maybeSingle();
  if (!data) return { error: "That hero was not found on your account.", status: 404 };
  const campaign = data as Campaign;
  const busy = await partyOfCampaign(admin, campaignId);
  if (busy) return { error: `${campaign.character_sheet.name} is already in the party "${busy.name}". Leave it first.`, status: 409 };
  if (campaign.character_sheet.dragon && tokensEnforced()) {
    const status = await readStatus(who.supabase);
    if (status && !status.is_owner && !status.dragon_active) return { error: "Dragon heroes need Dragon Access. Get it on the Tokens page.", status: 402 };
  }
  return { campaign };
}

export async function GET(request: Request) {
  const who = await signedIn(request);
  if (!who) return fail("You are signed out. Reload the page.", 401);
  const admin = adminClient();
  if (!admin) return fail("Party play is not set up on the server yet (missing database key).", 500);
  const { data: mine } = await admin.from("party_members").select("party_id").eq("user_id", who.user.id).is("left_at", null);
  const ids = ((mine ?? []) as { party_id: string }[]).map((m) => m.party_id);
  if (ids.length === 0) return NextResponse.json({ parties: [] });
  const { data } = await admin.from("parties").select("id, name, mode, status, invite_code, host_id, updated_at").in("id", ids).neq("status", "ended").order("updated_at", { ascending: false });
  return NextResponse.json({
    parties: ((data ?? []) as { id: string; name: string; mode: PartyMode; status: string; invite_code: string; host_id: string }[]).map((p) => ({
      id: p.id,
      name: p.name,
      mode: p.mode,
      status: p.status,
      inviteCode: p.invite_code,
      isHost: p.host_id === who.user.id,
    })),
  });
}

export async function POST(request: Request) {
  const who = await signedIn(request);
  if (!who) return fail("You are signed out. Reload the page.", 401);
  if (who.user.is_anonymous || !who.user.email) return fail("Please make an account first (Save your account on the home page) to play in a party.", 403);
  const admin = adminClient();
  if (!admin) return fail("Party play is not set up on the server yet (missing database key).", 500);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail("Bad request.", 400);
  }
  const campaignId = typeof body.campaignId === "string" && body.campaignId ? body.campaignId : null;

  if (body.op === "create") {
    const mode: PartyMode = body.mode === "table" || body.mode === "assistant" ? body.mode : "online";
    const name = (typeof body.name === "string" ? body.name.trim() : "").slice(0, 60) || "Our Party";
    const timer = typeof body.timerSeconds === "number" ? Math.max(0, Math.min(86400, Math.round(body.timerSeconds))) : mode === "online" ? 300 : 0;
    let heroName = "";
    if (campaignId && mode !== "assistant") {
      const hero = await checkHero(admin, who, campaignId);
      if ("error" in hero) return fail(hero.error, hero.status);
      heroName = hero.campaign.character_sheet.name;
    }
    let party: PartyRow | null = null;
    for (let i = 0; i < 5 && !party; i++) {
      const { data } = await admin
        .from("parties")
        .insert({ host_id: who.user.id, mode, name, invite_code: newCode(), settings: cleanSettings(mode, body.settings), timer_seconds: timer })
        .select("*")
        .maybeSingle();
      party = (data as PartyRow) ?? null;
    }
    if (!party) return fail("Could not create the party. Please try again.", 500);
    await admin.from("party_members").insert({
      party_id: party.id,
      user_id: who.user.id,
      campaign_id: mode === "assistant" ? null : campaignId,
      character_name: mode === "assistant" ? "Dungeon Master" : heroName || "Host",
      is_host: true,
    });
    return NextResponse.json({ id: party.id });
  }

  if (body.op === "join") {
    const code = (typeof body.code === "string" ? body.code : "").trim().toUpperCase();
    const { data } = await admin.from("parties").select("*").eq("invite_code", code).maybeSingle();
    const party = data as PartyRow | null;
    if (!party || party.status === "ended") return fail("No open party has that code.", 404);
    const { data: existing } = await admin.from("party_members").select("*").eq("party_id", party.id).eq("user_id", who.user.id).maybeSingle();
    if (existing && !(existing as { left_at: string | null }).left_at) return NextResponse.json({ id: party.id });
    if (!campaignId) return fail("Pick the hero you want to bring.", 400);
    const members = await activeMembers(admin, party.id);
    if (members.filter((m) => m.campaign_id).length >= MAX_PARTY_SIZE) return fail(`This party is full (${MAX_PARTY_SIZE} heroes).`, 409);
    const hero = await checkHero(admin, who, campaignId);
    if ("error" in hero) return fail(hero.error, hero.status);
    await admin.from("party_members").upsert({
      party_id: party.id,
      user_id: who.user.id,
      campaign_id: campaignId,
      character_name: hero.campaign.character_sheet.name,
      is_host: false,
      joined_at: new Date().toISOString(),
      left_at: null,
    });
    await admin.from("party_messages").insert({
      party_id: party.id,
      round: party.round,
      kind: "system",
      author: "",
      content: `${hero.campaign.character_sheet.name} joined the party.`,
    });
    return NextResponse.json({ id: party.id });
  }

  return fail("Unknown request.", 400);
}
