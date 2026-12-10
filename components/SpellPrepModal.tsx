"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { CLASSES } from "@/lib/srd-data";
import type { Campaign } from "@/lib/campaign";
import SpellPicker from "@/components/SpellPicker";
import { applyPrep, prepInfo, skipPrep } from "@/lib/spell-prep";

interface Props {
  campaign: Campaign;
  onClose: () => void;
  onDone: (campaign: Campaign) => void;
}

/**
 * Change prepared spells. Shows every spell the character can prepare in one vertical list,
 * with the current ones already toggled on. Tap a spell to prepare it (its full description opens);
 * tap it again to unprepare it.
 */
export default function SpellPrepModal({ campaign, onClose, onDone }: Props) {
  const sheet = campaign.character_sheet;
  const chance = sheet.spellPrep?.[0];
  const info = chance ? prepInfo(sheet, chance.classId) : null;

  const [selected, setSelected] = useState<string[]>(info?.current ?? []);
  const [seenClass, setSeenClass] = useState(chance?.classId ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // When one class is finished and another is waiting, start from that class's current spells
  if (chance && info && seenClass !== chance.classId) {
    setSeenClass(chance.classId);
    setSelected(info.current);
  }

  if (!chance || !info) {
    return null;
  }

  const className = CLASSES[chance.classId].name;
  const kept = selected.filter((n) => info.current.includes(n)).length;
  const changes = selected.length - kept;
  const tooManyChanges = chance.mode === "one" && changes > 1;
  const valid = selected.length === info.count && !tooManyChanges;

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
      if (e || !data) throw new Error(e?.message ?? "Could not save your spells.");
      const updated = data as Campaign;
      if (!updated.character_sheet.spellPrep?.length) onClose();
      onDone(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  function confirm() {
    if (!chance) return;
    try {
      void save(applyPrep(sheet, chance.classId, selected));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-2 text-neutral-100">
      <div className="max-h-[94dvh] w-full max-w-xl overflow-y-auto rounded-2xl border-2 border-amber-400 bg-neutral-950 px-4 pb-8 pt-4 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-amber-100">Prepare {className} spells</h2>
          <button type="button" onClick={onClose} disabled={saving} className="text-sm text-neutral-400 underline">
            Not now
          </button>
        </div>

        <p className="mb-1 text-sm text-neutral-300">
          You can change your prepared spells ({chance.reason}).{" "}
          {chance.mode === "one"
            ? "You may replace one spell."
            : chance.classId === "wizard"
              ? "Choose from the spells in your spellbook."
              : "You may change any of them."}
        </p>
        <p className="mb-3 text-xs text-neutral-400">
          {selected.length} of {info.count} prepared. Tap a spell to prepare it, and tap it again to unprepare it.
          {chance.mode === "one" ? " To swap a spell, first unprepare one, then pick another." : ""}
        </p>

        <SpellPicker options={info.options} selected={selected} max={info.count} onChange={setSelected} />

        {tooManyChanges && (
          <p className="mt-3 text-xs text-red-300">You can replace only one spell this time.</p>
        )}
        {error && (
          <p className="mt-3 rounded-xl border border-red-500/50 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>
        )}

        <div className="mt-4 flex gap-3">
          <button
            type="button"
            onClick={() => void save(skipPrep(sheet, chance.classId))}
            disabled={saving}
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
            {saving ? "Saving..." : `Confirm prepared spells`}
          </button>
        </div>
      </div>
    </div>
  );
}
