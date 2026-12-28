"use client";

import { AGES } from "@/lib/dragon";
import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { CLASSES, type ClassId } from "@/lib/srd-data";
import type { TokenInfo } from "@/lib/tokens";

interface QuestSummary {
  id: string;
  title: string;
  updated_at: string;
  character_id: string | null;
  portrait_url?: string | null;
  lvl?: string | null;
  cls?: string | null;
  dragon_age?: string | null;
  dragon_color?: string | null;
}

function heroLine(q: QuestSummary): string {
  if (q.dragon_color && q.dragon_age !== null && q.dragon_age !== undefined && AGES[Number(q.dragon_age)]) {
    return `Level ${q.lvl ?? 1} ${AGES[Number(q.dragon_age)].name} ${q.dragon_color.charAt(0).toUpperCase()}${q.dragon_color.slice(1)} Dragon`;
  }
  const cls = q.cls && q.cls in CLASSES ? CLASSES[q.cls as ClassId].name : "";
  return [q.lvl ? `Level ${q.lvl}` : "", cls].filter(Boolean).join(" ");
}

export default function ContinueQuest() {
  const [quests, setQuests] = useState<QuestSummary[] | null>(null);
  const [isGuest, setIsGuest] = useState(false);
  // Does this player have Dragon Access? Unknown (null) counts as open; the game itself still blocks play without it.
  const [dragonOk, setDragonOk] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState<{ quest: QuestSummary; step: 1 | 2 } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function deleteQuest(q: QuestSummary) {
    setDeleting(true);
    setDeleteError(null);
    try {
      const supabase = createClient();
      // Deleting the character also removes its adventure and messages.
      const { error } = q.character_id
        ? await supabase.from("characters").delete().eq("id", q.character_id)
        : await supabase.from("campaigns").delete().eq("id", q.id);
      if (error) throw error;
      setQuests((list) => (list ?? []).filter((x) => x.id !== q.id));
      setConfirming(null);
    } catch {
      setDeleteError("Could not delete the character. Please try again.");
    } finally {
      setDeleting(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const supabase = createClient();
        // Only look if this browser already has a session. Never creates a new one.
        const { data: sessionData } = await supabase.auth.getSession();
        if (!cancelled) setIsGuest(Boolean(sessionData.session?.user?.is_anonymous));
        if (!sessionData.session) {
          if (!cancelled) setQuests([]);
          return;
        }
        const { data, error } = await supabase
          .from("campaigns")
          .select("id, title, updated_at, character_id, portrait_url, lvl:character_sheet->>level, cls:character_sheet->>classId, dragon_age:character_sheet->dragon->>age, dragon_color:character_sheet->dragon->>color")
          .order("updated_at", { ascending: false })
          .limit(50);
        if (cancelled) return;
        setQuests(error ? [] : ((data ?? []) as QuestSummary[]));
        try {
          const res = await fetch("/api/tokens", { headers: { Authorization: `Bearer ${sessionData.session.access_token}` } });
          if (res.ok) {
            const info = (await res.json()) as TokenInfo;
            if (!cancelled) setDragonOk(info.dragonActive || info.isOwner || !info.enforced);
          }
        } catch {
          /* leave it open */
        }
      } catch {
        if (!cancelled) setQuests([]);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!quests || quests.length === 0) return null;

  return (
    <div className="flex w-full max-w-sm flex-col items-center gap-3">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex min-h-[96px] w-full flex-col items-center justify-center gap-1 rounded-2xl bg-amber-400 px-6 py-5 text-center text-neutral-950 shadow-lg"
      >
        <span className="text-2xl font-bold">Continue Your Quest</span>
        <span className="text-sm font-medium text-neutral-800">
          {open ? "Tap to hide your saved characters" : "See your saved characters"}
        </span>
      </button>
      {!open && (
        <p className="text-center text-xs text-neutral-400">
          Choose which of your {quests.length} saved {quests.length === 1 ? "character" : "characters"} to play
        </p>
      )}
      {open && (
        <ul className="w-full space-y-2">
          {quests.map((q) => (
            <li key={q.id} className="flex items-stretch gap-2">
              <Link
                href={q.dragon_color && dragonOk === false ? "/tokens" : `/adventure/${q.id}`}
                className={`block flex-1 rounded-lg border border-neutral-700 bg-neutral-900 p-3 hover:border-amber-400 ${q.dragon_color && dragonOk === false ? "opacity-50" : ""}`}
              >
                <div className="flex items-center gap-3">
                  {q.portrait_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={q.portrait_url}
                      alt=""
                      className="h-14 w-14 shrink-0 rounded-lg border border-amber-900 object-cover object-top"
                    />
                  )}
                  <div>
                    <div className="font-medium text-neutral-100">{q.title.split(":")[0]}</div>
                    {heroLine(q) && <div className="text-xs text-amber-200">{heroLine(q)}</div>}
                    {q.dragon_color && dragonOk === false && <div className="text-xs font-semibold text-amber-300">Needs Dragon Access. Tap to subscribe.</div>}
                    <div className="text-xs text-neutral-500">
                      Last played {new Date(q.updated_at).toLocaleDateString()}
                    </div>
                  </div>
                </div>
              </Link>
              <button
                type="button"
                aria-label={`Delete ${q.title.split(":")[0]}`}
                onClick={() => {
                  setDeleteError(null);
                  setConfirming({ quest: q, step: 1 });
                }}
                className="shrink-0 rounded-lg border border-neutral-700 bg-neutral-900 px-3 text-neutral-400 hover:border-red-400 hover:text-red-300"
              >
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 6h18" />
                  <path d="M8 6V4h8v2" />
                  <path d="M19 6l-1 14H6L5 6" />
                  <path d="M10 11v6M14 11v6" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      )}
      {confirming && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-neutral-700 bg-neutral-900 p-5 text-neutral-100">
            <p className="text-base font-semibold">
              {confirming.step === 1
                ? "Are you sure you want to delete this character?"
                : "Are you REALLY sure you want to delete this character?"}
            </p>
            <p className="mt-1 text-sm text-neutral-400">{confirming.quest.title.split(":")[0]}</p>
            {confirming.step === 2 && (
              <p className="mt-2 text-xs text-red-300">This permanently deletes the character and its story.</p>
            )}
            {deleteError && <p className="mt-2 text-xs text-red-300">{deleteError}</p>}
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirming(null)}
                className="flex-1 rounded-xl border border-neutral-600 px-4 py-2 font-semibold"
              >
                No
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() =>
                  confirming.step === 1
                    ? setConfirming({ quest: confirming.quest, step: 2 })
                    : deleteQuest(confirming.quest)
                }
                className="flex-1 rounded-xl bg-red-500 px-4 py-2 font-bold text-white disabled:opacity-50"
              >
                {deleting ? "Deleting..." : "Yes"}
              </button>
            </div>
          </div>
        </div>
      )}
      {isGuest && (
        <p className="rounded-lg border border-amber-400/40 bg-amber-400/10 p-3 text-center text-xs text-amber-100">
          Your characters are saved to this browser only. Use &quot;Save my account&quot; below
          to open them on any phone or computer.
        </p>
      )}
    </div>
  );
}
