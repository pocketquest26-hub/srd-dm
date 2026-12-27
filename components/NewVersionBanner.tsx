"use client";

import { useEffect, useState } from "react";

/**
 * A page left open (or kept on a phone's home screen) keeps running the version it first loaded, so it can miss new
 * features. This checks the live version when the page opens and whenever the player comes back to it, and offers a
 * Refresh button when the site has changed. It never refreshes by itself, so nothing a player is typing is lost.
 */
export default function NewVersionBanner() {
  const [stale, setStale] = useState(false);

  useEffect(() => {
    const mine = process.env.NEXT_PUBLIC_BUILD_ID ?? "dev";
    if (mine === "dev") return;
    let stopped = false;

    async function check() {
      try {
        const res = await fetch("/api/version", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { id?: string };
        if (!stopped && data.id && data.id !== "dev" && data.id !== mine) setStale(true);
      } catch {
        // Offline or blocked: say nothing.
      }
    }

    void check();
    const onShow = () => {
      if (document.visibilityState === "visible") void check();
    };
    document.addEventListener("visibilitychange", onShow);
    const timer = window.setInterval(() => void check(), 10 * 60 * 1000);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", onShow);
      window.clearInterval(timer);
    };
  }, []);

  if (!stale) return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-[60] flex items-center justify-center gap-3 border-t-2 border-amber-400 bg-neutral-950 px-3 py-3 text-sm text-amber-100 shadow-2xl">
      <span>A new version of PocketQuest is ready. Refresh to get the latest fixes.</span>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="shrink-0 rounded-lg bg-amber-400 px-3 py-1.5 font-bold text-neutral-950"
      >
        Refresh
      </button>
    </div>
  );
}
