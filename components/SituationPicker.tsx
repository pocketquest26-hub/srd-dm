"use client";

import { THREAT_CATEGORIES, DRAGON_THREAD_CHOICES } from "@/lib/threat-generator";

/**
 * Lets the player choose the overall kind of trouble, or leave everything to chance.
 * Only the flavor is chosen here; the exact villain, names, places and details are rolled in secret and never shown.
 */
export default function SituationPicker({
  value,
  onChange,
  dragon = false,
}: {
  value: string;
  onChange: (id: string) => void;
  dragon?: boolean;
}) {
  const options = dragon
    ? DRAGON_THREAD_CHOICES.map((o) => ({ id: o.id, title: o.title, summary: o.summary }))
    : [
        { id: "random", title: "Surprise me", summary: "Everything is rolled in secret: the kind of trouble and every detail of it." },
        ...THREAT_CATEGORIES.map((c) => ({ id: c.id, title: c.title, summary: c.summary })),
      ];
  return (
    <fieldset className="mb-4">
      <legend className="mb-1 text-sm font-semibold text-amber-100">
        {dragon ? "What trouble follows you?" : "What kind of trouble stirs in the region?"}
      </legend>
      <p className="mb-2 text-xs text-neutral-400">
        You only choose the flavor. The villain, the names, the places and how it unfolds are rolled in secret, so no two
        adventures are the same.
      </p>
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
