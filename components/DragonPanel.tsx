import type { ReactNode } from "react";
import type { PlaySheet } from "@/lib/campaign";
import {
  AGES,
  COLORS,
  ageUpCheck,
  attunementSlots,
  attunedCount,
  difficultyRating,
  hoardBonus,
  hoardReach,
  hoardValue,
  isRobbed,
  nextStep,
  perkLabel,
  perkPointsLeft,
  stolenValue,
} from "@/lib/dragon";

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-4 rounded-xl border border-amber-900 bg-neutral-900 p-4">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200">{title}</h3>
      {children}
    </section>
  );
}

const gp = (n: number) => `${n.toLocaleString("en-US")} gp`;

/** The dragon's growth, difficulty rating and hoard, shown on the sheet. */
export default function DragonPanel({ sheet }: { sheet: PlaySheet }) {
  const d = sheet.dragon;
  if (!d) return null;
  const age = AGES[d.age];
  const step = nextStep(d.age, d.xpInAge);
  const up = ageUpCheck(d);
  const left = perkPointsLeft(d);
  const hb = hoardBonus(d);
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
      <Panel title="Hoard">
        <p className="text-sm text-neutral-200">
          Worth {gp(hoardValue(d))}. Hoard Bonus +{hb}. Hoard Reach {hoardReach(d)} miles. Lair radius {age.lair}.
        </p>
        <p className="text-sm text-neutral-300">
          Attunement slots used: {attunedCount(d)} of {attunementSlots(d)}.
          {stolenValue(d) > 0 ? ` Stolen: ${gp(stolenValue(d))}.` : ""}
          {isRobbed(d) ? " ROBBED: a quarter or more is gone." : ""}
        </p>
        {d.ledger.length > 0 ? (
          <ul className="mt-2 space-y-1 text-sm text-neutral-300">
            {d.ledger.map((i) => (
              <li key={i.id} className="flex justify-between gap-2">
                <span>
                  {i.name}{(i.quantity ?? 1) > 1 ? ` x${i.quantity}` : ""} <span className="text-xs text-neutral-500">({i.where}, {i.status})</span>
                </span>
                <span>{gp(i.value)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-sm text-neutral-500">Nothing in the hoard yet.</p>
        )}
      </Panel>
    </>
  );
}
