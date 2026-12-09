"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

interface QuestSummary {
  id: string;
  title: string;
  updated_at: string;
}

export default function ContinueQuest() {
  const [quests, setQuests] = useState<QuestSummary[] | null>(null);
  const [isGuest, setIsGuest] = useState(false);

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
          .select("id, title, updated_at")
          .order("updated_at", { ascending: false })
          .limit(10);
        if (cancelled) return;
        setQuests(error ? [] : ((data ?? []) as QuestSummary[]));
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

  const [latest, ...others] = quests;

  return (
    <div className="flex w-full max-w-sm flex-col items-center gap-3">
      <Link
        href={`/adventure/${latest.id}`}
        className="w-full rounded-xl bg-amber-400 px-6 py-4 text-center text-lg font-bold text-neutral-950"
      >
        Continue Quest
      </Link>
      <p className="text-center text-xs text-neutral-400">
        {latest.title.split(":")[0]} / last played {new Date(latest.updated_at).toLocaleDateString()}
      </p>
      {isGuest && (
        <p className="rounded-lg border border-amber-400/40 bg-amber-400/10 p-3 text-center text-xs text-amber-100">
          Your characters are saved to this browser only. Use &quot;Save my account&quot; below
          to open them on any phone or computer.
        </p>
      )}

      {others.length > 0 && (
        <details className="w-full text-sm text-neutral-300">
          <summary className="cursor-pointer text-center text-neutral-400">
            Other quests ({others.length})
          </summary>
          <ul className="mt-2 space-y-2">
            {others.map((q) => (
              <li key={q.id}>
                <Link
                  href={`/adventure/${q.id}`}
                  className="block rounded-lg border border-neutral-700 bg-neutral-900 p-3 hover:border-neutral-500"
                >
                  <div className="font-medium text-neutral-100">{q.title.split(":")[0]}</div>
                  <div className="text-xs text-neutral-500">
                    Last played {new Date(q.updated_at).toLocaleDateString()}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}