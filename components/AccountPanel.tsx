"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { TERMS_VERSION } from "@/lib/terms";

type Status = "loading" | "none" | "guest" | "member";
type Mode = "login" | "create";

const field =
  "w-full rounded-xl border border-neutral-700 bg-neutral-900 p-3 text-base text-neutral-100 placeholder:text-neutral-500 outline-none focus:border-amber-400";

export default function AccountPanel() {
  const [status, setStatus] = useState<Status>("loading");
  const [email, setEmail] = useState("");
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("create");
  const [formEmail, setFormEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteText, setDeleteText] = useState("");

  /** Deletes the signed-in account and everything in it, then returns to the home page. */
  async function deleteAccount() {
    setBusy(true);
    setError(null);
    try {
      const supabase = createClient();
      const { data } = await supabase.auth.getUser();
      const uid = data.user?.id;
      if (!uid) throw new Error("You are not signed in.");
      // Stop any subscription first, so a deleted account is never billed again.
      const { data: sessionData } = await supabase.auth.getSession();
      const stop = await fetch("/api/stripe/cancel", { method: "POST", headers: { Authorization: `Bearer ${sessionData.session?.access_token ?? ""}` } });
      if (!stop.ok) throw new Error("Your subscription could not be canceled, so your account was not deleted. Please try again, or email support.pocketquestrpg@gmail.com.");
      // Portrait pictures live in storage under the player's own folder; remove them first.
      const { data: files } = await supabase.storage.from("portraits").list(uid, { limit: 1000 });
      if (files && files.length > 0) {
        await supabase.storage.from("portraits").remove(files.map((f) => `${uid}/${f.name}`));
      }
      const { error: e } = await supabase.rpc("delete_my_account");
      if (e) throw e;
      await supabase.auth.signOut();
      window.location.href = "/?deleted=1";
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete the account.");
      setBusy(false);
    }
  }

  async function refresh() {
    try {
      const supabase = createClient();
      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData.session) {
        setStatus("none");
        setMode("login");
        return;
      }
      const { data } = await supabase.auth.getUser();
      const user = data.user;
      if (!user) {
        setStatus("none");
        setMode("login");
      } else if (user.is_anonymous || !user.email) {
        setStatus("guest");
        setMode("create");
      } else {
        setStatus("member");
        setEmail(user.email);
      }
    } catch {
      setStatus("none");
      setMode("login");
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function submit() {
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const supabase = createClient();
      const mail = formEmail.trim();
      if (!mail || password.length < 8) {
        throw new Error("Enter your email and a password of at least 8 characters.");
      }
      if (mode === "create" && password !== confirm) {
        throw new Error("The two passwords do not match.");
      }
      if (mode === "create" && !agreed) {
        throw new Error("Please read and agree to the User Agreement to create an account.");
      }
      const terms = { accepted_terms_version: TERMS_VERSION, accepted_terms_at: new Date().toISOString() };

      if (mode === "login") {
        const { error: e } = await supabase.auth.signInWithPassword({ email: mail, password });
        if (e) throw e;
        window.location.href = "/";
        return;
      }

      if (status === "guest") {
        // Turn this browser's guest account into a real account. Your characters stay with it.
        const { error: e } = await supabase.auth.updateUser({ email: mail, password, data: terms });
        if (e) throw e;
        const { data } = await supabase.auth.getUser();
        if (data.user && !data.user.is_anonymous) {
          await refresh();
          setOpen(false);
          setMessage("Your account is saved.");
        } else {
          setMessage(`We sent a confirmation link to ${mail}. Open it to finish saving your account.`);
        }
      } else {
        const { data, error: e } = await supabase.auth.signUp({ email: mail, password, options: { data: terms } });
        if (e) throw e;
        if (data.session) {
          window.location.href = "/";
          return;
        }
        setMessage(`We sent a confirmation link to ${mail}. Open it, then log in here.`);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function forgot() {
    setError(null);
    setMessage(null);
    const mail = formEmail.trim();
    if (!mail) {
      setError("Type your email above first.");
      return;
    }
    const supabase = createClient();
    const { error: e } = await supabase.auth.resetPasswordForEmail(mail, {
      redirectTo: `${window.location.origin}/reset`,
    });
    if (e) setError(e.message);
    else setMessage("If that email has an account, a reset link is on its way.");
  }

  async function logOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    window.location.href = "/";
  }

  if (status === "loading") return null;

  if (status === "member") {
    return (
      <>
        <p className="text-center text-xs text-neutral-400">
          Signed in as {email}. You stay signed in on this device until you log out.
        </p>
        {!deleting ? (
          <p className="text-center text-xs">
            <button type="button" onClick={() => setDeleting(true)} className="text-neutral-500 underline">
              Delete your account
            </button>
          </p>
        ) : (
          <div className="mx-auto mt-2 w-full max-w-sm rounded-xl border border-red-500/50 bg-red-500/10 p-3 text-left text-xs text-red-100">
            <p className="mb-2 font-semibold">Delete your account forever?</p>
            <p className="mb-2">
              This permanently deletes your login, all your characters, campaigns and game history. It cannot be undone, and any tokens on the
              account are lost. Type DELETE to confirm.
            </p>
            <input
              value={deleteText}
              onChange={(e) => setDeleteText(e.target.value)}
              placeholder="DELETE"
              className="mb-2 w-full rounded-lg border border-neutral-700 bg-neutral-900 p-2 text-sm text-neutral-100"
            />
            {error && <p className="mb-2 text-red-300">{error}</p>}
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy || deleteText.trim() !== "DELETE"}
                onClick={deleteAccount}
                className="flex-1 rounded-lg bg-red-500 px-3 py-2 font-semibold text-white disabled:opacity-40"
              >
                {busy ? "Deleting..." : "Delete my account"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setDeleting(false);
                  setDeleteText("");
                  setError(null);
                }}
                className="flex-1 rounded-lg border border-neutral-600 px-3 py-2 text-neutral-200"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
        <div className="fixed inset-x-0 bottom-0 flex justify-center border-t border-neutral-800 bg-neutral-950/95 p-3">
          <button
            type="button"
            onClick={logOut}
            className="w-full max-w-sm rounded-xl border border-neutral-600 px-6 py-3 font-semibold text-neutral-200"
          >
            Log out
          </button>
        </div>
      </>
    );
  }

  return (
    <div className="w-full max-w-sm text-sm">
      {message && (
        <p className="mb-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-emerald-200">
          {message}
        </p>
      )}

      {!open ? (
        <div className="flex flex-col items-center gap-1 text-xs text-neutral-400">
          {status === "guest" && (
            <p className="text-center">
              You are playing as a guest. Your characters only live in this browser.
            </p>
          )}
          <div className="flex gap-4">
            {status === "guest" && (
              <button
                type="button"
                onClick={() => {
                  setMode("create");
                  setOpen(true);
                }}
                className="text-amber-300 underline"
              >
                Save my account
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setOpen(true);
              }}
              className="underline"
            >
              Log in
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-neutral-700 bg-neutral-900 p-4">
          <h2 className="mb-1 font-semibold text-amber-100">
            {mode === "login" ? "Log in" : status === "guest" ? "Save your account" : "Create an account"}
          </h2>
          {mode === "create" && status === "guest" && (
            <p className="mb-3 text-xs text-neutral-400">
              Add an email and password so you can get back to your characters from any device.
            </p>
          )}
          {mode === "login" && status === "guest" && (
            <p className="mb-3 text-xs text-red-300">
              Logging in switches to your saved account. Guest characters on this browser that you have not saved
              to an account will no longer be reachable.
            </p>
          )}
          <div className="grid gap-2">
            <input
              type="email"
              autoComplete="email"
              placeholder="Email"
              value={formEmail}
              onChange={(e) => setFormEmail(e.target.value)}
              className={field}
            />
            <input
              type={showPw ? "text" : "password"}
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              placeholder="Password (8 or more characters)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={field}
            />
            {mode === "create" && (
              <input
                type={showPw ? "text" : "password"}
                autoComplete="new-password"
                placeholder="Confirm password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className={field}
              />
            )}
          </div>
          <label className="mt-2 flex items-center gap-2 text-xs text-neutral-300">
            <input type="checkbox" checked={showPw} onChange={(e) => setShowPw(e.target.checked)} />
            Show password while I type
          </label>
          {mode === "create" && (
            <label className="mt-2 flex items-start gap-2 text-xs text-neutral-300">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={agreed}
                onChange={(e) => setAgreed(e.target.checked)}
              />
              <span>
                I have read and agree to the{" "}
                <a href="/terms" target="_blank" rel="noopener noreferrer" className="underline">
                  User Agreement
                </a>
                .
              </span>
            </label>
          )}
          {error && <p className="mt-2 text-xs text-red-300">{error}</p>}
          <button
            type="button"
            onClick={submit}
            disabled={busy}
            className="mt-3 w-full rounded-xl bg-amber-400 p-3 font-bold text-neutral-950 disabled:opacity-40"
          >
            {busy ? "Please wait..." : mode === "login" ? "Log in" : "Save"}
          </button>
          <div className="mt-3 flex justify-between text-xs text-neutral-400">
            {mode === "login" ? (
              <>
                <button type="button" onClick={forgot} className="underline">
                  Forgot password?
                </button>
                {status !== "guest" && (
                  <button type="button" onClick={() => setMode("create")} className="underline">
                    Create account
                  </button>
                )}
              </>
            ) : (
              <button type="button" onClick={() => setMode("login")} className="underline">
                I already have an account
              </button>
            )}
            <button type="button" onClick={() => setOpen(false)} className="underline">
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
