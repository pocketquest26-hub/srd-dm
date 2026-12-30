"use client";

import { useState } from "react";
import Link from "next/link";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";

const TYPES: EmailOtpType[] = ["signup", "email", "email_change", "recovery"];

/**
 * Finishes an email link. It works on any device, and waits for a tap, because some mail apps open
 * links by themselves to scan them, which would use up the link before the player gets to it.
 */
export default function ConfirmEmail() {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setBusy(true);
    setError(null);
    const params = new URLSearchParams(window.location.search);
    const token_hash = params.get("token_hash") ?? "";
    const type = TYPES.find((t) => t === params.get("type"));
    try {
      if (!token_hash || !type) throw new Error("bad link");
      const supabase = createClient();
      const { error: e } = await supabase.auth.verifyOtp({ token_hash, type });
      if (e) throw e;
      if (type === "recovery") {
        window.location.replace("/reset");
        return;
      }
      if (type === "email_change") {
        // A guest who just saved their account still needs a password.
        window.location.replace("/reset?new=1");
        return;
      }
      setDone(true);
    } catch {
      setError("This link has expired or was already used. If you already confirmed, just log in. Otherwise, go back to PocketQuest and ask for a new email.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1 className="mb-3 text-xl font-bold text-amber-100">{done ? "Your email is confirmed" : "One last tap"}</h1>
      {done ? (
        <p className="mb-4 text-sm text-emerald-200">Welcome to PocketQuest! You are signed in and ready to play.</p>
      ) : (
        <p className="mb-4 text-sm text-neutral-300">Tap the button to confirm this email address is yours.</p>
      )}
      {error && <p className="mb-4 rounded-xl border border-red-500/50 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
      {done || error ? (
        <Link href="/" className="block rounded-xl bg-amber-500 px-4 py-3 text-center font-semibold text-neutral-950">
          {done ? "Start playing" : "Back to PocketQuest"}
        </Link>
      ) : (
        <button type="button" disabled={busy} onClick={confirm} className="w-full rounded-xl bg-amber-500 px-4 py-3 font-semibold text-neutral-950 disabled:opacity-40">
          {busy ? "Confirming..." : "Confirm my email"}
        </button>
      )}
    </>
  );
}
