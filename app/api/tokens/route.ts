import { NextResponse } from "next/server";
import { readStatus, signedIn, toInfo } from "@/lib/token-server";

export const runtime = "nodejs";

/** The signed-in player's token balance and plan. */
export async function GET(request: Request) {
  const who = await signedIn(request);
  if (!who) return NextResponse.json({ error: "You are signed out." }, { status: 401 });
  const raw = await readStatus(who.supabase);
  return NextResponse.json(await toInfo(raw, who.user));
}
