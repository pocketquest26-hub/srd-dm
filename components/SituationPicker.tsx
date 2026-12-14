"use client";

import { REGIONAL_SITUATIONS } from "@/lib/campaign";

/** Lets the player choose the trouble that stirs in the region, or leave it to chance. */
export default function SituationPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const options = [
    { id: "random", title: "Surprise me", summary: "The game picks one at random and keeps it a secret." },
    ...REGIONAL_SITUATIONS.map((r) => ({ id: r.id, title: r.title, summary: r.summary })),
  ];
  return (
    <fieldset className="mb-4">
      <legend className="mb-2 text-sm font-semibold text-amber-100">What trouble stirs in the region?</legend>
      <div className="space-y-2">
        {options.map((o) => (
          <label
            key={o.id}
            className={`block cursor-pointer rounded-xl border p-3 text-sm ${
              value === o.id ? "border-amber-400 bg-amber-400/10" : "border-neutral-700 bg-neutral-900"
            }`}
          >
            <input type="radio" name="situation" className="mr-2" checked={value === o.id} onChange={() => onChange(o.id)} />
            <span className="font-semibold text-neutral-100">{o.title}</span>
            <span className="mt-1 block text-xs text-neutral-400">{o.summary}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
