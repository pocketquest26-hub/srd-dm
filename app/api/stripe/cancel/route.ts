import { NextResponse } from "next/server";
import { stripe, stripeReady, sub, text, type Obj } from "@/lib/stripe";
import { readStatus, signedIn } from "@/lib/token-server";

export const runtime = "nodejs";

/** Ends the player's subscriptions right away. Used just before an account is deleted. */
export async function POST(request: Request) {
  const who = await signedIn(request);
  if (!who) return NextResponse.json({ error: "You are signed out." }, { status: 401 });
  if (!stripeReady()) return NextResponse.json({ ok: true, canceled: 0 });
  const status = await readStatus(who.supabase);
  if (!status) return NextResponse.json({ error: "Could not check your subscription." }, { status: 502 });
  if (!status.customer_id) return NextResponse.json({ ok: true, canceled: 0 });
  try {
    const list = await stripe<{ data: Obj[] }>("GET", "/subscriptions", { customer: status.customer_id, limit: 100 });
    const mine = list.data.filter((s) => text(sub(s, "metadata"), "user_id") === who.user.id);
    for (const s of mine) await stripe("DELETE", `/subscriptions/${text(s, "id")}`);
    return NextResponse.json({ ok: true, canceled: mine.length });
  } catch (e) {
    console.error("Cancel before delete failed", e);
    return NextResponse.json({ error: "Could not cancel your subscription." }, { status: 502 });
  }
}
