import { NextResponse } from "next/server";
import { fulfillSession, stripe, stripeReady, sub, text, type Obj } from "@/lib/stripe";
import { readStatus, signedIn, toInfo } from "@/lib/token-server";

export const runtime = "nodejs";

/** Called when the player comes back from checkout: checks the payment with Stripe and adds the tokens (safe to repeat). */
export async function POST(request: Request) {
  if (!stripeReady()) return NextResponse.json({ error: "Payments are not available yet." }, { status: 503 });
  const who = await signedIn(request);
  if (!who) return NextResponse.json({ error: "You are signed out." }, { status: 401 });
  let sessionId = "";
  try {
    const body = (await request.json()) as { session_id?: string };
    sessionId = String(body.session_id ?? "");
  } catch {
    /* handled below */
  }
  if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return NextResponse.json({ error: "Invalid checkout." }, { status: 400 });
  try {
    const session = await stripe<Obj>("GET", `/checkout/sessions/${sessionId}`);
    if ((text(session, "client_reference_id") || text(sub(session, "metadata"), "user_id")) !== who.user.id) {
      return NextResponse.json({ error: "That checkout belongs to a different account." }, { status: 403 });
    }
    const result = await fulfillSession(session);
    const info = await toInfo(await readStatus(who.supabase), who.user);
    return NextResponse.json({ ...result, info }, { status: result.ok ? 200 : 202 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Could not check the payment." }, { status: 502 });
  }
}
