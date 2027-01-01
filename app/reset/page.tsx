"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { errText } from "@/lib/error-text";

export default function ResetPage() {
  /** True when a guest is choosing their first password after confirming their email. */
  const [first, setFirst] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("new") === "1") void Promise.resolve().then(() => setFirst(true));
  }, []);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      if (password.length < 8) throw new Error("Use at least 8 characters.");
      if (password !== confirm) throw new Error("The two passwords do not match.");
      const supabase = createClient();
      const { error: e } = await supabase.auth.updateUser({ password });
      if (e) throw e;
      setDone(true);
    } catch (e) {
      setError(errText(e, "Something went wrong."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-sm px-4 py-10 text-neutral-100">
      <h1 className="mb-4 text-xl font-bold text-amber-100">{first ? "Choose a password" : "Choose a new password"}</h1>
      {done ? (
        <div>
          <p className="mb-4 text-sm text-emerald-200">{first ? "Your account is saved. You can log in with this email and password on any device." : "Your password has been changed."}</p>
          <Link href="/" className="text-amber-300 underline">
            Back to PocketQuest
          </Link>
        </div>
      ) : (
        <div className="grid gap-3">
          <input
            type={showPw ? "text" : "password"}
            autoComplete="new-password"
            placeholder="New password (8 or more characters)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-xl border border-neutral-700 bg-neutral-900 p-3 text-base text-neutral-100 placeholder:text-neutral-500 outline-none focus:border-amber-400"
          />
          <input
            type={showPw ? "text" : "password"}
            autoComplete="new-password"
            placeholder="Confirm new password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            className="w-full rounded-xl border border-neutral-700 bg-neutral-900 p-3 text-base text-neutral-100 placeholder:text-neutral-500 outline-none focus:border-amber-400"
          />
          <label className="flex items-center gap-2 text-xs text-neutral-300">
            <input type="checkbox" checked={showPw} onChange={(e) => setShowPw(e.target.checked)} />
            Show password while I type
          </label>
          {error && <p className="text-xs text-red-300">{error}</p>}
          <button
            type="button"
            onClick={save}
            disabled={busy}
            className="rounded-xl bg-amber-400 p-3 font-bold text-neutral-950 disabled:opacity-40"
          >
            {busy ? "Saving..." : "Save password"}
          </button>
          <p className="text-xs text-neutral-500">
            {first ? "Your email is confirmed. This is the last step to save your account." : "Open this page from the link in your reset email."}
          </p>
        </div>
      )}
    </main>
  );
}
