"use client";

const OPTIONS = [
  { value: -1, title: "Easy", note: "Moderate and High fights are weaker." },
  { value: 0, title: "Normal", note: "The standard SRD encounter budgets." },
  { value: 1, title: "Hard", note: "All fights are tougher, Low and Moderate most of all." },
];

/** Three buttons to pick how tough the encounters are. It can be changed later by asking the DM. */
export default function DifficultyPicker({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <fieldset className="mb-4">
      <legend className="mb-1 text-sm font-semibold text-amber-100">How hard should the game be?</legend>
      <p className="mb-2 text-xs text-neutral-400">You can ask the Dungeon Master to make it harder or easier at any time during play.</p>
      <div className="grid grid-cols-3 gap-2">
        {OPTIONS.map((o) => (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            className={`rounded-xl border p-3 text-center text-sm ${
              value === o.value ? "border-amber-400 bg-amber-400/10 text-amber-100" : "border-neutral-700 bg-neutral-900 text-neutral-200"
            }`}
          >
            <span className="block font-semibold">{o.title}</span>
            <span className="mt-1 block text-[11px] text-neutral-400">{o.note}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}
