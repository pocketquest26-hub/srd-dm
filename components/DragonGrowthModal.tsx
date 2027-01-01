"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Campaign, CampaignMessage, PlaySheet } from "@/lib/campaign";
import { ABILITY_KEYS, ABILITY_NAMES, type AbilityKey } from "@/lib/srd-data";
import {
  AGES,
  ALL_COLOR_SPELLS,
  DRACONIC_FEATS,
  PERKS,
  SKILL_NAMES,
  SPELL_LEVELS,
  addPerk,
  ageUp,
  describeAgeUp,
  ageUpNarration,
  ageUpCheck,
  perkBlocked,
  perkLabel,
  perkPointsLeft,
  removePerk,
} from "@/lib/dragon";
import { errText } from "@/lib/error-text";

interface Props {
  campaign: Campaign;
  onClose: () => void;
  onDone: (update: { campaign: Campaign; message: CampaignMessage | null }) => void;
}

/** Spend growth perks, swap perks after an age-up, and age up when the requirements are met. */
export default function DragonGrowthModal({ campaign, onClose, onDone }: Props) {
  const original = campaign.character_sheet as PlaySheet;
  const [work, setWork] = useState<PlaySheet>(original);
  const [log, setLog] = useState<string[]>([]);
  const [story, setStory] = useState<string[]>([]);
  const [detail, setDetail] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<string[] | null>(null);

  const d = work.dragon;
  if (!d) return null;
  const left = perkPointsLeft(d);
  const up = ageUpCheck(d);

  function pick(base: string) {
    const det = detail[base] ?? "";
    const next = addPerk(work, base, det);
    if (!next) return;
    setWork(next);
    setLog((l) => [...l, `Took ${base === "blood" ? "Thick Blood" : perkLabel(det ? `${base}:${det}` : base)}.`]);
  }

  function swapOut(i: number) {
    const label = perkLabel(d!.perks[i]);
    const next = removePerk(work, i);
    if (!next) return;
    setWork(next);
    setLog((l) => [...l, `Gave up ${label}.`]);
  }

  function doAgeUp() {
    const next = ageUp(work);
    if (!next) return;
    setReport(describeAgeUp(work, next));
    setStory((st) => [...st, ageUpNarration(work, next)]);
    setWork(next);
    setLog((l) => [...l, `Aged up to ${AGES[next.dragon!.age].name}! You get a free perk and 2 swaps.`]);
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const supabase = createClient();
      const { data: updated, error: updateError } = await supabase
        .from("campaigns")
        .update({ character_sheet: work, updated_at: new Date().toISOString() })
        .eq("id", campaign.id)
        .select("*")
        .single();
      if (updateError || !updated) throw new Error(updateError?.message ?? "Could not save your growth.");
      let message: CampaignMessage | null = null;
      if (log.length > 0) {
        const { data: m } = await supabase
          .from("campaign_messages")
          .insert({ campaign_id: campaign.id, role: "dm", content: `${story.length > 0 ? `${story.join("\n\n")}\n\n` : ""}Dragon growth: ${log.join(" ")}`, rolls: [] })
          .select("*")
          .single();
        message = (m as CampaignMessage | null) ?? null;
      }
      onDone({ campaign: updated as Campaign, message });
    } catch (e) {
      setError(errText(e, "Something went wrong."));
      setSaving(false);
    }
  }

  const sel = "w-full rounded-lg border border-neutral-700 bg-neutral-950 px-2 py-1 text-sm text-neutral-100";

  if (report) {
    return (
      <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4">
        <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-amber-400 bg-neutral-900 p-5">
          <h2 className="text-xl font-bold text-amber-100">You have grown!</h2>
          <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-neutral-200">
            {report.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          <button type="button" onClick={() => setReport(null)} className="mt-4 w-full rounded-xl bg-amber-400 px-4 py-2 font-bold text-neutral-950">
            Got it
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center">
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-2xl border border-amber-900 bg-neutral-900 p-4 sm:rounded-2xl">
        <h2 className="text-xl font-bold text-amber-100">Dragon growth</h2>
        <p className="text-sm text-neutral-300">
          {AGES[d.age].name}, level {work.level}. Perks to spend: {left}. Swaps left: {d.swapsLeft}.
        </p>

        {up.next && (
          <div className="mt-3 rounded-xl border border-neutral-700 p-3 text-sm text-neutral-300">
            <p className="font-semibold text-amber-100">Age up to {up.next}</p>
            {up.ok ? (
              <button type="button" onClick={doAgeUp} className="mt-2 w-full rounded-xl bg-amber-400 px-3 py-2 font-bold text-neutral-950">
                Age up now
              </button>
            ) : (
              <ul className="list-disc pl-5">
                {up.needs.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {d.swapsLeft > 0 && d.perks.length > 0 && (
          <div className="mt-3 rounded-xl border border-neutral-700 p-3">
            <p className="text-sm font-semibold text-amber-100">Swap a perk ({d.swapsLeft} left)</p>
            <p className="text-xs text-neutral-400">Give one up to get the point back, then spend it below.</p>
            <ul className="mt-2 space-y-1">
              {d.perks.map((p, i) => (
                <li key={`${p}-${i}`} className="flex items-center justify-between gap-2 text-sm text-neutral-200">
                  <span>{perkLabel(p)}</span>
                  <button type="button" onClick={() => swapOut(i)} className="rounded-lg border border-neutral-600 px-2 py-0.5 text-xs">
                    Give up
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="mt-3 space-y-2">
          <p className="text-sm font-semibold text-amber-100">Spend perks</p>
          {PERKS.map((p) => {
            const det = detail[p.id] ?? "";
            const blocked = perkBlocked(d, p.id, det);
            return (
              <div key={p.id} className="rounded-xl border border-neutral-800 bg-neutral-950 p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-neutral-100">
                      {p.name} {p.cost > 1 ? `(costs ${p.cost})` : ""}
                    </p>
                    <p className="text-xs text-neutral-400">{p.text}</p>
                  </div>
                  <button
                    type="button"
                    disabled={blocked !== null}
                    onClick={() => pick(p.id)}
                    className="shrink-0 rounded-lg bg-amber-400 px-3 py-1 text-xs font-bold text-neutral-950 disabled:opacity-30"
                  >
                    Take
                  </button>
                </div>
                {p.id === "body" && (
                  <select className={`${sel} mt-2`} value={det} onChange={(e) => setDetail({ ...detail, body: e.target.value })}>
                    <option value="">Choose an ability</option>
                    {ABILITY_KEYS.map((k: AbilityKey) => (
                      <option key={k} value={k}>
                        {ABILITY_NAMES[k]} (now {work.abilities[k].score})
                      </option>
                    ))}
                  </select>
                )}
                {p.id === "spell" && (
                  <select className={`${sel} mt-2`} value={det} onChange={(e) => setDetail({ ...detail, spell: e.target.value })}>
                    <option value="">Choose a spell</option>
                    {ALL_COLOR_SPELLS.map((s) => (
                      <option key={s} value={s}>
                        {s} ({SPELL_LEVELS[s] === 0 ? "cantrip" : `level ${SPELL_LEVELS[s]}`})
                      </option>
                    ))}
                  </select>
                )}
                {p.id === "feat" && (
                  <select className={`${sel} mt-2`} value={det} onChange={(e) => setDetail({ ...detail, feat: e.target.value })}>
                    <option value="">Choose a feat</option>
                    {DRACONIC_FEATS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                )}
                {p.id === "skill" && (
                  <select className={`${sel} mt-2`} value={det} onChange={(e) => setDetail({ ...detail, skill: e.target.value })}>
                    <option value="">Choose a skill</option>
                    {Object.entries(SKILL_NAMES).map(([k, n]) => (
                      <option key={k} value={k}>
                        New proficiency: {n}
                      </option>
                    ))}
                    {Object.entries(SKILL_NAMES).map(([k, n]) => (
                      <option key={`e-${k}`} value={`expert-${k}`}>
                        Expertise: {n} (needs proficiency)
                      </option>
                    ))}
                  </select>
                )}
                {blocked && det !== "" || (blocked && !["body", "spell", "feat", "skill"].includes(p.id)) ? (
                  <p className="mt-1 text-xs text-neutral-500">{blocked}</p>
                ) : null}
              </div>
            );
          })}
        </div>

        {log.length > 0 && <p className="mt-3 text-xs text-green-300">{log.join(" ")}</p>}
        {error && <p className="mt-2 text-sm text-red-300">{error}</p>}
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={onClose} disabled={saving} className="flex-1 rounded-xl border border-neutral-600 px-3 py-2 text-sm text-neutral-200">
            Close without saving
          </button>
          <button type="button" onClick={save} disabled={saving || log.length === 0} className="flex-1 rounded-xl bg-amber-400 px-3 py-2 text-sm font-bold text-neutral-950 disabled:opacity-40">
            {saving ? "Saving..." : "Save growth"}
          </button>
        </div>
      </div>
    </div>
  );
}
