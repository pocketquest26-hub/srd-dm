"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Campaign, CampaignMessage, PlaySheet } from "@/lib/campaign";
import { HYBRID_CATEGORY_LABELS, type HybridCategory } from "@/lib/hybrid-traits";
import { addGrowthTrait, growthChoiceProblem, growthOptions, traitPoints, type GrowthOption } from "@/lib/hybrid-growth";
import { errText } from "@/lib/error-text";

interface Props {
  campaign: Campaign;
  onClose: () => void;
  onDone: (update: { campaign: Campaign; message: CampaignMessage | null }) => void;
}

const CATS: HybridCategory[] = ["move", "offense", "defense", "utility"];

/** Spend Trait Points on a new trait or an upgrade (or save them for later). */
export default function HybridTraitModal({ campaign, onClose, onDone }: Props) {
  const sheet = campaign.character_sheet as PlaySheet;
  const [picked, setPicked] = useState<string | null>(null);
  const [choices, setChoices] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const options = growthOptions(sheet);
  const current: GrowthOption | undefined = options.find((o) => o.id === picked);
  const problem = current && !current.isUpgrade ? growthChoiceProblem(current.trait, choices) : null;
  const canTake = Boolean(current) && !current!.blocked && !problem;

  async function take() {
    if (!current) return;
    const result = addGrowthTrait(sheet, current.id, choices);
    if (!result) return;
    setSaving(true);
    setError(null);
    try {
      const supabase = createClient();
      const { data: updated, error: updateError } = await supabase
        .from("campaigns")
        .update({ character_sheet: result.sheet, updated_at: new Date().toISOString() })
        .eq("id", campaign.id)
        .select("*")
        .single();
      if (updateError || !updated) throw new Error(updateError?.message ?? "Could not save the trait.");
      const { data: message } = await supabase
        .from("campaign_messages")
        .insert({ campaign_id: campaign.id, role: "dm", content: result.summary, rolls: [] })
        .select("*")
        .single();
      onDone({ campaign: updated as Campaign, message: (message as CampaignMessage | null) ?? null });
    } catch (e) {
      setError(errText(e, "Something went wrong."));
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center">
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-2xl border border-amber-900 bg-neutral-900 p-4 sm:rounded-2xl">
        <h2 className="text-xl font-bold text-amber-100">New trait</h2>
        <p className="text-sm text-neutral-300">
          You have {traitPoints(sheet)} Trait {traitPoints(sheet) === 1 ? "Point" : "Points"}. Spend them now, or save them: a stronger trait costs 2 or 3 points.
        </p>

        {CATS.map((cat) => {
          const list = options.filter((o) => o.trait.cat === cat);
          if (list.length === 0) return null;
          return (
            <div key={cat} className="mt-4">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-amber-200">{HYBRID_CATEGORY_LABELS[cat]}</p>
              <div className="space-y-2">
                {list.map((o) => (
                  <div key={o.id} className={`rounded-xl border p-3 ${picked === o.id ? "border-amber-400 bg-amber-400/10" : "border-neutral-700 bg-neutral-950"} ${o.blocked ? "opacity-60" : ""}`}>
                    <button type="button" disabled={Boolean(o.blocked)} onClick={() => { setPicked(picked === o.id ? null : o.id); setChoices({}); }} className="w-full text-left disabled:cursor-not-allowed">
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-sm font-semibold text-neutral-100">
                          {o.isUpgrade ? `${o.trait.name}: upgrade (${o.trait.upgrade?.name})` : o.trait.name}
                        </span>
                        <span className="shrink-0 rounded-full border border-amber-400/50 px-2 py-0.5 text-xs text-amber-200">
                          {o.cost} {o.cost === 1 ? "point" : "points"}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-neutral-300">{o.isUpgrade ? o.trait.upgrade?.text : o.trait.blurb}</p>
                      {o.blocked && <p className="mt-1 text-[11px] text-red-300">{o.blocked}</p>}
                    </button>
                    {picked === o.id && (
                      <div className="mt-2 space-y-3 border-t border-neutral-700 pt-2 text-xs text-neutral-300">
                        {!o.isUpgrade && <p>{o.trait.text}</p>}
                        {!o.isUpgrade &&
                          (o.trait.choices ?? []).map((c) => {
                            const cur = choices[c.key] ?? [];
                            const count = c.count ?? 1;
                            const weapon = choices.type?.[0];
                            const opts = c.options.filter((x) => !x.only || (weapon && x.only.includes(weapon)));
                            return (
                              <div key={c.key}>
                                <p className="mb-1 font-medium text-neutral-100">
                                  {c.label}
                                  {count > 1 ? ` (${cur.length} of ${count})` : ""}
                                </p>
                                {o.trait.id === "natural-weapon" && c.key === "mastery" && !weapon ? (
                                  <p className="text-neutral-400">Pick the natural weapon first.</p>
                                ) : (
                                  <div className="flex flex-wrap gap-2">
                                    {opts.map((x) => {
                                      const on = cur.includes(x.id);
                                      return (
                                        <button
                                          key={x.id}
                                          type="button"
                                          onClick={() => {
                                            if (count === 1) {
                                              setChoices({ ...choices, [c.key]: [x.id], ...(o.trait.id === "natural-weapon" && c.key === "type" ? { mastery: [] } : {}) });
                                            } else if (on) setChoices({ ...choices, [c.key]: cur.filter((y) => y !== x.id) });
                                            else if (cur.length < count) setChoices({ ...choices, [c.key]: [...cur, x.id] });
                                          }}
                                          className={`rounded-full border px-3 py-1.5 text-xs ${on ? "border-amber-400 bg-amber-400/20 text-amber-100" : "border-neutral-700 bg-neutral-900 text-neutral-200"}`}
                                        >
                                          {x.label}
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        {problem && <p className="text-amber-200">{problem}</p>}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}

        {error && <p className="mt-2 text-sm text-red-300">{error}</p>}
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={onClose} disabled={saving} className="flex-1 rounded-xl border border-neutral-600 px-3 py-2 text-sm text-neutral-200">
            Save my points for later
          </button>
          <button type="button" onClick={take} disabled={saving || !canTake} className="flex-1 rounded-xl bg-amber-400 px-3 py-2 text-sm font-bold text-neutral-950 disabled:opacity-40">
            {saving ? "Saving..." : "Take this trait"}
          </button>
        </div>
      </div>
    </div>
  );
}
