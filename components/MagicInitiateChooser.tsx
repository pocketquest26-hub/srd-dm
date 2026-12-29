"use client";

import SpellPicker from "@/components/SpellPicker";
import { MI_ABILITIES, MI_ABILITY_NAME, MI_LISTS, miOptions, type MiList } from "@/lib/magic-initiate";
import type { AbilityKey } from "@/lib/srd-data";

export interface MiChoice {
  list: MiList | null;
  ability: AbilityKey | null;
  cantrips: string[];
  spell: string | null;
}

interface Props {
  /** The spell list the feat fixes, or null when the player picks it too. */
  fixedList: MiList | null;
  value: MiChoice;
  /** Spells the character already knows (they cannot be picked twice). */
  known: string[];
  onChange: (next: MiChoice) => void;
}

function Pill({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-3 py-2 text-sm transition ${
        on ? "border-amber-400 bg-amber-400/15 text-amber-100" : "border-neutral-700 bg-neutral-900 text-neutral-200 hover:border-neutral-500"
      }`}
    >
      {children}
    </button>
  );
}

function Box({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-4 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200">{title}</h3>
      {children}
    </section>
  );
}

/** Choose the two cantrips, the level 1 spell and the ability for one Magic Initiate feat. */
export default function MagicInitiateChooser({ fixedList, value, known, onChange }: Props) {
  const list = fixedList ?? value.list;
  return (
    <div>
      {!fixedList && (
        <Box title="Spell list">
          <div className="flex flex-wrap gap-2">
            {MI_LISTS.map((l) => (
              <Pill key={l} on={value.list === l} onClick={() => onChange({ ...value, list: l, cantrips: [], spell: null })}>
                {l}
              </Pill>
            ))}
          </div>
        </Box>
      )}

      <Box title="Spellcasting ability for these spells">
        <div className="flex flex-wrap gap-2">
          {MI_ABILITIES.map((k) => (
            <Pill key={k} on={value.ability === k} onClick={() => onChange({ ...value, ability: k })}>
              {MI_ABILITY_NAME[k]}
            </Pill>
          ))}
        </div>
        <p className="mt-2 text-xs text-neutral-400">This sets the save DC and attack bonus for the three spells below.</p>
      </Box>

      {list ? (
        <>
          <Box title={`${list} cantrips (${value.cantrips.length} of 2)`}>
            <SpellPicker
              options={miOptions(list, 0, known)}
              selected={value.cantrips}
              max={2}
              onChange={(names) => onChange({ ...value, list, cantrips: names })}
            />
          </Box>
          <Box title={`${list} level 1 spell (${value.spell ? 1 : 0} of 1)`}>
            <p className="mb-2 text-xs text-neutral-400">
              It is always prepared. You can cast it once per Long Rest without a spell slot, or with a spell slot.
            </p>
            <SpellPicker
              options={miOptions(list, 1, known)}
              selected={value.spell ? [value.spell] : []}
              max={1}
              onChange={(names) => onChange({ ...value, list, spell: names[0] ?? null })}
            />
          </Box>
        </>
      ) : (
        <p className="text-sm text-neutral-400">Choose a spell list first.</p>
      )}
    </div>
  );
}

export function miChoiceComplete(c: MiChoice, fixedList: MiList | null): boolean {
  return Boolean((fixedList ?? c.list) && c.ability && c.cantrips.length === 2 && c.spell);
}
