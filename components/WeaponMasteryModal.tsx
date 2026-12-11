"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Campaign } from "@/lib/campaign";
import {
  MASTERY_TEXT,
  type MasteryProperty,
  activeMasteries,
  applyMastery,
  carriedWeapons,
  masteryOptions,
  masterySlots,
  skipMastery,
} from "@/lib/weapon-mastery";

interface Props {
  campaign: Campaign;
  onClose: () => void;
  onDone: (campaign: Campaign) => void;
}

/**
 * Choose Weapon Mastery weapons. Shows every weapon the character's class is trained in, with the weapons they
 * carry marked, so they know what they have to choose from. After a Long Rest one choice can be changed.
 */
export default function WeaponMasteryModal({ campaign, onClose, onDone }: Props) {
  const sheet = campaign.character_sheet;
  const options = masteryOptions(sheet);
  const slots = masterySlots(sheet);
  const current = activeMasteries(sheet);
  const carried = new Set(carriedWeapons(sheet).map((x) => x.name));
  const swap = Boolean(sheet.masterySwap);

  const [selected, setSelected] = useState<string[]>(current);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const kept = selected.filter((n) => current.includes(n)).length;
  const changes = selected.length - kept;
  const tooManyChanges = swap && changes > 1;
  const lockedOut = !swap && current.some((n) => !selected.includes(n));
  const valid = selected.length === slots && !tooManyChanges && !lockedOut;

  function toggle(name: string) {
    setError(null);
    setSelected((s) => {
      if (s.includes(name)) return s.filter((n) => n !== name);
      if (s.length >= slots) return s;
      return [...s, name];
    });
  }

  async function save(next: typeof sheet) {
    setSaving(true);
    setError(null);
    try {
      const supabase = createClient();
      const { data, error: e } = await supabase
        .from("campaigns")
        .update({ character_sheet: next, updated_at: new Date().toISOString() })
        .eq("id", campaign.id)
        .select("*")
        .single();
      if (e || !data) throw new Error(e?.message ?? "Could not save your weapons.");
      onDone(data as Campaign);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  function confirm() {
    try {
      void save(applyMastery(sheet, selected));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    }
  }

  const order: MasteryProperty[] = ["Cleave", "Graze", "Nick", "Push", "Sap", "Slow", "Topple", "Vex"];
  const carriedBy = (p: MasteryProperty) => carriedWeapons(sheet).filter((x) => x.mastery === p).map((x) => x.name);

  const groups: { label: string; items: typeof options }[] = [
    { label: "Weapons you carry", items: options.filter((o) => carried.has(o.name)) },
    { label: "Simple weapons", items: options.filter((o) => o.category === "Simple" && !carried.has(o.name)) },
    { label: "Martial weapons", items: options.filter((o) => o.category === "Martial" && !carried.has(o.name)) },
  ];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-2 text-neutral-100">
      <div className="max-h-[94dvh] w-full max-w-xl overflow-y-auto rounded-2xl border-2 border-amber-400 bg-neutral-950 px-4 pb-8 pt-4 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-amber-100">Weapon Mastery</h2>
          <button type="button" onClick={onClose} disabled={saving} className="text-sm text-neutral-400 underline">
            Not now
          </button>
        </div>

        <p className="mb-1 text-sm text-neutral-300">
          {swap
            ? "You finished a Long Rest, so you can change one of your weapon choices."
            : "Choose the weapons you have trained to master. You can change one choice after each Long Rest."}
        </p>
        <p className="mb-3 text-xs text-neutral-400">
          {selected.length} of {slots} chosen. Tap a weapon to choose it, and tap it again to remove it.
          {swap ? " To swap a weapon, first remove one, then choose another." : ""}
        </p>

        {groups
          .filter((g) => g.items.length > 0)
          .map((g) => (
            <div key={g.label} className="mb-3">
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-amber-200">{g.label}</h3>
              <ul className="space-y-1">
                {g.items.map((o) => {
                  const on = selected.includes(o.name);
                  return (
                    <li key={o.name}>
                      <button
                        type="button"
                        onClick={() => toggle(o.name)}
                        disabled={saving}
                        className={`w-full rounded-xl border p-2 text-left ${
                          on ? "border-amber-400 bg-amber-400/15" : "border-neutral-700 bg-neutral-900"
                        }`}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold">
                            {on ? "[x] " : "[ ] "}
                            {o.name}
                          </span>
                          <span className="text-xs text-neutral-400">
                            {o.damage} / {o.mastery}
                          </span>
                        </span>
                        {on && <span className="mt-1 block text-xs text-neutral-300">{MASTERY_TEXT[o.mastery]}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}

        <div className="mb-3 rounded-xl border border-neutral-800 bg-neutral-900 p-3">
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-amber-200">What each mastery does</h3>
          <ul className="space-y-1.5">
            {order.map((p) => {
              const have = carriedBy(p);
              return (
                <li key={p} className="text-xs text-neutral-300">
                  <span className="font-semibold text-amber-100">{p}</span>
                  <span className={have.length > 0 ? "ml-2 text-emerald-300" : "ml-2 text-neutral-500"}>
                    {have.length > 0 ? `You carry: ${have.join(", ")}` : "You carry no weapon with this"}
                  </span>
                  <span className="block text-neutral-400">{MASTERY_TEXT[p]}</span>
                </li>
              );
            })}
          </ul>
        </div>

        {tooManyChanges && <p className="mt-3 text-xs text-red-300">You can change only one choice this time.</p>}
        {lockedOut && (
          <p className="mt-3 text-xs text-red-300">You can only remove a choice after a Long Rest. Keep your current weapons.</p>
        )}
        {error && (
          <p className="mt-3 rounded-xl border border-red-500/50 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>
        )}

        <div className="mt-4 flex gap-3">
          <button
            type="button"
            onClick={() => void save(skipMastery(sheet))}
            disabled={saving || !swap}
            className="w-1/3 rounded-xl border border-neutral-600 p-3 text-sm font-semibold disabled:opacity-40"
          >
            Keep current
          </button>
          <button
            type="button"
            onClick={confirm}
            disabled={saving || !valid}
            className="w-2/3 rounded-xl bg-amber-400 p-3 font-bold text-neutral-950 disabled:opacity-40"
          >
            {saving ? "Saving..." : "Confirm weapons"}
          </button>
        </div>
      </div>
    </div>
  );
}
