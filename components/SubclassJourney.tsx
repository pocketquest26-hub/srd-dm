"use client";

import { useState } from "react";
import { customSubclassesFor } from "@/lib/custom-subclasses";
import { subclassFeatureList } from "@/lib/srd-subclasses";
import { CLASSES, type ClassId } from "@/lib/srd-data";

/**
 * An expandable box for a hero's subclass, shown right under the class journey: what the subclass is about and every
 * ability it gives, with the ones the hero has already earned marked.
 */
export default function SubclassJourney({ classId, subclass, level }: { classId: ClassId; subclass: string; level: number }) {
  const [open, setOpen] = useState(false);
  const features = subclassFeatureList(subclass);
  const custom = customSubclassesFor(classId).find((c) => c.name === subclass);
  const isSrd = CLASSES[classId]?.srdSubclass === subclass;
  const description = custom?.description ?? (isSrd ? "The SRD subclass for this class." : "");

  return (
    <div className="rounded-xl border border-neutral-800 bg-neutral-900/60 p-3">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between text-left text-sm font-semibold text-amber-200"
      >
        <span>Your subclass: {subclass}</span>
        <span className="text-xs text-neutral-500">{open ? "▲" : "▼"}</span>
      </button>
      {open && (
        <div className="mt-3">
          {description && <p className="mb-3 text-sm text-neutral-300">{description}</p>}
          {features.length === 0 ? (
            <p className="text-xs text-neutral-500">The details of this subclass are recorded on your sheet as you earn them.</p>
          ) : (
            <ul className="space-y-2">
              {features.map((f) => {
                const earned = f.level <= level;
                return (
                  <li
                    key={`${f.level}-${f.name}`}
                    className={`rounded-lg border p-2 text-sm ${earned ? "border-amber-400/40 bg-amber-400/5" : "border-neutral-800 bg-neutral-950"}`}
                  >
                    <p className="font-semibold text-neutral-100">
                      Level {f.level}: {f.name}
                      <span className={`ml-2 text-xs font-normal ${earned ? "text-amber-200" : "text-neutral-500"}`}>
                        {earned ? "gained" : "not yet"}
                      </span>
                    </p>
                    <p className="mt-1 text-xs text-neutral-300">{f.description}</p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
