"use client";

import { useMemo, useState } from "react";
import type { SrdSpell } from "@/lib/srd-spells";

interface Props {
  /** Spells the player may pick from. */
  options: SrdSpell[];
  /** Names currently chosen. */
  selected: string[];
  /** How many may be chosen. */
  max: number;
  onChange: (names: string[]) => void;
}

function levelLabel(level: number): string {
  return level === 0 ? "Cantrips" : `Level ${level} spells`;
}

function Detail({ label, value }: { label: string; value: string }) {
  if (!value) return null;
  return (
    <div>
      <span className="font-semibold text-neutral-200">{label}: </span>
      {value}
    </div>
  );
}

/**
 * A list of spells. Tap a spell to choose it (its details open). Tap it again to deselect it.
 */
export default function SpellPicker({ options, selected, max, onChange }: Props) {
  const [query, setQuery] = useState("");
  const full = selected.length >= max;

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = q ? options.filter((s) => s.name.toLowerCase().includes(q)) : options;
    const map = new Map<number, SrdSpell[]>();
    for (const s of filtered) map.set(s.level, [...(map.get(s.level) ?? []), s]);
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  }, [options, query]);

  function toggle(name: string) {
    if (selected.includes(name)) onChange(selected.filter((n) => n !== name));
    else if (!full) onChange([...selected, name]);
  }

  return (
    <div>
      <input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search spells"
        className="mb-3 w-full rounded-xl border border-neutral-700 bg-neutral-900 p-2 text-base outline-none focus:border-amber-400"
      />

      {groups.length === 0 && <p className="text-sm text-neutral-500">No spells match.</p>}

      {groups.map(([level, spells]) => (
        <div key={level} className="mb-4">
          <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-400">
            {levelLabel(level)}
          </h4>
          <div className="grid gap-2">
            {spells.map((s) => {
              const picked = selected.includes(s.name);
              const blocked = !picked && full;
              return (
                <button
                  key={s.name}
                  type="button"
                  aria-pressed={picked}
                  disabled={blocked}
                  onClick={() => toggle(s.name)}
                  className={`w-full rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-40 ${
                    picked
                      ? "border-amber-400 bg-amber-400/10"
                      : "border-neutral-700 bg-neutral-900 hover:border-neutral-500"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{s.name}</span>
                    <span className="shrink-0 text-xs text-neutral-400">
                      {s.level === 0 ? "Cantrip" : `Level ${s.level}`} / {s.school}
                      {s.concentration ? " / C" : ""}
                      {s.ritual ? " / R" : ""}
                    </span>
                  </div>

                  {picked && (
                    <div className="mt-2 space-y-1 text-xs leading-relaxed text-neutral-300">
                      <Detail label="Casting Time" value={s.castingTime} />
                      <Detail label="Range" value={s.range} />
                      <Detail label="Components" value={s.components} />
                      <Detail label="Duration" value={s.duration} />
                      <p className="mt-2 whitespace-pre-wrap">{s.description}</p>
                      {s.higherLevel && (
                        <p className="whitespace-pre-wrap">
                          <span className="font-semibold text-neutral-200">Using a Higher-Level Spell Slot: </span>
                          {s.higherLevel}
                        </p>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
