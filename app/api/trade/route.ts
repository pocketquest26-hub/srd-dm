import { NextResponse } from "next/server";
import { randomInt } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import type { Campaign } from "@/lib/campaign";
import { cpText, cpToCoins, haggle, saleLines, type HaggleOutcome } from "@/lib/trade";

export const maxDuration = 30;

/**
 * Sells every stack the player marked to sell, at the game's prices, with an optional haggle roll.
 * The game rolls the die and moves the coins; the Dungeon Master is only told what happened.
 */
export async function POST(req: Request) {
  let campaignId = "";
  let haggleWith: string[] = [];
  try {
    const body = (await req.json()) as { campaignId?: unknown; haggleWith?: unknown };
    campaignId = typeof body.campaignId === "string" ? body.campaignId : "";
    haggleWith = Array.isArray(body.haggleWith) ? body.haggleWith.filter((n): n is string => typeof n === "string").slice(0, 8) : [];
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  if (!campaignId) return NextResponse.json({ error: "Missing campaign" }, { status: 400 });

  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  const { data, error } = await supabase.from("campaigns").select("*").eq("id", campaignId).single();
  if (error || !data) return NextResponse.json({ error: "Adventure not found" }, { status: 404 });
  const row = data as Campaign;
  const trade = row.notes.trade;
  if (!trade) return NextResponse.json({ error: "No buyer is here right now." }, { status: 409 });

  const sheet = row.character_sheet;
  const companions = row.notes.companions ?? [];
  const lines = saleLines(sheet, companions, trade.rapport);
  if (lines.length === 0) return NextResponse.json({ error: "Nothing is marked to sell." }, { status: 409 });
  const baseCp = lines.reduce((t, l) => t + l.cp, 0);

  let outcome: HaggleOutcome | null = null;
  let who: string[] = [];
  if (haggleWith.length > 0) {
    const party = [{ name: sheet.name, mod: sheet.skills.persuasion?.bonus ?? sheet.abilities.cha.modifier }, ...companions.filter((c) => c.inParty).map((c) => ({ name: c.sheet.name, mod: c.sheet.skills.persuasion?.bonus ?? c.sheet.abilities.cha.modifier }))];
    const chosen = party.filter((p) => haggleWith.includes(p.name));
    if (chosen.length > 0) {
      who = chosen.map((c) => c.name);
      outcome = haggle(chosen.map((c) => c.mod), randomInt(1, 21));
    }
  }
  const finalCp = Math.max(0, Math.round(baseCp * (1 + (outcome?.change ?? 0))));

  const sellable = (items: Campaign["character_sheet"]["equipment"]) => items.filter((e) => !e.forSale);
  const coins = cpToCoins(finalCp);
  const newSheet = {
    ...sheet,
    equipment: sellable(sheet.equipment),
    coins: { ...sheet.coins, gp: sheet.coins.gp + coins.gp, sp: sheet.coins.sp + coins.sp, cp: sheet.coins.cp + coins.cp },
  };
  const newCompanions = companions.map((c) => (c.inParty ? { ...c, sheet: { ...c.sheet, equipment: sellable(c.sheet.equipment) } } : c));
  const soldText = lines.map((l) => (l.quantity > 1 ? `${l.name} x${l.quantity}` : l.name)).join(", ");
  const note = `SALE (done by the game, final): the party sold ${soldText} to ${trade.merchant} for ${cpText(finalCp)}${outcome ? ` after haggling (a Persuasion check by ${who.join(" and ")}: ${outcome.die} + ${outcome.bonus} = ${outcome.total}; ${outcome.text})` : ""}. The coins are already on the character sheet. Mention the deal only briefly in the story; do not report items removed or coins added.`.slice(0, 700);

  const notes = { ...row.notes, companions: newCompanions, tradeNote: note };
  const { data: saved, error: saveErr } = await supabase
    .from("campaigns")
    .update({ character_sheet: newSheet, notes, updated_at: new Date().toISOString() })
    .eq("id", campaignId)
    .select("*")
    .single();
  if (saveErr || !saved) return NextResponse.json({ error: "Could not save the sale." }, { status: 500 });
  return NextResponse.json({ ok: true, campaign: saved, baseCp, finalCp, outcome, who });
}
