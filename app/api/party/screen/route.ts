/**
 * app/api/party/screen/route.ts
 *
 * The big shared screen in Table Mode (a TV, laptop or tablet), opened with the party's join code.
 * It needs no sign-in, so it shows only the story, the scene and who has acted.
 */

import { NextResponse } from "next/server";
import { activeMembers, players, roundIsDue, resolveRound, type PartyRow } from "@/lib/party-server";
import { adminClient } from "@/lib/stripe";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(request: Request) {
  const code = (new URL(request.url).searchParams.get("code") ?? "").trim().toUpperCase();
  const admin = adminClient();
  if (!admin) return NextResponse.json({ error: "Party play is not set up on the server yet." }, { status: 500 });
  const { data } = await admin.from("parties").select("*").eq("invite_code", code).maybeSingle();
  let party = data as PartyRow | null;
  if (!party || party.status === "ended") return NextResponse.json({ error: "No open party has that code." }, { status: 404 });
  if (await roundIsDue(admin, party)) {
    await resolveRound(admin, party);
    const { data: fresh } = await admin.from("parties").select("*").eq("id", party.id).maybeSingle();
    party = (fresh as PartyRow) ?? party;
  }
  const members = players(await activeMembers(admin, party.id), party);
  const { data: acts } = await admin.from("party_actions").select("user_id").eq("party_id", party.id).eq("round", party.round);
  const acted = new Set(((acts ?? []) as { user_id: string }[]).map((a) => a.user_id));
  const { data: msgs } = await admin
    .from("party_messages")
    .select("id, kind, author, content")
    .eq("party_id", party.id)
    .in("kind", ["dm", "player", "system"])
    .order("id", { ascending: false })
    .limit(30);
  return NextResponse.json({
    name: party.name,
    status: party.status,
    round: party.round,
    scene: party.state?.scene ?? "",
    roundStartedAt: party.round_started_at,
    timerSeconds: party.timer_seconds,
    serverTime: new Date().toISOString(),
    resolving: Boolean(party.resolving_since),
    heroes: members.map((m) => ({ name: m.character_name, acted: acted.has(m.user_id) })),
    messages: ((msgs ?? []) as { id: number; kind: string; author: string; content: string }[]).reverse(),
  });
}
