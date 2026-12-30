import { NextResponse } from "next/server";
import { customerFor, stripe, stripeReady, priceIdFor } from "@/lib/stripe";
import { readStatus, signedIn } from "@/lib/token-server";
import { DRAGON_ADDON, DRAGON_ALONE, PACKS, PLANS } from "@/lib/tokens";

export const runtime = "nodejs";

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

/** Starts a Stripe Checkout for a token pack, a monthly plan (with or without Dragon Access) or Dragon Access alone. */
export async function POST(request: Request) {
  if (!stripeReady()) return fail("Payments are not available yet.", 503);
  const who = await signedIn(request);
  if (!who) return fail("You are signed out. Reload the page.", 401);
  if (who.user.is_anonymous || !who.user.email) return fail("Please create an account first (Save your account on the home page), then buy tokens.", 403);

  let body: { key?: string; addDragon?: boolean; embedded?: boolean } = {};
  try {
    body = await request.json();
  } catch {
    return fail("Invalid request.", 400);
  }
  const key = String(body.key ?? "");
  const pack = PACKS.find((p) => p.key === key);
  const plan = PLANS.find((p) => p.key === key);
  const dragonAlone = key === DRAGON_ALONE.key;
  if (!pack && !plan && !dragonAlone) return fail("Unknown item.", 400);

  const status = await readStatus(who.supabase);
  if ((plan || dragonAlone) && status?.subscription_status === "active") {
    return fail("You already have a monthly plan. Use Manage subscription to change or cancel it.", 409);
  }

  // Players with free Dragon Access never pay for it.
  if (dragonAlone && status?.dragon_active) return fail("You already have Dragon Access.", 409);

  const origin = request.headers.get("origin") ?? new URL(request.url).origin;
  const meta: Record<string, string> = { user_id: who.user.id };
  const params: Record<string, unknown> = {
    success_url: `${origin}/tokens?paid=1&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/tokens?canceled=1`,
    client_reference_id: who.user.id,
  };
  if (process.env.STRIPE_MANAGED_PAYMENTS === "true") params.managed_payments = { enabled: true };

  try {
    params.customer = await customerFor(who.user.id, who.user.email, status?.customer_id);
    if (pack) {
      meta.tokens = String(pack.tokens);
      meta.kind = "pack";
      params.mode = "payment";
      params.line_items = [{ price: await priceIdFor(pack.key), quantity: 1 }];
      params.metadata = meta;
      params.payment_intent_data = { metadata: meta };
      // Lets the player save their card, and offers it again next time.
      params.saved_payment_method_options = { payment_method_save: "enabled", allow_redisplay_filters: ["always", "limited"] };
    } else {
      const items = [{ price: await priceIdFor(plan ? plan.key : DRAGON_ALONE.key), quantity: 1 }];
      const withDragon = dragonAlone || (Boolean(body.addDragon) && !status?.dragon_active);
      if (plan && withDragon) items.push({ price: await priceIdFor(DRAGON_ADDON.key), quantity: 1 });
      meta.tokens = String(plan ? plan.tokens : 0);
      meta.dragon = withDragon ? "1" : "0";
      meta.kind = "subscription";
      params.mode = "subscription";
      params.line_items = items;
      params.metadata = meta;
      params.subscription_data = { metadata: meta };
    }
    // Token packs open in a box on our own page. If that is not possible, the player goes to Stripe's page instead.
    if (pack && body.embedded) {
      try {
        const { success_url, cancel_url: _unused, ...rest } = params;
        void _unused;
        const box = await stripe<{ id: string; client_secret?: string }>("POST", "/checkout/sessions", {
          ...rest,
          ui_mode: "embedded_page",
          redirect_on_completion: "if_required",
          return_url: success_url,
        });
        if (box.client_secret) return NextResponse.json({ clientSecret: box.client_secret, sessionId: box.id });
      } catch (e) {
        console.error("Embedded checkout failed", e);
      }
    }
    const session = await stripe<{ url?: string }>("POST", "/checkout/sessions", params);
    if (!session.url) return fail("Stripe did not return a checkout page.", 502);
    return NextResponse.json({ url: session.url });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Could not start checkout.", 502);
  }
}
