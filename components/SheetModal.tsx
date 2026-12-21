"use client";

import { useState } from "react";
import SheetView from "@/components/SheetView";
import type { Campaign } from "@/lib/campaign";
import { REQUEST_MAX_CHARS, lookText, utcDay } from "@/lib/portrait";
import { resourcesFor } from "@/lib/resources";
import { createClient } from "@/lib/supabase/client";

interface Props {
  campaign: Campaign;
  onClose: () => void;
  /** Open the "DM chooses or you choose" window for companions who can level up. */
  onCompanionLevels: () => void;
  /** Called with the new portrait fields after a successful recreate. */
  onPortrait: (update: Partial<Campaign>) => void;
  /** A companion's Cast button: puts "<Name> casts <Spell>." in the message box and returns to the story. */
  onCompanionCast: (companionName: string, spell: string) => void;
  onUseAttack?: (attackName: string) => void;
}

/** The character sheet window: your sheet and your companions' sheets. */
export default function SheetModal({ campaign, onClose, onCompanionLevels, onPortrait, onCompanionCast, onUseAttack }: Props) {
  const [who, setWho] = useState<string>("me");
  const [recreating, setRecreating] = useState(false);
  const [request, setRequest] = useState("");
  const [busy, setBusy] = useState(false);
  const [portraitMsg, setPortraitMsg] = useState<string | null>(null);
  // A freshly painted portrait waiting for the player to keep it or keep the old one.
  const [pending, setPending] = useState<{ url: string; request: string } | null>(null);
  const recreatedToday = campaign.portrait_recreated_on === utcDay();

  /** Tap to use (or give back) one use of a dragon counter. Saved to the character sheet right away. */
  async function spendResource(id: string, delta: number) {
    const sheet = campaign.character_sheet;
    const res = resourcesFor(sheet).find((r) => r.id === id);
    if (!res) return;
    const used = Math.min(res.max, Math.max(0, res.used + delta));
    if (used === res.used) return;
    const next = { ...sheet, resourceUsed: { ...(sheet.resourceUsed ?? {}), [id]: used } };
    onPortrait({ character_sheet: next }); // shows the change at once; the same callback merges any campaign field
    try {
      const supabase = createClient();
      await supabase.from("campaigns").update({ character_sheet: next, updated_at: new Date().toISOString() }).eq("id", campaign.id);
    } catch {
      onPortrait({ character_sheet: sheet });
    }
  }

  async function recreate() {
    setBusy(true);
    setPortraitMsg(null);
    try {
      const res = await fetch("/api/portrait", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId: campaign.id, mode: "recreate", request }),
      });
      const d = (await res.json().catch(() => null)) as
        | (Partial<Campaign> & { url?: string | null; hash?: string | null; limited?: string; failed?: boolean; blocked?: boolean; status?: number; pending?: boolean })
        | null;
      if (d?.blocked) {
        setPortraitMsg("Portraits have to be family-friendly, so that request was not used. Try describing something else.");
      } else if (d?.limited === "recreate") {
        onPortrait({ portrait_recreated_on: utcDay() });
        setPortraitMsg("You already recreated this portrait today. Try again tomorrow.");
      } else if (d?.url && d.pending && !d.failed && d.portrait_recreated_on) {
        onPortrait({ portrait_recreated_on: d.portrait_recreated_on });
        setPending({ url: d.url, request });
        setRecreating(false);
      } else if (d?.failed && (d.status === 402 || d.status === 429)) {
        setPortraitMsg("The portrait painter is busy or out of capacity right now. Nothing was used up, so please try again in a few minutes.");
      } else {
        setPortraitMsg("The portrait could not be made just now. Nothing was used up, so you can try again.");
      }
    } catch {
      setPortraitMsg("The portrait could not be made just now. Nothing was used up, so you can try again.");
    } finally {
      setBusy(false);
    }
  }

  async function choose(keepNew: boolean) {
    if (!pending) return;
    setBusy(true);
    setPortraitMsg(null);
    try {
      const res = await fetch("/api/portrait", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId: campaign.id, mode: keepNew ? "accept" : "discard", newUrl: pending.url, request: pending.request }),
      });
      const d = (await res.json().catch(() => null)) as (Partial<Campaign> & { url?: string | null; hash?: string | null; failed?: boolean }) | null;
      if (!res.ok || d?.failed) {
        setPortraitMsg("That did not save. Please try again.");
        return;
      }
      if (keepNew && d?.url) {
        onPortrait({ portrait_url: d.url, portrait_hash: d.hash ?? null, ...(d.character_sheet ? { character_sheet: d.character_sheet } : {}) });
      }
      setPending(null);
      setRequest("");
    } catch {
      setPortraitMsg("That did not save. Please try again.");
    } finally {
      setBusy(false);
    }
  }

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
        {!selected && campaign.portrait_url && (
          <div className="mb-4 text-center">
            <button
              type="button"
              disabled={recreatedToday}
              onClick={() => {
                setPortraitMsg(null);
                setRequest(lookText(campaign.character_sheet).slice(0, REQUEST_MAX_CHARS));
                setRecreating(true);
              }}
              className="rounded-lg border border-amber-700 px-3 py-1.5 text-sm font-semibold text-amber-200 disabled:opacity-50"
            >
              Recreate portrait
            </button>
            {recreatedToday && <p className="mt-1 text-xs text-neutral-400">Already recreated today. Available again tomorrow.</p>}
          </div>
        )}
        {pending && (
          <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 p-4">
            <div className="w-full max-w-lg rounded-2xl border border-neutral-700 bg-neutral-900 p-5 text-neutral-100">
              <p className="text-base font-semibold">Which portrait do you want to keep?</p>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="text-center">
                  <p className="mb-1 text-xs font-semibold text-neutral-300">Old</p>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {campaign.portrait_url && <img src={campaign.portrait_url} alt="Old portrait" className="max-h-64 w-full rounded-xl border border-neutral-700 object-cover" />}
                </div>
                <div className="text-center">
                  <p className="mb-1 text-xs font-semibold text-amber-200">New</p>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={pending.url} alt="New portrait" className="max-h-64 w-full rounded-xl border border-amber-700 object-cover" />
                </div>
              </div>
              <p className="mt-3 text-xs text-neutral-400">Today&apos;s recreate is used either way. Keeping the old one leaves your character&apos;s description as it was.</p>
              {portraitMsg && <p className="mt-2 text-xs text-red-300">{portraitMsg}</p>}
              <div className="mt-4 flex gap-2">
                <button type="button" disabled={busy} onClick={() => choose(false)} className="flex-1 rounded-xl border border-neutral-600 px-4 py-2 font-semibold disabled:opacity-50">
                  Keep old
                </button>
                <button type="button" disabled={busy} onClick={() => choose(true)} className="flex-1 rounded-xl bg-amber-400 px-4 py-2 font-bold text-neutral-950 disabled:opacity-50">
                  {busy ? "Saving..." : "Keep new"}
                </button>
              </div>
            </div>
          </div>
        )}
        {recreating && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <div className="w-full max-w-sm rounded-2xl border border-neutral-700 bg-neutral-900 p-5 text-neutral-100">
              <p className="text-base font-semibold">Recreate your portrait</p>
              <p className="mt-1 text-sm text-neutral-300">What needs to change? This is your current description. Edit anything, big or small.</p>
              <textarea
                value={request}
                onChange={(e) => setRequest(e.target.value.slice(0, REQUEST_MAX_CHARS))}
                rows={7}
                placeholder="Describe how your character looks. For example: older face, longer hair, a scar over the left eye"
                className="mt-2 w-full rounded-lg border border-neutral-600 bg-neutral-950 p-2 text-sm"
              />
              <p className="mt-2 text-xs text-amber-200">
                The pose and background stay the same unless you ask to change them. Heads up: you can recreate your portrait only once a day. When your character&apos;s look changes in the
                story, the portrait updates by itself (up to 2 times a day) and that does not use up your recreate.
              </p>
              {portraitMsg && <p className="mt-2 text-xs text-red-300">{portraitMsg}</p>}
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setRecreating(false)}
                  className="flex-1 rounded-xl border border-neutral-600 px-4 py-2 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy || recreatedToday}
                  onClick={recreate}
                  className="flex-1 rounded-xl bg-amber-400 px-4 py-2 font-bold text-neutral-950 disabled:opacity-50"
                >
                  {busy ? "Painting..." : "Recreate"}
                </button>
              </div>
            </div>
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
            <SheetView sheet={sheet} onUseAttack={selected ? undefined : onUseAttack} onUseResource={selected ? undefined : (id, delta) => void spendResource(id, delta)} onCast={selected ? (spell) => onCompanionCast(selected.sheet.name, spell) : undefined} />
          </>
        )}
      </div>
    </div>
  );
}
