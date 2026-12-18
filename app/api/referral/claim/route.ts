import { NextResponse } from "next/server";
import { signedIn } from "@/lib/token-server";

export const runtime = "nodejs";

/** A new player who came through a friend's link asks for the share reward. */
export async function POST(request: Request) {
  const who = await signedIn(request);
  if (!who) return NextResponse.json({ error: "You are signed out." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { code?: unknown };
  const code = typeof body.code === "string" ? body.code.slice(0, 20) : "";
  if (!code) return NextResponse.json({ status: "rejected", why: "bad_code" });
  const { data, error } = await who.supabase.rpc("claim_referral", { p_code: code });
  if (error || !data) return NextResponse.json({ status: "pending", why: "error" });
  return NextResponse.json(data);
}
