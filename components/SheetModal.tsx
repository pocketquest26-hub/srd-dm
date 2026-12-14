"use client";

import { useState } from "react";
import SheetView from "@/components/SheetView";
import type { Campaign } from "@/lib/campaign";

interface Props {
  campaign: Campaign;
  onClose: () => void;
  /** Open the "DM chooses or you choose" window for companions who can level up. */
  onCompanionLevels: () => void;
}

/** The character sheet window: your sheet and your companions' sheets. */
export default function SheetModal({ campaign, onClose, onCompanionLevels }: Props) {
  const [who, setWho] = useState<string>("me");

  const companions = (campaign.notes.companions ?? []).filter((c) => c.inParty);
  const selected = companions.find((c) => c.id === who);
  const sheet = selected ? selected.sheet : campaign.character_sheet;
  const behind = companions.filter((c) => c.sheet.level < campaign.character_sheet.level);

  return (
    <div className="fixed inset-0 z-30 overflow-y-auto bg-neutral-950">
      <div className="mx-auto max-w-xl px-4 pb-12 pt-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-amber-100">Character Sheet</h2>
          <button type="button" onClick={onClose} className="rounded-lg border border-neutral-600 px-3 py-1 text-sm">
            Close
          </button>
        </div>

        {!selected && campaign.portrait_url && (
          <div className="mb-4 flex justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={campaign.portrait_url}
              alt={`Portrait of ${campaign.character_sheet.name}`}
              className="max-h-80 w-auto rounded-2xl border border-amber-900 object-cover"
            />
          </div>
        )}

        {(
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
      </div>
    </div>
  );
}
