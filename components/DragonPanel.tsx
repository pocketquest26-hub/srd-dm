import type { ReactNode } from "react";
import type { PlaySheet } from "@/lib/campaign";
import {
  AGES,
  COLORS,
  ageUpCheck,
  difficultyRating,
  nextStep,
  perkLabel,
  perkPointsLeft,
} from "@/lib/dragon";

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-4 rounded-xl border border-amber-900 bg-neutral-900 p-4">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200">{title}</h3>
      {children}
    </section>
  );
}

/** The dragon's growth and difficulty rating, shown on the sheet. */
export default function DragonPanel({ sheet }: { sheet: PlaySheet }) {
  const d = sheet.dragon;
  if (!d) return null;
  const age = AGES[d.age];
  const step = nextStep(d.age, d.xpInAge, d.hatchLegacy);
  const up = ageUpCheck(d);
  const left = perkPointsLeft(d);
  return (
    <>
      <Panel title="Dragon growth">
        <p className="text-sm text-neutral-200">
          {age.name} {COLORS[d.color].name} Dragon, level {sheet.level}. Difficulty rating {difficultyRating(d)}.
        </p>
        <p className="text-sm text-neutral-300">
          XP this age: {d.xpInAge.toLocaleString("en-US")}. Next level in {(step.cost - step.have).toLocaleString("en-US")} XP.
        </p>
        <p className="text-sm text-neutral-300">Perks to spend: {left}. Swaps left: {d.swapsLeft}.</p>
        <p className="mt-1 text-sm text-neutral-300">
          Perks chosen: {d.perks.length ? d.perks.map(perkLabel).join("; ") : "none yet"}
        </p>
        {up.next && (
          <div className="mt-2 text-sm text-neutral-300">
            <p className="font-semibold text-amber-100">To become {up.next}:</p>
            {up.ok ? (
              <p className="text-green-300">All requirements met. Use the Growth button to age up.</p>
            ) : (
              <ul className="list-disc pl-5">
                {up.needs.map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Panel>
    </>
  );
}
