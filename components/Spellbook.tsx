"use client";

import { longNote, rowNote } from "@/lib/magic-initiate";
import { useState } from "react";
import type { Campaign } from "@/lib/campaign";
import { findSpell } from "@/lib/srd-spells";
import type { SpellEntry, SpellLevel } from "@/lib/srd-data";

const LEVEL_LABEL = (l: number) => (l === 0 ? "Cantrips" : `Level ${l} spells`);

export default function Spellbook({ campaign, onPickSpell }: { campaign: Campaign; onPickSpell: (name: string) => void }) {
  const sc = campaign.character_sheet.spellcasting;
  const [open, setOpen] = useState<string | null>(null);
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
        <p className="mt-2 text-xs text-neutral-500">Tap a spell to read what it does.</p>
      </div>

      {levels.map((lvl) => {
        const spells = sc.spells.filter((s: SpellEntry) => s.level === lvl);
        if (spells.length === 0) return null;
        return (
          <section key={lvl} className="mb-4 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
            <h3 className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-amber-200">
              <span>{LEVEL_LABEL(lvl)}</span>
              {(() => {
                if (lvl === 0) {
                  return (
                    <span className="text-base font-normal leading-none text-amber-200" title="Cantrips can be cast as often as you like" aria-label="Cast at will">
                      ∞
                    </span>
                  );
                }
                const slot = sc.slots[lvl as SpellLevel];
                const left = slot.total - slot.expended;
                if (slot.total <= 0) return null;
                return (
                  <span
                    className="flex flex-wrap justify-end gap-1 text-base leading-none"
                    title={`${left} of ${slot.total} level ${lvl} slots left`}
                    aria-label={`${left} of ${slot.total} slots left`}
                  >
                    {Array.from({ length: slot.total }, (_, i) => (
                      <span key={i} className={i < left ? "text-amber-200" : "text-neutral-600"}>
                        {i < left ? "●" : "○"}
                      </span>
                    ))}
                  </span>
                );
              })()}
            </h3>
            <ul className="space-y-1">
              {spells.map((s) => {
                const prepared = lvl === 0 || s.prepared !== false;
                const ritualOnly = !prepared && s.ritual;
                const castable = prepared || ritualOnly;
                const noSlots = castable && !ritualOnly && !hasSlotFor(lvl);
                const disabled = !castable || noSlots;
                const key = `${s.name}-${s.notes ?? ""}`;
                const isOpen = open === key;
                const info = isOpen ? findSpell(s.name) : undefined;
                return (
                  <li key={key}>
                    <div className="flex items-stretch gap-2">
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => setOpen(isOpen ? null : key)}
                        className={`flex min-w-0 flex-1 items-center justify-between rounded-lg border px-3 py-2 text-left text-sm ${
                          isOpen ? "border-amber-400/70 bg-amber-400/10" : "border-neutral-700 hover:border-amber-400/70"
                        } ${disabled ? "text-neutral-500" : "text-neutral-100"}`}
                      >
                        <span className="min-w-0 break-words">
                          {s.name}
                          {s.concentration ? " (C)" : ""}
                          {s.ritual ? " (R)" : ""}
                        </span>
                        <span className="ml-2 shrink-0 text-xs text-neutral-500">
                          {!castable ? "not prepared" : ritualOnly ? "ritual only" : noSlots ? "no slots left" : rowNote(s.notes)}
                          <span className="ml-2">{isOpen ? "▲" : "▼"}</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => onPickSpell(ritualOnly ? `${s.name} (as a ritual)` : s.name)}
                        className="shrink-0 rounded-lg bg-amber-400 px-4 text-sm font-bold text-neutral-950 disabled:bg-neutral-800 disabled:text-neutral-600"
                      >
                        Cast
                      </button>
                    </div>
                    {isOpen && (
                      <div className="mt-1 rounded-lg border border-neutral-800 bg-neutral-950 p-3 text-sm text-neutral-300">
                        {longNote(s.notes) && <p className="mb-2 text-xs text-amber-200">{longNote(s.notes)}</p>}
                        {info ? (
                          <>
                            <p className="text-xs text-neutral-400">
                              {info.level === 0 ? `${info.school} cantrip` : `Level ${info.level} ${info.school}`}
                              {info.ritual ? " (ritual)" : ""}
                              {info.concentration ? " (concentration)" : ""}
                            </p>
                            <p className="mt-1 text-xs text-neutral-400">
                              Casting time: {info.castingTime} · Range: {info.range} · Components: {info.components} · Duration:{" "}
                              {info.duration}
                            </p>
                            <p className="mt-2 whitespace-pre-wrap leading-relaxed">{info.description}</p>
                            {info.higherLevel && (
                              <p className="mt-2 whitespace-pre-wrap leading-relaxed">
                                <span className="font-semibold text-amber-200">Using a higher-level slot. </span>
                                {info.higherLevel}
                              </p>
                            )}
                          </>
                        ) : (
                          <p className="text-xs text-neutral-500">The description for this spell is not available.</p>
                        )}
                      </div>
                    )}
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
