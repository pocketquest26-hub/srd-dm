/**
 * app/api/party/[id]/route.ts
 *
 * GET: the party as the player sees it (and plays the round if it is due).
 * POST { op }: act, vote, chat, start, leave, end, monster dice, DM Assistant requests and the tracker.
 */

import { NextResponse } from "next/server";
import { generateThreat } from "@/lib/threat-generator";
import { ASSISTANT_TOKENS, majority, TIMER_CHOICES, tokensPerPlayer } from "@/lib/party";
import {
  activeMembers,
  applyTimerVotes,
  ASSISTANT_KINDS,
  assistantAsk,
  buildView,
  cleanTracker,
  players,
  resolveRound,
  roundIsDue,
  type PartyRow,
} from "@/lib/party-server";
import { adminClient } from "@/lib/stripe";
import { chargeTokens, readStatus, signedIn } from "@/lib/token-server";
import { tokensEnforced } from "@/lib/tokens";

export const runtime = "nodejs";
export const maxDuration = 60;

function fail(message: string, status: number, extra: Record<string, unknown> = {}) {
  return NextResponse.json({ error: message, ...extra }, { status });
}

async function load(admin: NonNullable<ReturnType<typeof adminClient>>, id: string): Promise<PartyRow | null> {
  const { data } = await admin.from("parties").select("*").eq("id", id).maybeSingle();
  return (data as PartyRow) ?? null;
}

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const who = await signedIn(request);
  if (!who) return fail("You are signed out. Reload the page.", 401);
  const admin = adminClient();
  if (!admin) return fail("Party play is not set up on the server yet (missing database key).", 500);
  let party = await load(admin, id);
  if (!party) return fail("Party not found.", 404);
  const { data: me } = await admin.from("party_members").select("left_at").eq("party_id", id).eq("user_id", who.user.id).maybeSingle();
  if (!me || (me as { left_at: string | null }).left_at) return fail("You are not in this party.", 403);

  let roundError: string | null = null;
  if (await roundIsDue(admin, party)) {
    roundError = await resolveRound(admin, party);
    party = (await load(admin, id)) ?? party;
  }
  return NextResponse.json({ party: await buildView(admin, party, who.user.id), roundError });
}

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const who = await signedIn(request);
  if (!who) return fail("You are signed out. Reload the page.", 401);
  const admin = adminClient();
  if (!admin) return fail("Party play is not set up on the server yet (missing database key).", 500);
  let party = await load(admin, id);
  if (!party) return fail("Party not found.", 404);
  const members = await activeMembers(admin, id);
  const me = members.find((m) => m.user_id === who.user.id);
  if (!me) return fail("You are not in this party.", 403);
  const isHost = party.host_id === who.user.id;
  const ps = players(members, party);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail("Bad request.", 400);
  }
  const op = body.op;
  const text = (k: string, n: number) => (typeof body[k] === "string" ? (body[k] as string).trim().slice(0, n) : "");
  const done = async (roundError: string | null = null) => {
    const fresh = (await load(admin, id)) ?? party!;
    return NextResponse.json({ party: await buildView(admin, fresh, who.user.id), roundError });
  };
  /** After any change that could finish the round, play it if it is due. */
  const settle = async () => {
    const fresh = (await load(admin, id)) ?? party!;
    return (await roundIsDue(admin, fresh)) ? resolveRound(admin, fresh) : null;
  };

  if (op === "chat") {
    const msg = text("text", 500);
    if (!msg) return fail("Write a message first.", 400);
    await admin.from("party_messages").insert({ party_id: id, round: party.round, kind: "chat", user_id: who.user.id, author: me.character_name, content: msg });
    return done();
  }

  if (op === "leave") {
    if (isHost) return fail("The host ends the party instead of leaving it.", 400);
    await admin.from("party_members").update({ left_at: new Date().toISOString() }).eq("party_id", id).eq("user_id", who.user.id);
    await admin.from("party_messages").insert({ party_id: id, round: party.round, kind: "system", author: "", content: `${me.character_name} left the party. Their hero keeps everything gained.` });
    return NextResponse.json({ left: true });
  }

  if (op === "end") {
    if (!isHost) return fail("Only the host can end the party.", 403);
    await admin.from("parties").update({ status: "ended", updated_at: new Date().toISOString() }).eq("id", id);
    await admin.from("party_members").update({ left_at: new Date().toISOString() }).eq("party_id", id).is("left_at", null);
    return NextResponse.json({ ended: true });
  }

  if (op === "start") {
    if (!isHost) return fail("Only the host can start the adventure.", 403);
    if (party.status !== "lobby") return done();
    if (party.mode === "assistant") {
      await admin.from("parties").update({ status: "active", round: 1, round_started_at: new Date().toISOString() }).eq("id", id);
      return done();
    }
    if (ps.length === 0) return fail("At least one hero must be in the party.", 400);
    const situation = generateThreat(party.settings?.situationId ?? null);
    const { data } = await admin
      .from("parties")
      .update({
        status: "active",
        round: 0,
        state: { ...(party.state ?? {}), situationFull: situation, scene: "The heroes meet." },
        updated_at: new Date().toISOString(),
      })
      .eq("id", id)
      .eq("status", "lobby")
      .select("*")
      .maybeSingle();
    if (!data) return done();
    party = data as PartyRow;
    const err = await resolveRound(admin, party, { opening: true });
    return done(err);
  }

  if (party.status === "ended") return fail("This party has ended.", 409);

  if (op === "act") {
    if (party.mode === "assistant") return fail("In the DM Assistant, the Dungeon Master runs the game at the table.", 400);
    if (party.status !== "active") return fail("The host has not started the adventure yet.", 409);
    if (!me.campaign_id) return fail("Only players with a hero can act.", 400);
    const content = text("text", 1500);
    if (!content) return fail("Write what your hero does.", 400);
    if (party.resolving_since) return fail("The Dungeon Master is narrating this round. Wait a moment.", 409);
    if (tokensEnforced()) {
      const status = await readStatus(who.supabase);
      const need = tokensPerPlayer(ps.length);
      if (status && !status.is_owner && status.balance < need) {
        return fail("You are out of tokens. Get more on the Tokens page to keep playing.", 402, { code: "no_tokens" });
      }
    }
    await admin.from("party_actions").upsert({ party_id: id, round: party.round, user_id: who.user.id, content, dice: text("dice", 300) });
    return done(await settle());
  }

  if (op === "unact") {
    await admin.from("party_actions").delete().eq("party_id", id).eq("round", party.round).eq("user_id", who.user.id);
    return done();
  }

  if (op === "monster_dice") {
    if (!isHost) return fail("Only the host rolls for monsters.", 403);
    await admin.from("parties").update({ state: { ...(party.state ?? {}), monsterDice: { round: party.round, text: text("text", 300) } } }).eq("id", id);
    return done();
  }

  if (op === "vote_end") {
    if (!me.campaign_id) return fail("Only players with a hero can vote.", 400);
    if (body.on === false) await admin.from("party_votes").delete().eq("party_id", id).eq("kind", "end").eq("round", party.round).eq("user_id", who.user.id);
    else await admin.from("party_votes").upsert({ party_id: id, kind: "end", round: party.round, user_id: who.user.id, value: 1 });
    const { data: acts } = await admin.from("party_actions").select("user_id").eq("party_id", id).eq("round", party.round);
    const { data: votes } = await admin.from("party_votes").select("user_id").eq("party_id", id).eq("kind", "end").eq("round", party.round);
    if ((votes ?? []).length >= majority(ps.length) && (acts ?? []).length === 0) {
      return done("Most of the party voted to end the round, but nobody has acted yet. Someone needs to act first.");
    }
    return done(await settle());
  }

  if (op === "vote_timer") {
    if (!me.campaign_id && party.mode !== "assistant") return fail("Only players with a hero can vote.", 400);
    const value = typeof body.value === "number" ? body.value : -1;
    if (!TIMER_CHOICES.some((t) => t.seconds === value)) return fail("Pick one of the timer lengths.", 400);
    await admin.from("party_votes").upsert({ party_id: id, kind: "timer", round: 0, user_id: who.user.id, value });
    party = await applyTimerVotes(admin, party);
    return done(await settle());
  }

  if (op === "ask") {
    if (party.mode !== "assistant" || !isHost) return fail("Only the Dungeon Master can use the assistant.", 403);
    const kind = typeof body.kind === "string" && ASSISTANT_KINDS[body.kind] ? body.kind : "other";
    const prompt = text("text", 1500);
    if (!prompt) return fail("Write what you need.", 400);
    if (tokensEnforced()) {
      const status = await readStatus(who.supabase);
      if (status && !status.is_owner && status.balance < ASSISTANT_TOKENS) {
        return fail("You are out of tokens. Get more on the Tokens page.", 402, { code: "no_tokens" });
      }
    }
    const result = await assistantAsk(admin, party, kind, prompt);
    if ("error" in result) return fail(result.error, 502);
    await admin.from("party_messages").insert([
      { party_id: id, round: party.round, kind: "chat", user_id: who.user.id, author: "You asked", content: prompt },
      { party_id: id, round: party.round, kind: "assistant", user_id: who.user.id, author: "Assistant", content: result.text },
    ]);
    if (tokensEnforced()) await chargeTokens(who.supabase, ASSISTANT_TOKENS, "assistant");
    return done();
  }

  if (op === "settings") {
    if (!isHost) return fail("Only the host can change the dice options.", 403);
    const r = body.settings && typeof body.settings === "object" ? (body.settings as Record<string, unknown>) : {};
    const next = { ...(party.settings ?? {}) } as Record<string, unknown>;
    for (const k of ["rollPlayers", "rollMonsters", "showMonsterRolls", "autoInitPlayers", "autoInitMonsters"]) {
      if (typeof r[k] === "boolean") next[k] = r[k];
    }
    await admin.from("parties").update({ settings: next, updated_at: new Date().toISOString() }).eq("id", id);
    await admin.from("party_messages").insert({ party_id: id, round: party.round, kind: "system", author: "", content: "The host changed the dice options." });
    return done();
  }

  if (op === "tracker") {
    if (!isHost) return fail("Only the Dungeon Master can change the tracker.", 403);
    const tracker = cleanTracker(body.tracker);
    if (!tracker) return fail("Bad tracker.", 400);
    await admin.from("parties").update({ state: { ...(party.state ?? {}), tracker }, updated_at: new Date().toISOString() }).eq("id", id);
    return done();
  }

  return fail("Unknown request.", 400);
}
