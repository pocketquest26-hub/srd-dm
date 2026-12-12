// Works out what one AI call cost, in US cents, from the token counts the API reports.
// Prices are US dollars per million tokens, from Anthropic's published pricing page (Dec 2026).
// If you switch models or prices change, update this table.

interface Rates {
  input: number;
  cacheWrite: number; // 5-minute cache write
  cacheRead: number;
  output: number;
}

const SONNET_5_5: Rates = { input: 2, cacheWrite: 2.5, cacheRead: 0.1, output: 10 };
const HAIKU_5_5: Rates = { input: 0.1, cacheWrite: 0.125, cacheRead: 0.01, output: 0.5 };
// Haiku 5.5 charges higher rates for any single request whose prompt is over 100,000 tokens.
const HAIKU_5_5_LONG: Rates = { input: 0.5, cacheWrite: 0.625, cacheRead: 0.05, output: 2.5 };

export interface TokenUsage {
  input: number;
  cacheRead: number;
  cacheWrite: number;
  output: number;
  /** Part of cacheWrite that went to the 1-hour cache (billed at 2x the input price instead of 1.25x). */
  cacheWrite1h?: number;
}

export const EMPTY_USAGE: TokenUsage = { input: 0, cacheRead: 0, cacheWrite: 0, output: 0 };

function ratesFor(model: string, promptTokens: number): Rates {
  if (model.includes("haiku-5-5")) return promptTokens > 100_000 ? HAIKU_5_5_LONG : HAIKU_5_5;
  return SONNET_5_5; // unknown models are priced like Sonnet 5.5 so the number is never too low
}

/** Cost of ONE API call, in cents. */
export function callCostCents(model: string, usage: TokenUsage): number {
  const prompt = usage.input + usage.cacheRead + usage.cacheWrite;
  const r = ratesFor(model, prompt);
  const oneHour = Math.min(usage.cacheWrite1h ?? 0, usage.cacheWrite);
  const dollars =
    (usage.input * r.input +
      (usage.cacheWrite - oneHour) * r.cacheWrite +
      oneHour * r.input * 2 +
      usage.cacheRead * r.cacheRead +
      usage.output * r.output) /
    1_000_000;
  return dollars * 100;
}

function fmtCents(cents: number): string {
  const text = cents < 10 ? cents.toFixed(2) : cents.toFixed(1);
  return `${text}¢`;
}

/** Adds up the cost lines already saved in an adventure's DM messages (older ones only have the first figure). */
export function sumCostLines(contents: string[]): { turns: number; cents: number } {
  let turns = 0;
  let cents = 0;
  for (const c of contents) {
    const m = c.match(/Cost (?:per|this) turn: ([0-9.]+)¢\s*(?:·[^\n]*)?$/);
    if (!m) continue;
    const v = Number(m[1]);
    if (!Number.isFinite(v)) continue;
    turns += 1;
    cents += v;
  }
  return { turns, cents };
}

/**
 * Text shown at the end of each DM message, e.g.
 * "Turn 12 · Cost this turn: 0.42¢ · Average: 0.40¢ · Total: 4.80¢".
 * A turn is one player message plus the DM's reply. The average and total cover the turns whose cost was tracked.
 */
export function costLine(cents: number, turnNumber: number, before: { turns: number; cents: number }): string {
  const turns = before.turns + 1;
  const total = before.cents + cents;
  const average = total / turns;
  const dollars = total >= 100 ? ` ($${(total / 100).toFixed(2)})` : "";
  return `Turn ${turnNumber} · Cost this turn: ${fmtCents(cents)} · Average: ${fmtCents(average)} · Total: ${fmtCents(total)}${dollars}`;
}

/** Removes the cost line so it is never sent back to the AI as story history. */
export function stripCostLine(content: string): string {
  return content.replace(/\n*(?:Turn [0-9]+ · )?Cost (?:per|this) turn: [0-9.]+¢[^\n]*$/, "");
}
