// A small Stripe helper that talks to Stripe's web API directly (no extra package needed).
import { createHmac, timingSafeEqual } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { DRAGON_ADDON, DRAGON_ALONE, firstPackBonusFor, PLANS } from "@/lib/tokens";

const API = "https://api.stripe.com/v1";

/** A JSON object from Stripe. */
export type Obj = Record<string, unknown>;

/** Reads a text field from a Stripe object (empty string when missing). */
export function text(o: unknown, key: string): string {
  const v = o && typeof o === "object" ? (o as Obj)[key] : undefined;
  return typeof v === "string" ? v : "";
}

/** Reads a nested object field (empty object when missing). */
export function sub(o: unknown, key: string): Obj {
  const v = o && typeof o === "object" ? (o as Obj)[key] : undefined;
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {};
}

export function stripeReady(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

/** Flattens nested objects and arrays into the form fields Stripe expects. */
function encode(value: unknown, prefix: string, out: string[]) {
  if (value === undefined || value === null) return;
  if (Array.isArray(value)) {
    value.forEach((v, i) => encode(v, `${prefix}[${i}]`, out));
  } else if (typeof value === "object") {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) encode(v, prefix ? `${prefix}[${k}]` : k, out);
  } else {
    out.push(`${encodeURIComponent(prefix)}=${encodeURIComponent(String(value))}`);
  }
}

