"use client";

import { useState } from "react";
import { CLASS_ENDGAME, classProgression, featureNote } from "@/lib/class-progression";
import { classFeatureText } from "@/lib/class-feature-text";
import { CLASSES, type ClassId } from "@/lib/srd-data";

/** What to show beside a feature name: the full summary when we have one, otherwise the short note. */
function explain(classId: string, name: string): string | undefined {
  if (/^(Subclass feature|.* Subclass)$/i.test(name.trim())) return "Your subclass gives you new abilities here. They are listed in the subclass box below.";
  return classFeatureText(classId, name) ?? featureNote(name);
}

/**
 * "See the whole journey": an expandable list of what a class gains at every level, 1 to 20, so new players can see where
 * a class is heading. Pass `level` on a character sheet to mark where the hero is now.
 */
export default function ClassJourney({ classId, level }: { classId: ClassId; level?: number }) {
  const [open, setOpen] = useState(false);
  const rows = classProgression(classId);
  if (rows.length === 0) return null;
  const name = CLASSES[classId]?.name ?? classId;

  return (
    <div className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-3">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between text-left text-sm font-semibold text-amber-200"
      >
        <span>See the whole {name} journey, levels 1 to 20</span>
        <span className="text-xs text-neutral-500">{open ? "▲" : "▼"}</span>
      </button>
      {open && (
        <div className="mt-3">
          {CLASS_ENDGAME[classId] && <p className="mb-3 text-sm text-neutral-300">{CLASS_ENDGAME[classId]}</p>}
          <ol className="space-y-2">
            {rows.map((r) => {
              const here = level === r.level;
              const reached = typeof level === "number" && r.level <= level;
              return (
                <li
                  key={r.level}
                  className={`rounded-lg border p-2 text-sm ${
                    here
                      ? "border-amber-400 bg-amber-400/10"
                      : reached
                        ? "border-neutral-700 bg-neutral-900"
                        : "border-neutral-800 bg-neutral-950"
                  }`}
                >
                  <p className="font-semibold text-neutral-100">
                    Level {r.level}
                    {here ? <span className="ml-2 text-xs font-normal text-amber-200">you are here</span> : null}
                  </p>
                  {r.features.length === 0 ? (
                    <p className="text-xs text-neutral-500">More spell slots and power of your existing features.</p>
                  ) : (
                    <ul className="mt-1 space-y-0.5">
                      {r.features.map((f, i) => (
                        <li key={`${f}-${i}`} className="text-neutral-300">
                          <span className="font-medium">{f}</span>
                          {explain(classId, f) ? <span className="text-xs text-neutral-400"> - {explain(classId, f)}</span> : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
          <p className="mt-3 text-xs text-neutral-500">
            Subclass features arrive at levels set by the subclass you choose at level 3. Names are from the SRD 5.2.1 (CC-BY-4.0).
          </p>
        </div>
      )}
    </div>
  );
}
