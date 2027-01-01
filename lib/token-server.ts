// Server helpers for checking and spending a player's tokens.
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";
import { adminClient, isFirstPack, stripeReady } from "@/lib/stripe";
import { tokensEnforced, type TokenInfo } from "@/lib/tokens";

export interface SignedIn {
  supabase: SupabaseClient;
  user: User;
}

/** Reads the player from the Bearer token the page sends. */
export async function signedIn(request: Request): Promise<SignedIn | null> {
  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return null;
  return { supabase, user: data.user };
}

interface RawStatus {
  balance: number;
  is_owner: boolean;
  dragon_active: boolean;
  dragon_trial_until?: string | null;
  dragon_trial_available?: boolean;
  plan_tokens: number | null;
  subscription_status: string | null;
  customer_id: string | null;
  referral_code?: string | null;
  referral_count?: number | null;
}

/** The player's token account (made on first use, with the free starting tokens). */
export async function readStatus(supabase: SupabaseClient): Promise<RawStatus | null> {
  const { data, error } = await supabase.rpc("token_status");
  if (error || !data) return null;
  return data as RawStatus;
}

export async function toInfo(raw: RawStatus | null, user: User): Promise<TokenInfo> {
  const admin = adminClient();
  return {
    enforced: tokensEnforced(),
    payments: stripeReady(),
    balance: raw?.balance ?? 0,
    isOwner: raw?.is_owner ?? false,
    dragonActive: raw?.dragon_active ?? false,
    dragonTrialUntil: raw?.dragon_trial_until ?? null,
    dragonTrialAvailable: raw?.dragon_trial_available ?? false,
    planTokens: raw?.plan_tokens ?? null,
    subscriptionStatus: raw?.subscription_status ?? null,
    hasCustomer: Boolean(raw?.customer_id),
    firstPackBonus: admin ? await isFirstPack(admin, user.id) : false,
    guest: Boolean(user.is_anonymous) || !user.email,
    referralCode: raw?.referral_code ?? "",
    referralCount: raw?.referral_count ?? 0,
  };
}

/** Takes tokens after a turn. Never throws: a failed charge must not lose the player's story. */
export async function chargeTokens(supabase: SupabaseClient, amount: number, reason: string): Promise<number | null> {
  try {
    const { data } = await supabase.rpc("spend_tokens", { p_amount: amount, p_reason: reason });
    const result = data as { ok?: boolean; balance?: number } | null;
    return typeof result?.balance === "number" ? result.balance : null;
  } catch {
    return null;
  }
}
