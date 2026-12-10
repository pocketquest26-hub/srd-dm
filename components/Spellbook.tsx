"use client";

import type { Campaign } from "@/lib/campaign";
import type { SpellEntry, SpellLevel } from "@/lib/srd-data";

const LEVEL_LABEL = (l: number) => (l === 0 ? "Cantrips" : `Level ${l} spells`);

export default function Spellbook({ campaign, onPickSpell }: { campaign: Campaign; onPickSpell: (name: string) => void }) {
  const sc = campaign.character_sheet.spellcasting;
  if (!sc) return null;

  const levels = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
  const slotLevels = ([1, 2, 3, 4, 5, 6, 7, 8, 9] as SpellLevel[]).filter((l) => sc.slots[l].total > 0);
  const hasSlotFor = (spellLevel: number) =>
    spellLevel === 0 || slotLevels.some((l) => l >= spellLevel && sc.slots[l].total - sc.slots[l].expended > 0);

  return (
    <div>
      <div className="mb-4 rounded-xl border border-neutral-800 bg-neutral-900 p-4 text-sm text-neutral-300">
        <div>
          Spell save DC {sc.saveDC} · Spell attack {sc.attackBonus >= 0 ? "+" : ""}
          {sc.attackBonus}
        </div>
        {slotLevels.length > 0 && (
          <div className="mt-1">
            Spell slots left:{" "}
            {slotLevels.map((l) => `L${l} ${sc.slots[l].total - sc.slots[l].expended}/${sc.slots[l].total}`).join(" · ")}
          </div>
        )}
        <p className="mt-2 text-xs text-neutral-500">Tap a spell to put it in your message box.</p>
      </div>

      {levels.map((lvl) => {
        const spells = sc.spells.filter((s: SpellEntry) => s.level === lvl);
        if (spells.length === 0) return null;
        return (
          <section key={lvl} className="mb-4 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200">{LEVEL_LABEL(lvl)}</h3>
            <ul className="space-y-1">
              {spells.map((s) => {
                const prepared = lvl === 0 || s.prepared !== false;
                const ritualOnly = !prepared && s.ritual;
                const castable = prepared || ritualOnly;
                const noSlots = castable && !ritualOnly && !hasSlotFor(lvl);
                const disabled = !castable || noSlots;
                return (
                  <li key={`${s.name}-${s.notes ?? ""}`}>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onPickSpell(ritualOnly ? `${s.name} (as a ritual)` : s.name)}
                      className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-sm ${
                        disabled
                          ? "border-neutral-800 text-neutral-600"
                          : "border-neutral-700 text-neutral-100 hover:border-amber-400/70"
                      }`}
                    >
                      <span>
                        {s.name}
                        {s.concentration ? " (C)" : ""}
                        {s.ritual ? " (R)" : ""}
                      </span>
                      <span className="ml-2 shrink-0 text-xs text-neutral-500">
                        {!castable ? "not prepared" : ritualOnly ? "ritual only" : noSlots ? "no slots left" : s.notes ?? ""}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
