import { NextResponse } from "next/server";
import { adminClient, DbError, fulfillSession, planOf, stripe, sub, text, verifyWebhook, type Obj } from "@/lib/stripe";

export const runtime = "nodejs";

/** Stripe calls this address when a payment or subscription changes. */
export async function POST(request: Request) {
  const raw = await request.text();
  const event = verifyWebhook(raw, request.headers.get("stripe-signature"));
  if (!event) return NextResponse.json({ error: "Bad signature." }, { status: 400 });
  const admin = adminClient();
  if (!admin) return NextResponse.json({ error: "Server is missing its database key." }, { status: 500 });
  const type = text(event, "type");
  const obj: Obj = sub(sub(event, "data"), "object");

  try {
    switch (type) {
      case "checkout.session.completed":
      case "checkout.session.async_payment_succeeded": {
        await fulfillSession(obj);
        break;
      }
      case "invoice.paid": {
        // Every month's payment adds that month's tokens (the first one is also added when the player returns from checkout).
        // Other plan payments, such as adding Dragon Access mid-month, do not add tokens.
        if (!["subscription_create", "subscription_cycle"].includes(text(obj, "billing_reason"))) break;
        const lines = obj["lines"] as { data?: Obj[] } | undefined;
        const subId = text(obj, "subscription") || text(sub(sub(obj, "parent"), "subscription_details"), "subscription") || text(lines?.data?.[0], "subscription");
        if (!subId) break;
        const subscription = await stripe<Obj>("GET", `/subscriptions/${subId}`);
        const meta = sub(subscription, "metadata");
        const userId = text(meta, "user_id");
        const { tokens } = planOf(subscription);
        if (userId && tokens > 0 && Number(obj["amount_paid"] ?? 0) > 0) {
          const { error } = await admin.rpc("grant_tokens", { p_user: userId, p_amount: tokens, p_reason: "subscription", p_ref: text(obj, "id") });
          if (error) throw new DbError(error);
        }
        break;
      }
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const userId = text(sub(obj, "metadata"), "user_id");
        if (!userId) break;
        const deleted = type === "customer.subscription.deleted";
        // Messages can arrive late or out of order, so ask Stripe how the subscription stands now.
        const current = deleted ? obj : await stripe<Obj>("GET", `/subscriptions/${text(obj, "id")}`);
        const status = deleted ? "canceled" : text(current, "status");
        const plan = planOf(current);
        const { error } = await admin.rpc("set_subscription", {
          p_user: userId,
          p_active: status === "active" || status === "trialing",
          p_dragon: plan.dragon,
          p_plan_tokens: plan.tokens,
          p_customer: text(current, "customer") || null,
          p_subscription: text(current, "id"),
          p_status: status,
        });
        if (error) throw new DbError(error);
        break;
      }
      default:
        break;
    }
  } catch (e) {
    if (e instanceof DbError && e.gone) return NextResponse.json({ received: true, skipped: "account deleted" });
    // A 500 makes Stripe try again later.
    return NextResponse.json({ error: e instanceof Error ? e.message : "Failed." }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
