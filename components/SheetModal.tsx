"use client";

import { useState } from "react";
import SheetView from "@/components/SheetView";
import type { Campaign } from "@/lib/campaign";
import type { SpellEntry, SpellLevel } from "@/lib/srd-data";

interface Props {
  campaign: Campaign;
  onClose: () => void;
  /** A spell was tapped in the spellbook: put it in the prompt box. */
  onPickSpell: (spellName: string) => void;
  /** Open the "DM chooses or you choose" window for companions who can level up. */
  onCompanionLevels: () => void;
}

type SheetTab = "sheet" | "spellbook";

const LEVEL_LABEL = (l: number) => (l === 0 ? "Cantrips" : `Level ${l} spells`);

function Spellbook({ campaign, onPickSpell }: { campaign: Campaign; onPickSpell: (name: string) => void }) {
  const sc = campaign.character_sheet.spellcasting;
  if (!sc) return null;

  const levels = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
  const slotLevels = ([1, 2, 3, 4, 5, 6, 7, 8, 9] as SpellLevel[]).filter((l) => sc.slots[l].total > 0);
  const hasSlotFor = (spellLevel: number) =>
    spellLevel === 0 || slotLevels.some((l) => l >= spellLevel && sc.slots[l].total - sc.slots[l].expended > 0);

  return (
    <div>
      <div className="mb-4 rounded-xl border border-neutral-800 bg-neutral-900 p-4 text-sm text-neutral-300">
        <div>
          Spell save DC {sc.saveDC} · Spell attack {sc.attackBonus >= 0 ? "+" : ""}
          {sc.attackBonus}
        </div>
        {slotLevels.length > 0 && (
          <div className="mt-1">
            Spell slots left:{" "}
            {slotLevels.map((l) => `L${l} ${sc.slots[l].total - sc.slots[l].expended}/${sc.slots[l].total}`).join(" · ")}
          </div>
        )}
        <p className="mt-2 text-xs text-neutral-500">Tap a spell to put it in your message box.</p>
      </div>

      {levels.map((lvl) => {
        const spells = sc.spells.filter((s: SpellEntry) => s.level === lvl);
        if (spells.length === 0) return null;
        return (
          <section key={lvl} className="mb-4 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200">{LEVEL_LABEL(lvl)}</h3>
            <ul className="space-y-1">
              {spells.map((s) => {
                const prepared = lvl === 0 || s.prepared !== false;
                const ritualOnly = !prepared && s.ritual;
                const castable = prepared || ritualOnly;
                const noSlots = castable && !ritualOnly && !hasSlotFor(lvl);
                const disabled = !castable || noSlots;
                return (
                  <li key={`${s.name}-${s.notes ?? ""}`}>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onPickSpell(ritualOnly ? `${s.name} (as a ritual)` : s.name)}
                      className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-sm ${
                        disabled
                          ? "border-neutral-800 text-neutral-600"
                          : "border-neutral-700 text-neutral-100 hover:border-amber-400/70"
                      }`}
                    >
                      <span>
                        {s.name}
                        {s.concentration ? " (C)" : ""}
                        {s.ritual ? " (R)" : ""}
                      </span>
                      <span className="ml-2 shrink-0 text-xs text-neutral-500">
                        {!castable ? "not prepared" : ritualOnly ? "ritual only" : noSlots ? "no slots left" : s.notes ?? ""}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/** The character sheet window: your sheet and your companions' sheets, plus the spellbook for spellcasters. */
export default function SheetModal({ campaign, onClose, onPickSpell, onCompanionLevels }: Props) {
  const [tab, setTab] = useState<SheetTab>("sheet");
  const [who, setWho] = useState<string>("me");

  const companions = (campaign.notes.companions ?? []).filter((c) => c.inParty);
  const selected = companions.find((c) => c.id === who);
  const sheet = selected ? selected.sheet : campaign.character_sheet;
  const isCaster = Boolean(campaign.character_sheet.spellcasting);
  const behind = companions.filter((c) => c.sheet.level < campaign.character_sheet.level);

  return (
    <div className="fixed inset-0 z-30 overflow-y-auto bg-neutral-950">
      <div className="mx-auto max-w-xl px-4 pb-12 pt-4">
        <div className="mb-3 flex items-center justify-between">
          <nav className="flex gap-1">
            <button
              type="button"
              onClick={() => setTab("sheet")}
              className={`rounded-lg px-3 py-1 text-sm font-semibold ${
                tab === "sheet" ? "bg-neutral-800 text-amber-100" : "text-neutral-400"
              }`}
            >
              Character Sheet
            </button>
            {isCaster && (
              <button
                type="button"
                onClick={() => setTab("spellbook")}
                className={`rounded-lg px-3 py-1 text-sm font-semibold ${
                  tab === "spellbook" ? "bg-neutral-800 text-amber-100" : "text-neutral-400"
                }`}
              >
                Spellbook
              </button>
            )}
          </nav>
          <button type="button" onClick={onClose} className="rounded-lg border border-neutral-600 px-3 py-1 text-sm">
            Close
          </button>
        </div>

        {tab === "sheet" && (
          <>
            {companions.length > 0 && (
              <div className="mb-4 flex flex-wrap gap-2">
                {[{ id: "me", name: campaign.character_sheet.name }, ...companions.map((c) => ({ id: c.id, name: c.sheet.name }))].map(
                  (p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setWho(p.id)}
                      className={`rounded-full border px-3 py-1 text-xs ${
                        who === p.id ? "border-amber-400 bg-amber-400/10 text-amber-100" : "border-neutral-700 text-neutral-300"
                      }`}
                    >
                      {p.name}
                    </button>
                  ),
                )}
              </div>
            )}
            {selected && (
              <p className="mb-3 text-xs text-neutral-400">
                Companion · {selected.temperament || "no temperament noted"}
              </p>
            )}
            {behind.length > 0 && (
              <button
                type="button"
                onClick={onCompanionLevels}
                className="mb-4 w-full rounded-lg bg-amber-600 px-3 py-2 text-sm font-semibold text-neutral-950"
              >
                Companions can level up
              </button>
            )}
            <SheetView sheet={sheet} />
          </>
        )}

        {tab === "spellbook" && isCaster && <Spellbook campaign={campaign} onPickSpell={onPickSpell} />}
      </div>
    </div>
  );
}
