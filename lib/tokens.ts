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
  { key: "plan_250", tokens: 1250, price: "$6.69" },
  { key: "plan_600", tokens: 3000, price: "$9.59" },
  { key: "plan_7000", tokens: 7000, price: "$15.49" },
];

export const DRAGON_ADDON = { key: "dragon_addon", price: "$1.99" };
export const DRAGON_ALONE = { key: "dragon_alone", price: "$2.99" };

/** "$4.99" to 499. */
export function toCents(price: string): number {
  return Math.round(parseFloat(price.replace(/[^0-9.]/g, "")) * 100);
}
export function dollars(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

/** The cheapest way, in cents, to buy at least this many tokens using the one-time packs. */
export function packCostFor(tokens: number): number {
  const best: number[] = [0];
  for (let t = 1; t <= tokens; t++) {
    let low = Infinity;
    for (const p of PACKS) low = Math.min(low, best[Math.max(0, t - p.tokens)] + toCents(p.price));
    best[t] = low;
  }
  return best[tokens];
}

export interface PlanSaving {
  /** Monthly price in cents. */
  price: number;
  /** What the same tokens (and Dragon Access, if included) would cost bought separately. */
  separate: number;
  saved: number;
  percent: number;
}

/** What a monthly plan saves compared with buying the same tokens in packs (and Dragon Access alone, when it is included). */
export function planSaving(plan: Plan, withDragon: boolean): PlanSaving {
  const price = toCents(plan.price) + (withDragon ? toCents(DRAGON_ADDON.price) : 0);
  const separate = packCostFor(plan.tokens) + (withDragon ? toCents(DRAGON_ALONE.price) : 0);
  const saved = Math.max(0, separate - price);
  return { price, separate, saved, percent: separate > 0 ? Math.round((saved / separate) * 100) : 0 };
}

/** What /api/tokens tells the page and the adventure screen. */
export interface TokenInfo {
  /** True when turns cost tokens (the TOKENS_ENFORCED switch is on). */
  enforced: boolean;
  /** True when Stripe is set up, so the buy buttons can work. */
  payments: boolean;
  balance: number;
  isOwner: boolean;
  /** Dragon Access that is paid for, or given for good. A free trial is separate, see below. */
  dragonActive: boolean;
  /** When the free Dragon Access trial ends or ended (null if it was never started). */
  dragonTrialUntil: string | null;
  /** True if this player can still start the free trial. */
  dragonTrialAvailable: boolean;
  planTokens: number | null;
  subscriptionStatus: string | null;
  hasCustomer: boolean;
  /** True until the player buys their first token pack, which comes with bonus tokens. */
  firstPackBonus: boolean;
  /** True for guests, who must make an account before buying. */
  guest: boolean;
  /** The player's personal share code (empty until the account is made). */
  referralCode: string;
  /** How many friends have joined through the player's link. */
  referralCount: number;
}

/** Tokens each side gets when a friend joins through a share link (the database function holds the real number). */
export const REFERRAL_TOKENS = 100;

/** Extra tokens (percent) on a player's very first token pack. */
export const FIRST_PURCHASE_BONUS_PERCENT = 20;

/** The bonus tokens a first pack of this size comes with. */
export function firstPackBonusFor(tokens: number): number {
  return Math.floor((tokens * FIRST_PURCHASE_BONUS_PERCENT) / 100);
}

/** How long the free Dragon Access trial lasts (the database function holds the real number). */
export const DRAGON_TRIAL_DAYS = 7;

/** True while a free Dragon Access trial is running. */
export function trialRunning(until: string | null | undefined): boolean {
  return Boolean(until) && new Date(until as string).getTime() > Date.now();
}

/** Plain words for how much of the trial is left. */
export function trialLeft(until: string): string {
  const hours = Math.max(1, Math.ceil((new Date(until).getTime() - Date.now()) / 3_600_000));
  if (hours < 24) return hours === 1 ? "1 hour" : `${hours} hours`;
  const days = Math.ceil(hours / 24);
  return days === 1 ? "1 day" : `${days} days`;
}

/** Can this player create and play dragons right now? */
export function canPlayDragons(info: TokenInfo): boolean {
  return info.dragonActive || trialRunning(info.dragonTrialUntil) || info.isOwner || !info.enforced;
}

export function tokensEnforced(): boolean {
  return process.env.TOKENS_ENFORCED === "true";
}