export async function stripe<T = Record<string, unknown>>(
  method: "GET" | "POST" | "DELETE",
  path: string,
  params?: Record<string, unknown>,
  /** Stripe runs a request with the same key only once, so a double tap cannot charge twice. */
  idempotencyKey?: string,
): Promise<T> {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error("Payments are not set up yet.");
  const parts: string[] = [];
  if (params) encode(params, "", parts);
  const body = parts.join("&");
  const url = method === "GET" && body ? `${API}${path}?${body}` : `${API}${path}`;
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${key}`,
      ...(method === "POST" ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: method === "POST" ? body : undefined,
    cache: "no-store",
  });
  const json = (await res.json()) as T & { error?: { message?: string } };
  if (!res.ok) throw new Error(json.error?.message ?? `Stripe error ${res.status}`);
  return json;
}

/** Finds the price id for a lookup key (the same keys work in test and live mode). */
export async function priceIdFor(lookupKey: string): Promise<string> {
  const list = await stripe<{ data: { id: string }[] }>("GET", "/prices", { lookup_keys: [lookupKey], active: true });
  const id = list.data[0]?.id;
  if (!id) throw new Error(`Price ${lookupKey} was not found in Stripe.`);
  return id;
}

/**
 * The player's own Stripe customer record, which is where Stripe keeps a card they choose to save.
 * It is matched by the player's account id, never by email, so nobody can reach someone else's saved card.
 */
export async function customerFor(userId: string, email: string, known: string | null | undefined): Promise<string> {
  if (known) return known;
  const found = await stripe<{ data: { id: string }[] }>("GET", "/customers/search", { query: `metadata["user_id"]:"${userId}"`, limit: 1 });
  if (found.data[0]) return found.data[0].id;
  const made = await stripe<{ id: string }>("POST", "/customers", { email, metadata: { user_id: userId } }, `customer-${userId}-${email}`);
  return made.id;
}

/** Checks the signature on a webhook call. Returns the parsed event, or null if it does not match. */
export function verifyWebhook(rawBody: string, header: string | null): Obj | null {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !header) return null;
  const parts = Object.fromEntries(
    header.split(",").map((p) => {
      const i = p.indexOf("=");
      return [p.slice(0, i), p.slice(i + 1)];
    }),
  );
  const t = parts["t"];
  const sigs = header
    .split(",")
    .filter((p) => p.startsWith("v1="))
    .map((p) => p.slice(3));
  if (!t || sigs.length === 0) return null;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return null;
  const expected = createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
  const ok = sigs.some((s) => {
    const a = Buffer.from(s, "hex");
    const b = Buffer.from(expected, "hex");
    return a.length === b.length && timingSafeEqual(a, b);
  });
  if (!ok) return null;
  try {
    return JSON.parse(rawBody);
  } catch {
    return null;
  }
}

/** A server-only database client that can add tokens. Needs SUPABASE_SERVICE_ROLE_KEY. */
export function adminClient(): SupabaseClient | null {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key || !process.env.NEXT_PUBLIC_SUPABASE_URL) return null;
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, key, { auth: { persistSession: false, autoRefreshToken: false } });
}


/**
 * What a subscription pays for right now, read from its actual prices. The notes saved at checkout are only
 * used for older prices the game no longer sells, so switching plans or dropping Dragon Access is always followed.
 */
export function planOf(subscription: Obj): { tokens: number; dragon: boolean } {
  const items = (sub(subscription, "items")["data"] as Obj[] | undefined) ?? [];
  const keys = items.map((i) => text(sub(i, "price"), "lookup_key"));
  const known = keys.length > 0 && keys.every((k) => k === DRAGON_ADDON.key || k === DRAGON_ALONE.key || PLANS.some((p) => p.key === k));
  const meta = sub(subscription, "metadata");
  if (!known) return { tokens: Number(text(meta, "tokens")) || 0, dragon: text(meta, "dragon") === "1" };
  return {
    tokens: PLANS.filter((p) => keys.includes(p.key)).reduce((sum, p) => sum + p.tokens, 0),
    dragon: keys.includes(DRAGON_ADDON.key) || keys.includes(DRAGON_ALONE.key),
  };
}

/** True if the player has never bought a token pack. If the history cannot be read, the answer is no, so the bonus is never given twice. */
export async function isFirstPack(admin: SupabaseClient, userId: string): Promise<boolean> {
  const { count, error } = await admin
    .from("token_ledger")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("reason", "purchase");
  return !error && count === 0;
}

/** The database refused to save a payment. "gone" means the player's account no longer exists, so trying again is pointless. */
export class DbError extends Error {
  gone: boolean;
  constructor(e: { message: string; code?: string }) {
    super(e.message);
    this.gone = e.code === "23503";
  }
}

/**
 * Gives the player what a finished checkout bought. Safe to run more than once for the same
 * session (the database refuses to credit the same payment twice).
 */
export async function fulfillSession(session: Obj): Promise<{ ok: boolean; message: string }> {
  const admin = adminClient();
  if (!admin) return { ok: false, message: "The server cannot add tokens yet (missing database key)." };
  const meta = sub(session, "metadata");
  const userId = text(session, "client_reference_id") || text(meta, "user_id");
  if (!userId) return { ok: false, message: "This payment has no player attached." };
  const customer = text(session, "customer") || null;
  const mode = text(session, "mode");

  if (mode === "payment") {
    if (text(session, "payment_status") !== "paid") return { ok: false, message: "The payment is not complete yet." };
    const tokens = Number(text(meta, "tokens"));
    if (!Number.isFinite(tokens) || tokens <= 0) return { ok: false, message: "Unknown token pack." };
    const sessionId = text(session, "id");
    // First-ever pack: check before this purchase is written to the ledger.
    const firstPack = await isFirstPack(admin, userId);
    const { error } = await admin.rpc("grant_tokens", { p_user: userId, p_amount: tokens, p_reason: "purchase", p_ref: sessionId });
    if (error) throw new DbError(error);
    let bonus = 0;
    if (firstPack) {
      bonus = firstPackBonusFor(tokens);
      if (bonus > 0) {
        const { error: bonusErr } = await admin.rpc("grant_tokens", { p_user: userId, p_amount: bonus, p_reason: "first_purchase_bonus", p_ref: sessionId });
        if (bonusErr) bonus = 0;
      }
    }
    return { ok: true, message: bonus > 0 ? `${tokens} tokens added, plus a ${bonus} token first-purchase bonus.` : `${tokens} tokens added.` };
  }

  if (mode === "subscription") {
    if (text(session, "status") !== "complete" && text(session, "payment_status") !== "paid") return { ok: false, message: "The payment is not complete yet." };
    const tokens = Number(text(meta, "tokens")) || 0;
    const { error: subErr } = await admin.rpc("set_subscription", {
      p_user: userId,
      p_active: true,
      p_dragon: text(meta, "dragon") === "1",
      p_plan_tokens: tokens,
      p_customer: customer,
      p_subscription: text(session, "subscription") || null,
      p_status: "active",
    });
    if (subErr) throw new DbError(subErr);
    const invoice = text(session, "invoice");
    if (tokens > 0 && invoice) {
      const { error } = await admin.rpc("grant_tokens", { p_user: userId, p_amount: tokens, p_reason: "subscription", p_ref: invoice });
      if (error) throw new DbError(error);
    }
    return { ok: true, message: tokens > 0 ? `${tokens} tokens added.` : "Dragon Access is active." };
  }
  return { ok: false, message: "Unknown purchase." };
}
