import { NextResponse } from "next/server";
import { adminClient, priceIdFor, stripe, stripeReady, sub, text, type Obj } from "@/lib/stripe";
import { readStatus, signedIn, toInfo } from "@/lib/token-server";
import { DRAGON_ADDON, DRAGON_ALONE } from "@/lib/tokens";

export const runtime = "nodejs";

/** A price shown to the player stays good for this many seconds. */
const QUOTE_SECONDS = 15 * 60;

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

/**
 * Adds Dragon Access to the player's current monthly plan.
 * Without "confirm" it only returns the price. With "confirm" it charges the saved card and turns Dragon Access on.
 */
export async function POST(request: Request) {
  if (!stripeReady()) return fail("Payments are not available yet.", 503);
  const who = await signedIn(request);
  if (!who) return fail("You are signed out. Reload the page.", 401);

  let body: { confirm?: boolean; date?: number } = {};
  try {
    body = await request.json();
  } catch {
    return fail("Invalid request.", 400);
  }

  const status = await readStatus(who.supabase);
  if (status?.subscription_status !== "active") return fail("You do not have a monthly plan to add this to.", 409);
  if (status.dragon_active) return fail("You already have Dragon Access.", 409);
  const { data: account } = await who.supabase.from("token_accounts").select("stripe_subscription_id").eq("user_id", who.user.id).maybeSingle();
  const subId = text(account, "stripe_subscription_id");
  if (!subId) return fail("Your monthly plan was not found.", 404);

  try {
    const plan = await stripe<Obj>("GET", `/subscriptions/${subId}`);
    const meta = sub(plan, "metadata");
    if (text(meta, "user_id") !== who.user.id) return fail("That plan belongs to a different account.", 403);
    if (text(plan, "status") !== "active") return fail("Your monthly plan is not active.", 409);
    const items = (sub(plan, "items")["data"] as Obj[] | undefined) ?? [];
    const hasDragon = items.some((i) => [DRAGON_ADDON.key, DRAGON_ALONE.key].includes(text(sub(i, "price"), "lookup_key")));
    if (hasDragon) return fail("Dragon Access is already on your plan. Reload this page in a minute.", 409);

    const price = await priceIdFor(DRAGON_ADDON.key);
    const now = Math.floor(Date.now() / 1000);

    if (!body.confirm) {
      const quote = await stripe<Obj>("POST", "/invoices/create_preview", {
        subscription: subId,
        subscription_details: { items: [{ price, quantity: 1 }], proration_behavior: "always_invoice", proration_date: now },
      });
      const endsAt = Number(plan["cancel_at"] ?? 0) || null;
      return NextResponse.json({ dueToday: Number(quote["amount_due"] ?? 0), date: now, endsAt });
    }

    // Only a recent price is accepted, so nobody can pick a date that makes it cheaper.
    const date = Number(body.date);
    if (!Number.isInteger(date) || date > now + 60 || date < now - QUOTE_SECONDS) {
      return fail("That price is out of date. Please try again.", 409);
    }
    const updated = await stripe<Obj>(
      "POST",
      `/subscriptions/${subId}`,
      {
        items: [{ price, quantity: 1 }],
        proration_behavior: "always_invoice",
        proration_date: date,
        // If the card is declined, the plan is left exactly as it was.
        payment_behavior: "error_if_incomplete",
        metadata: { dragon: "1" },
      },
      `add-dragon-${subId}-${date}`,
    );

    // Turn it on right away. The webhook does the same thing if this step fails.
    const admin = adminClient();
    if (admin) {
      await admin.rpc("set_subscription", {
        p_user: who.user.id,
        p_active: true,
        p_dragon: true,
        p_plan_tokens: Number(text(meta, "tokens")) || 0,
        p_customer: text(updated, "customer") || null,
        p_subscription: subId,
        p_status: "active",
      });
    }
    const info = toInfo(await readStatus(who.supabase), who.user);
    return NextResponse.json({ ok: true, info });
  } catch (e) {
    return fail(e instanceof Error ? e.message : "Could not add Dragon Access.", 502);
  }
}
