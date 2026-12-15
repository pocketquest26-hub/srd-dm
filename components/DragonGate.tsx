"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export default function DragonGate() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/dragon/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        setError("That is not the password.");
        return;
      }
      router.push("/create?kind=dragon");
      router.refresh();
    } catch {
      setError("Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto flex w-full max-w-sm flex-col gap-3 rounded-2xl border border-amber-900 bg-stone-900 p-6">
      <h1 className="text-2xl font-bold text-amber-100">Dragon Character</h1>
      <p className="text-sm text-stone-300">This part of PocketQuest is still being tested. Enter the password to continue.</p>
      <input
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        autoComplete="off"
        placeholder="Password"
        className="rounded-lg border border-neutral-700 bg-neutral-950 px-3 py-2 text-neutral-100"
      />
      {error && <p className="text-sm text-red-300">{error}</p>}
      <button
        type="submit"
        disabled={busy || password.trim() === ""}
        className="rounded-xl bg-amber-400 px-4 py-2 font-bold text-neutral-950 disabled:opacity-40"
      >
        Unlock
      </button>
    </form>
  );
}
