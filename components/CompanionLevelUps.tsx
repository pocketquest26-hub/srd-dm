"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Campaign, CampaignMessage, Companion } from "@/lib/campaign";
import { CLASSES } from "@/lib/srd-data";
import { customSubclassesFor } from "@/lib/custom-subclasses";
import { getClassLevels } from "@/lib/leveling";

interface Props {
  campaign: Campaign;
  onClose: () => void;
  /** The player wants to pick this companion's level-up themselves. */
  onChoose: (companionId: string) => void;
  /** The DM levelled a companion up. */
  onDone: (update: { campaign: Campaign; message: CampaignMessage | null }) => void;
}

/** Lists companions who are behind the player's level and asks how each should grow. */
export default function CompanionLevelUps({ campaign, onClose, onChoose, onDone }: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  /** Companion whose subclass the player is being asked about. */
  const [asking, setAsking] = useState<string | null>(null);
  const target = campaign.character_sheet.level;
  const behind = (campaign.notes.companions ?? []).filter((c) => c.inParty && c.sheet.level < target);

  /** True when this level up passes level 3 and the companion has no subclass yet. */
  function needsSubclass(c: Companion): boolean {
    const first = getClassLevels(c.sheet)[0];
    return c.sheet.level < 3 && target >= 3 && !first.subclass;
  }

  function subclassNames(c: Companion): string[] {
    const classId = getClassLevels(c.sheet)[0].classId;
    return [CLASSES[classId].srdSubclass, ...customSubclassesFor(classId).map((x) => x.name)];
  }

  async function dmChooses(companionId: string, subclass?: string) {
    setAsking(null);
    setBusy(companionId);
    setError("");
    try {
      const supabase = createClient();
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      const response = await fetch("/api/companion/levelup", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ campaignId: campaign.id, companionId, ...(subclass ? { subclass } : {}) }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error ?? "The level up did not work. Please try again.");
      onDone({ campaign: data.campaign as Campaign, message: (data.message as CampaignMessage | null) ?? null });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
      <div className="max-h-[94dvh] w-full max-w-md overflow-y-auto rounded-2xl border-2 border-amber-400 bg-neutral-950 p-4 text-neutral-100 shadow-2xl">
        <h2 className="mb-1 text-lg font-bold text-amber-100">Companions can level up</h2>
        <p className="mb-3 text-sm text-neutral-400">
          Let the Dungeon Master choose how each companion grows, based on their temperament and background, or choose
          for them yourself.
        </p>
        {behind.length === 0 && <p className="text-sm text-neutral-300">All your companions are at your level.</p>}
        <ul className="space-y-3">
          {behind.map((c) => (
            <li key={c.id} className="rounded-lg border border-neutral-800 p-3">
              <div className="font-medium text-amber-100">{c.sheet.name}</div>
              <div className="mb-2 text-xs text-neutral-400">
                Level {c.sheet.level} to {target}
                {c.temperament ? ` · ${c.temperament}` : ""}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => (needsSubclass(c) ? setAsking(c.id) : dmChooses(c.id))}
                  className="flex-1 rounded-lg bg-amber-600 px-3 py-2 text-sm font-semibold text-neutral-950 disabled:opacity-50"
                >
                  {busy === c.id ? "Choosing..." : "DM chooses"}
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => onChoose(c.id)}
                  className="flex-1 rounded-lg border border-neutral-600 px-3 py-2 text-sm disabled:opacity-50"
                >
                  I&apos;ll choose
                </button>
              </div>
              {asking === c.id && (
                <div className="mt-3 rounded-lg border border-amber-500/60 bg-neutral-900 p-3">
                  <p className="mb-2 text-sm text-neutral-200">
                    {c.sheet.name} reaches level 3 and must choose a subclass, their path. Pick it yourself, or let the
                    Dungeon Master decide.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {subclassNames(c).map((name) => (
                      <button
                        key={name}
                        type="button"
                        onClick={() => dmChooses(c.id, name)}
                        className="rounded-full border border-neutral-600 px-3 py-1.5 text-sm hover:border-amber-400"
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => dmChooses(c.id)}
                    className="mt-2 w-full rounded-lg bg-amber-600 px-3 py-2 text-sm font-semibold text-neutral-950"
                  >
                    Let the DM decide
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
        {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
        <button
          type="button"
          onClick={onClose}
          disabled={busy !== null}
          className="mt-4 w-full rounded-lg border border-neutral-700 px-3 py-2 text-sm"
        >
          {behind.length === 0 ? "Close" : "Later"}
        </button>
      </div>
    </div>
  );
}
