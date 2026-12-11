"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Campaign, CampaignMessage, Companion } from "@/lib/campaign";
import { getClassLevels } from "@/lib/leveling";
import { COMPANION_ROLES } from "@/lib/companion-roles";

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
  /** Companion whose role the player is being asked about (after choosing Automatic). */
  const [asking, setAsking] = useState<string | null>(null);
  const target = campaign.character_sheet.level;
  const behind = (campaign.notes.companions ?? []).filter((c) => c.inParty && c.sheet.level < target);

  /** True when this level up passes level 3 and the companion has no subclass yet. */
  function needsSubclass(c: Companion): boolean {
    const first = getClassLevels(c.sheet)[0];
    return c.sheet.level < 3 && target >= 3 && !first.subclass;
  }

  async function dmChooses(companionId: string, role?: string) {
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
        body: JSON.stringify({ campaignId: campaign.id, companionId, ...(role ? { role } : {}) }),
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
          Choose how each companion grows yourself (Manual), or let it happen automatically based on their
          temperament and background (Automatic).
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
              {needsSubclass(c) && (
                <p className="mb-2 text-sm text-neutral-200">
                  {c.sheet.name} reaches level 3 and must choose a subclass, their path. How would you like it to be
                  chosen?
                </p>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => onChoose(c.id)}
                  className="flex-1 rounded-lg border border-neutral-600 px-3 py-2 text-sm disabled:opacity-50"
                >
                  Manual
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => setAsking(asking === c.id ? null : c.id)}
                  className="flex-1 rounded-lg bg-amber-600 px-3 py-2 text-sm font-semibold text-neutral-950 disabled:opacity-50"
                >
                  {busy === c.id ? "Choosing..." : "Automatic"}
                </button>
              </div>
              {asking === c.id && (
                <div className="mt-3 rounded-lg border border-amber-500/60 bg-neutral-900 p-3">
                  <p className="mb-2 text-sm text-neutral-200">
                    What role should {c.sheet.name} play in combat and exploration?
                  </p>
                  <div className="grid gap-2">
                    {COMPANION_ROLES[getClassLevels(c.sheet)[0].classId].map((r) => (
                      <button
                        key={r.label}
                        type="button"
                        disabled={busy !== null}
                        onClick={() => dmChooses(c.id, r.label)}
                        className="rounded-lg border border-neutral-600 px-3 py-2 text-left text-sm hover:border-amber-400 disabled:opacity-50"
                      >
                        {r.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => dmChooses(c.id)}
                      className="rounded-lg border border-neutral-700 px-3 py-2 text-left text-sm text-neutral-300 disabled:opacity-50"
                    >
                      No preference, surprise me
                    </button>
                  </div>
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
