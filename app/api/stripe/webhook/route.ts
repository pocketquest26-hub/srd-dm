import { NextResponse } from "next/server";
import { adminClient, fulfillSession, stripe, sub, text, verifyWebhook, type Obj } from "@/lib/stripe";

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
        const tokens = Number(text(meta, "tokens")) || 0;
        if (userId && tokens > 0 && Number(obj["amount_paid"] ?? 0) > 0) {
          await admin.rpc("grant_tokens", { p_user: userId, p_amount: tokens, p_reason: "subscription", p_ref: text(obj, "id") });
        }
        break;
      }
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const meta = sub(obj, "metadata");
        const userId = text(meta, "user_id");
        if (!userId) break;
        const status = text(obj, "status");
        const deleted = type === "customer.subscription.deleted";
        const active = !deleted && (status === "active" || status === "trialing");
        await admin.rpc("set_subscription", {
          p_user: userId,
          p_active: active,
          p_dragon: text(meta, "dragon") === "1",
          p_plan_tokens: Number(text(meta, "tokens")) || 0,
          p_customer: text(obj, "customer") || null,
          p_subscription: text(obj, "id"),
          p_status: deleted ? "canceled" : status,
        });
        break;
      }
      default:
        break;
    }
  } catch (e) {
    // A 500 makes Stripe try again later.
    return NextResponse.json({ error: e instanceof Error ? e.message : "Failed." }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
