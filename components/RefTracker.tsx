"use client";

import { useEffect } from "react";
import { createClient } from "@/lib/supabase/client";

const KEY = "pq_ref";

/** Remembers a friend's share code from the link, then claims the reward once the new player qualifies. */
export default function RefTracker() {
  useEffect(() => {
    void (async () => {
      try {
        const fromLink = new URLSearchParams(window.location.search).get("ref");
        if (fromLink && /^[A-Za-z0-9]{4,20}$/.test(fromLink)) localStorage.setItem(KEY, fromLink.toUpperCase());
        const code = localStorage.getItem(KEY);
        if (!code) return;
        const { data } = await createClient().auth.getSession();
        const token = data.session?.access_token;
        if (!token) return;
        const res = await fetch("/api/referral/claim", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ code }),
        });
        if (!res.ok) return;
        const out = (await res.json()) as { status?: string };
        if (out.status === "rewarded" || out.status === "rejected" || out.status === "done") localStorage.removeItem(KEY);
      } catch {
        /* try again on the next page load */
      }
    })();
  }, []);
  return null;
}
