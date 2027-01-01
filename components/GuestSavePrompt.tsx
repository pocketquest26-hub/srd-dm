"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { TERMS_VERSION } from "@/lib/terms";
import { errText } from "@/lib/error-text";

const SEEN_KEY = "pq-guest-save-seen";

/** True if this visit has already shown the pop-up, so a guest who just made a character is not asked twice in a row. */
export function guestPromptSeen(): boolean {
  try {
    return window.sessionStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Shown right after a guest (a browser-only account with no email) starts their story, and once per visit when they come back to it.
 * Warns that the character only lives in this browser and offers to save it with an email.
 */
export default function GuestSavePrompt({ onContinue, returning = false }: { onContinue: () => void; returning?: boolean }) {
  useEffect(() => {
    try {
      window.sessionStorage.setItem(SEEN_KEY, "1");
    } catch {
      /* it may simply show again */
    }
  }, []);
  const [email, setEmail] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function save() {
    setError(null);
    const mail = email.trim();
    if (!mail) {
      setError("Enter your email.");
      return;
    }
    if (!agreed) {
      setError("Please read and agree to the User Agreement first.");
      return;
    }
    setBusy(true);
    try {
      const supabase = createClient();
      const terms = { accepted_terms_version: TERMS_VERSION, accepted_terms_at: new Date().toISOString() };
      const { error: e } = await supabase.auth.updateUser({ email: mail, data: terms }, { emailRedirectTo: `${window.location.origin}/reset?new=1` });
      if (e?.code === "email_exists" || e?.code === "user_already_exists") {
        setError("That email already has an account. Use a different email, or continue now and sort it out later from the home page.");
        return;
      }
      if (e) throw e;
      const { data } = await supabase.auth.getUser();
      if (data.user && !data.user.is_anonymous) {
        window.location.href = "/reset?new=1";
        return;
      }
      setSentTo(mail);
    } catch (e) {
      setError(errText(e, "Something went wrong."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" role="dialog" aria-modal="true">
      <div className="w-full max-w-sm rounded-2xl border border-amber-400/50 bg-neutral-900 p-5 text-sm text-neutral-200">
        {sentTo ? (
          <>
            <h2 className="mb-2 text-lg font-bold text-amber-100">Check your email</h2>
            <p className="mb-4">
              We sent a link to {sentTo}. Open it to confirm your email and choose a password. That makes your character safe and adds your 400 extra tokens (if this email has never been used on PocketQuest before). Check your spam folder if you do not see it.
            </p>
            <button type="button" onClick={onContinue} className="w-full rounded-xl bg-amber-400 p-3 font-bold text-neutral-950">
              {returning ? "Continue my adventure" : "Begin my adventure"}
            </button>
          </>
        ) : (
          <>
            <h2 className="mb-2 text-lg font-bold text-amber-100">Your character is not safe yet</h2>
            <p className="mb-3">
              Right now your character is saved only in this browser. If you clear its data or switch to another browser or device, you may lose your character and your story.
            </p>
            <p className="mb-3">Make a free account with your email to keep them safe from accidental loss, and get 400 extra tokens (one time, for an email that has never been used on PocketQuest before).</p>
            <input
              type="email"
              autoComplete="email"
              placeholder="Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mb-2 w-full rounded-xl border border-neutral-700 bg-neutral-950 p-3 text-base text-neutral-100 placeholder:text-neutral-500 outline-none focus:border-amber-400"
            />
            <label className="mb-3 flex items-start gap-2 text-xs text-neutral-400">
              <input type="checkbox" className="mt-0.5" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
              <span>
                I have read and agree to the{" "}
                <a href="/terms" target="_blank" rel="noopener noreferrer" className="underline">
                  User Agreement
                </a>
                .
              </span>
            </label>
            {error && <p className="mb-3 text-xs text-red-300">{error}</p>}
            <button type="button" disabled={busy} onClick={save} className="mb-2 w-full rounded-xl bg-amber-400 p-3 font-bold text-neutral-950 disabled:opacity-50">
              {busy ? "Sending..." : "Save my character"}
            </button>
            <button type="button" disabled={busy} onClick={onContinue} className="w-full rounded-xl border border-neutral-600 p-3 text-neutral-300">
              {returning ? "Not now, continue my adventure" : "Not now, begin my adventure"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
