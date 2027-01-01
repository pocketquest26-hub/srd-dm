"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Campaign, CampaignMessage } from "@/lib/campaign";
import { CLASSES, type ClassId } from "@/lib/srd-data";
import { errText } from "@/lib/error-text";

interface Props {
  campaign: Campaign;
  onClose: () => void;
  onDone: (update: { campaign: Campaign; message: CampaignMessage | null }) => void;
}

/** A new companion has joined: the player chooses between the two classes the story fits them to. */
export default function CompanionClassChoice({ campaign, onClose, onDone }: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const pending = (campaign.notes.classChoice ?? [])[0];
  const companion = pending ? (campaign.notes.companions ?? []).find((c) => c.id === pending.companionId) : undefined;
  if (!pending || !companion) return null;
  const sheet = companion.sheet;

  async function choose(classId: string) {
    if (!pending) return;
    setBusy(classId);
    setError("");
    try {
      const supabase = createClient();
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      const response = await fetch("/api/companion/class", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ campaignId: campaign.id, companionId: pending.companionId, classId }),
      });
      const data = (await response.json()) as { campaign?: Campaign; message?: CampaignMessage | null; error?: string };
      if (!response.ok || !data.campaign) throw new Error(data.error ?? "Could not save the class.");
      onDone({ campaign: data.campaign, message: data.message ?? null });
    } catch (e) {
      setError(errText(e, "Something went wrong."));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-2 text-neutral-100">
      <div className="max-h-[94dvh] w-full max-w-xl overflow-y-auto rounded-2xl border-2 border-amber-400 bg-neutral-950 px-4 pb-6 pt-4 shadow-2xl">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="text-lg font-bold text-amber-100">Choose {sheet.name}&apos;s class</h2>
          <button type="button" onClick={onClose} disabled={busy !== null} className="text-sm text-neutral-400 underline">
            Not now
          </button>
        </div>
        <p className="mb-4 text-sm text-neutral-300">
          From what the story showed of {sheet.name}, two classes fit. {sheet.name} joins at level {sheet.level} with the gear they
          already carry; the class sets their features, skills and hit points.
        </p>
        <div className="space-y-3">
          {pending.options.map((id) => {
            const info = CLASSES[id as ClassId];
            if (!info) return null;
            return (
              <button
                key={id}
                type="button"
                disabled={busy !== null}
                onClick={() => void choose(id)}
                className="w-full rounded-xl border border-neutral-700 bg-neutral-900 p-3 text-left hover:border-amber-400 disabled:opacity-50"
              >
                <span className="block font-bold text-amber-100">
                  {info.name}
                  {sheet.classId === id ? " (as they joined)" : ""}
                  {busy === id ? " ..." : ""}
                </span>
                <span className="mt-1 block text-xs text-neutral-400">
                  d{info.hitDie} hit die. {info.description}
                </span>
              </button>
            );
          })}
        </div>
        {error && <p className="mt-3 rounded-xl border border-red-500/50 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
      </div>
    </div>
  );
}
