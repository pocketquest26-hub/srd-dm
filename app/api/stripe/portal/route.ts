import { NextResponse } from "next/server";
import { stripe, stripeReady } from "@/lib/stripe";
import { readStatus, signedIn } from "@/lib/token-server";

export const runtime = "nodejs";

/** Opens Stripe's page where a subscriber can cancel or update their card. */
export async function POST(request: Request) {
  if (!stripeReady()) return NextResponse.json({ error: "Payments are not available yet." }, { status: 503 });
  const who = await signedIn(request);
  if (!who) return NextResponse.json({ error: "You are signed out." }, { status: 401 });
  const status = await readStatus(who.supabase);
  if (!status?.customer_id) return NextResponse.json({ error: "You have no subscription to manage." }, { status: 404 });
  const origin = request.headers.get("origin") ?? new URL(request.url).origin;
  try {
    const session = await stripe<{ url?: string }>("POST", "/billing_portal/sessions", {
      customer: status.customer_id,
      return_url: `${origin}/tokens`,
    });
    if (!session.url) throw new Error("No page returned.");
    return NextResponse.json({ url: session.url });
  } catch {
    return NextResponse.json(
      { error: "Could not open the subscription page here. If you bought through Link, manage your subscription at link.com.", link: "https://link.com" },
      { status: 502 },
    );
  }
}
