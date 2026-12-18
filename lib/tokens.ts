/** Shown when the token system is switched off (the balance is a placeholder). */
export const PLACEHOLDER_TOKENS = 500;

/** One DM turn costs this many tokens. */
export const TOKENS_PER_TURN = 5;

/** Below this many tokens, the balance is highlighted so the player knows to top up. */
export const LOW_TOKENS = 50;

/** Things players can buy. The key matches the lookup key of the price in Stripe. */
export interface Pack {
  key: string;
  tokens: number;
  price: string;
}
export interface Plan {
  key: string;
  tokens: number;
  price: string;
}

export const PACKS: Pack[] = [
  { key: "tokens_100", tokens: 500, price: "$3.99" },
  { key: "tokens_200", tokens: 1000, price: "$5.99" },
  { key: "tokens_500", tokens: 2500, price: "$10.99" },
  { key: "tokens_1200", tokens: 6000, price: "$19.99" },
];

export const PLANS: Plan[] = [
  { key: "plan_100", tokens: 500, price: "$2.99" },
  { key: "plan_250", tokens: 1250, price: "$4.99" },
  { key: "plan_600", tokens: 3000, price: "$9.99" },
  { key: "plan_7000", tokens: 7000, price: "$19.99" },
];

export const DRAGON_ADDON = { key: "dragon_addon", price: "$1.99" };
export const DRAGON_ALONE = { key: "dragon_alone", price: "$2.99" };

/** What /api/tokens tells the page and the adventure screen. */
export interface TokenInfo {
  /** True when turns cost tokens (the TOKENS_ENFORCED switch is on). */
  enforced: boolean;
  /** True when Stripe is set up, so the buy buttons can work. */
  payments: boolean;
  balance: number;
  isOwner: boolean;
  dragonActive: boolean;
  planTokens: number | null;
  subscriptionStatus: string | null;
  hasCustomer: boolean;
  /** True for guests, who must make an account before buying. */
  guest: boolean;
  /** The player's personal share code (empty until the account is made). */
  referralCode: string;
  /** How many friends have joined through the player's link. */
  referralCount: number;
}

/** Tokens each side gets when a friend joins through a share link (the database function holds the real number). */
export const REFERRAL_TOKENS = 100;

/** Tokens for one finished ad (one solo turn). */
export const AD_TOKENS = 5;

/** Extra tokens (percent) on a player's very first token pack. */
export const FIRST_PURCHASE_BONUS_PERCENT = 20;
export const REFERRAL_MAX_FRIENDS = 10;

export function tokensEnforced(): boolean {
  return process.env.TOKENS_ENFORCED === "true";
}
