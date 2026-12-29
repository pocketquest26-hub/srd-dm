"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { DRAGON_ADDON, type TokenInfo } from "@/lib/tokens";

/** The Dragon Character card on the landing page: it opens the creator for players with Dragon Access, and the payment page for everyone else. */
export default function DragonCard() {
  const [hasAccess, setHasAccess] = useState(false);
  const [subscribed, setSubscribed] = useState(false);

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
        setHasAccess(info.dragonActive || info.isOwner || !info.enforced);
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
    <div className="relative">
      <Link
        href={hasAccess ? "/create?kind=dragon" : "/tokens"}
        className="flex min-h-[104px] flex-col gap-1.5 rounded-2xl border border-amber-900 bg-stone-900 px-5 py-4 hover:border-amber-400"
      >
        <span className="text-xl font-bold text-amber-100">Dragon Character</span>
        <span className="text-sm leading-snug text-stone-300">Take to the sky as a dragon character, growing from a hatchling into an ancient dragon.</span>
      </Link>
      {!hasAccess && (
        <span className="pointer-events-none absolute right-4 top-4 rounded-full border border-amber-400 bg-amber-900/40 px-2.5 py-0.5 text-[11px] font-bold text-amber-100">
          {subscribed ? `Add for ${DRAGON_ADDON.price}/mo` : `From ${DRAGON_ADDON.price}/mo`}
        </span>
      )}
    </div>
  );
}
