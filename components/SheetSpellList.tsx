"use client";

import { longNote, rowNote } from "@/lib/magic-initiate";
import { useState } from "react";
import { findSpell } from "@/lib/srd-spells";
import type { SpellEntry } from "@/lib/srd-data";

/** The spells on a character sheet. Touch a spell to open or close its description. */
export default function SheetSpellList({ spells, onCast }: { spells: SpellEntry[]; onCast?: (spell: string) => void }) {
  const [open, setOpen] = useState<string | null>(null);

  return (
    <ul className="mt-2 space-y-1 text-sm text-neutral-300">
      {spells.map((sp) => {
        const key = `${sp.level}-${sp.name}-${sp.notes ?? ""}`;
        const isOpen = open === key;
        const info = isOpen ? findSpell(sp.name) : undefined;
        return (
          <li key={key}>
            <div className="flex items-stretch gap-2">
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? null : key)}
                className={`flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left ${
                  isOpen ? "border-amber-400/70 bg-amber-400/10" : "border-neutral-700 hover:border-amber-400/70"
                }`}
              >
                <span>
                  {sp.level === 0 ? "Cantrip" : `Level ${sp.level}`}: {sp.name}
                  {sp.level > 0 && sp.prepared === false ? " (in spellbook, not prepared)" : ""}
                  {sp.level > 0 && sp.prepared ? " (prepared)" : ""}
                  {rowNote(sp.notes) ? ` (${rowNote(sp.notes)})` : ""}
                </span>
                <span className="shrink-0 text-xs text-neutral-500">{isOpen ? "▲" : "▼"}</span>
              </button>
              {onCast && !(sp.level > 0 && sp.prepared === false) && (
                <button
                  type="button"
                  onClick={() => onCast(sp.name)}
                  className="shrink-0 rounded-lg bg-amber-600 px-3 text-sm font-semibold text-neutral-950"
                >
                  Cast
                </button>
              )}
            </div>
            {isOpen && (
              <div className="mt-1 rounded-lg border border-neutral-800 bg-neutral-950 p-3 text-sm text-neutral-300">
                {longNote(sp.notes) && <p className="mb-2 text-xs text-amber-200">{longNote(sp.notes)}</p>}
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
  );
}
