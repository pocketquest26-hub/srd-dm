"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import { createClient } from "@/lib/supabase/client";
import { canPlayDragons, DRAGON_ADDON, DRAGON_TRIAL_DAYS, trialLeft, trialRunning, type TokenInfo } from "@/lib/tokens";

/** The Dragon Character card on the landing page: it opens the creator for players with Dragon Access, and the payment page for everyone else. */
export default function DragonCard({ className, style, shade, titleClass }: { className: string; style: CSSProperties; shade: CSSProperties; titleClass: string }) {
  const [hasAccess, setHasAccess] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  /** Everyone sees the free trial until we know they have used it. */
  const [trial, setTrial] = useState(true);
  const [left, setLeft] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data } = await createClient().auth.getSession();
        const token = data.session?.access_token;
        if (!token) return;
        const res = await fetch("/api/tokens", { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok) return;
        const info = (await res.json()) as TokenInfo;
        if (!alive) return;
        setHasAccess(canPlayDragons(info));
        setTrial(info.guest || info.dragonTrialAvailable);
        setLeft(!info.dragonActive && info.dragonTrialUntil && trialRunning(info.dragonTrialUntil) ? trialLeft(info.dragonTrialUntil) : null);
        setSubscribed(info.subscriptionStatus === "active");
      } catch {
        /* stay on the payment page route */
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  return (
    <Link href={hasAccess ? "/create?kind=dragon" : "/tokens"} className={className} style={style}>
      <div aria-hidden className="absolute inset-0" style={shade} />
      <div className="relative flex flex-col gap-1 px-4 pb-4 pt-3.5">
        {!hasAccess && (
          <span className="self-start whitespace-nowrap rounded-full border border-amber-400 bg-[rgba(5,14,17,0.75)] px-2.5 py-0.5 text-[11px] font-bold text-amber-100">
            {trial ? `${DRAGON_TRIAL_DAYS}-day free trial, no card needed` : subscribed ? `Add for ${DRAGON_ADDON.price}/mo` : `From ${DRAGON_ADDON.price}/mo`}
          </span>
        )}
        {left && (
          <span className="self-start whitespace-nowrap rounded-full border border-emerald-400 bg-[rgba(5,14,17,0.75)] px-2.5 py-0.5 text-[11px] font-bold text-emerald-200">
            Free trial: {left} left
          </span>
        )}
        <span className={`${titleClass} text-[21px] font-bold text-[#f8e7c0]`}>Dragon Character</span>
        <span className="text-[13px] leading-snug text-[#d8c9a8]">
          Take to the sky as a dragon character, growing from a hatchling into an ancient dragon.
        </span>
      </div>
    </Link>
  );
}
