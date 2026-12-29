"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Campaign } from "@/lib/campaign";
import MagicInitiateChooser, { miChoiceComplete, type MiChoice } from "@/components/MagicInitiateChooser";
import { applyMagicInitiate, miListOfName, pendingMiFeats, type MiPick } from "@/lib/magic-initiate";

interface Props {
  campaign: Campaign;
  onClose: () => void;
  onDone: (campaign: Campaign) => void;
}

/** Choose the spells for a Magic Initiate feat the character already has but never picked for. */
export default function MagicInitiateModal({ campaign, onClose, onDone }: Props) {
  const sheet = campaign.character_sheet;
  const pending = pendingMiFeats(sheet)[0];
  const fixed = pending ? miListOfName(pending.name) : null;
  const [choice, setChoice] = useState<MiChoice>({ list: fixed, ability: null, cantrips: [], spell: null });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!pending) return null;
  const known = (sheet.spellcasting?.spells ?? []).map((s) => s.name);
  const ok = miChoiceComplete(choice, fixed);

  async function save() {
    if (!pending || !ok) return;
    setSaving(true);
    setError(null);
    try {
      const pick: MiPick = {
        list: (fixed ?? choice.list) as MiPick["list"],
        ability: choice.ability as MiPick["ability"],
        cantrips: choice.cantrips,
        spell: choice.spell as string,
      };
      const next = applyMagicInitiate(sheet, pending.name, pick);
      const supabase = createClient();
      const { data, error: e } = await supabase
        .from("campaigns")
        .update({ character_sheet: next, updated_at: new Date().toISOString() })
        .eq("id", campaign.id)
        .select("*")
        .single();
      if (e || !data) throw new Error(e?.message ?? "Could not save your spells.");
      const updated = data as Campaign;
      onDone(updated);
      if (pendingMiFeats(updated.character_sheet).length === 0) onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-2 text-neutral-100">
      <div className="max-h-[94dvh] w-full max-w-xl overflow-y-auto rounded-2xl border-2 border-amber-400 bg-neutral-950 px-4 pb-8 pt-4 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-amber-100">Choose your Magic Initiate spells</h2>
          <button type="button" onClick={onClose} disabled={saving} className="text-sm text-neutral-400 underline">
            Not now
          </button>
        </div>
        <p className="mb-4 text-sm text-neutral-300">
          Your {pending.name} feat ({pending.source ?? "feat"}) gives you two cantrips and one level 1 spell. Tap a spell to
          read it and choose it; tap it again to deselect.
        </p>

        <MagicInitiateChooser fixedList={fixed} value={choice} known={known} onChange={setChoice} />

        {error && <p className="mt-3 rounded-xl border border-red-500/50 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
        <button
          type="button"
          onClick={() => void save()}
          disabled={saving || !ok}
          className="mt-2 w-full rounded-xl bg-amber-400 p-3 font-bold text-neutral-950 disabled:opacity-40"
        >
          {saving ? "Saving..." : "Confirm my spells"}
        </button>
      </div>
    </div>
  );
}
