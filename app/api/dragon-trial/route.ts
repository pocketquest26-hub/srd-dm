import { NextResponse } from "next/server";
import { readStatus, signedIn, toInfo } from "@/lib/token-server";

export const runtime = "nodejs";

/** Starts the player's one free week of Dragon Access. The database decides whether they can have it. */
export async function POST(request: Request) {
  const who = await signedIn(request);
  if (!who) return NextResponse.json({ error: "You are signed out. Reload the page." }, { status: 401 });
  if (who.user.is_anonymous || !who.user.email) {
    return NextResponse.json({ error: "Save your account with an email first, then start your free trial." }, { status: 403 });
  }
  const { data, error } = await who.supabase.rpc("start_dragon_trial");
  if (error) return NextResponse.json({ error: "Could not start your free trial. Please try again." }, { status: 502 });
  if (!(data as { ok?: boolean } | null)?.ok) {
    return NextResponse.json({ error: "The free trial is for new emails, one time only, and for players who do not already have Dragon Access." }, { status: 409 });
  }
  return NextResponse.json({ ok: true, info: await toInfo(await readStatus(who.supabase), who.user) });
}
