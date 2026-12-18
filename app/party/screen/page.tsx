"use client";

import QRCode from "qrcode";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import Narration from "@/components/party/Narration";

interface ScreenData {
  name: string;
  status: string;
  round: number;
  scene: string;
  roundStartedAt: string | null;
  timerSeconds: number;
  serverTime: string;
  resolving: boolean;
  heroes: { name: string; acted: boolean }[];
  messages: { id: number; kind: string; author: string; content: string }[];
}

/** The shared screen for Table Mode: big story text, who is ready, and a code to scan to join. */
function Screen() {
  const code = (useSearchParams().get("code") ?? "").toUpperCase();
  const [data, setData] = useState<ScreenData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [qr, setQr] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const url = `${window.location.origin}/party?code=${code}`;
    void QRCode.toDataURL(url, { margin: 1, width: 220, color: { dark: "#0a0a0a", light: "#fde68a" } }).then(setQr);
  }, [code]);

  useEffect(() => {
    let stop = false;
    async function load() {
      try {
        const res = await fetch(`/api/party/screen?code=${encodeURIComponent(code)}`, { cache: "no-store" });
        const json = await res.json();
        if (stop) return;
        if (!res.ok) setError(json.error ?? "Could not load the party.");
        else {
          setData(json as ScreenData);
          setError(null);
        }
      } catch {
        if (!stop) setError("Could not reach PocketQuest.");
      }
    }
    void load();
    const t = setInterval(load, 4000);
    const c = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      stop = true;
      clearInterval(t);
      clearInterval(c);
    };
  }, [code]);

  const lastId = data?.messages[data.messages.length - 1]?.id;
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [lastId]);

  let remaining: number | null = null;
  if (data?.timerSeconds && data.roundStartedAt) {
    const offset = Date.parse(data.serverTime) - Date.now();
    remaining = Math.max(0, Math.round((Date.parse(data.roundStartedAt) + data.timerSeconds * 1000 - (now + offset)) / 1000));
  }

  return (
    <main className="min-h-screen bg-neutral-950 p-6 text-neutral-100 lg:p-10">
      {error && <p className="text-xl text-red-300">{error}</p>}
      {data && (
        <div className="grid gap-8 lg:grid-cols-[1fr_280px]">
          <section>
            <h1 className="text-4xl font-bold text-amber-100">{data.name}</h1>
            <p className="mb-6 text-lg text-neutral-400">{data.scene}</p>
            <div className="space-y-5">
              {data.messages.map((m) =>
                m.kind === "dm" ? (
                  <Narration key={m.id} text={m.content} className="text-2xl text-neutral-100 lg:text-[1.7rem]" />
                ) : m.kind === "player" ? (
                  <p key={m.id} className="text-lg text-amber-200/90">
                    <span className="font-semibold">{m.author}:</span> {m.content}
                  </p>
                ) : (
                  <p key={m.id} className="text-center text-base italic text-neutral-500">
                    {m.content}
                  </p>
                ),
              )}
              {data.resolving && <p className="animate-pulse text-2xl text-amber-200">The Dungeon Master is narrating…</p>}
              <div ref={endRef} />
            </div>
          </section>
          <aside className="space-y-5 lg:sticky lg:top-10 lg:self-start">
            <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-4 text-center">
              {qr && <img src={qr} alt="Scan to join the party" className="mx-auto rounded-xl" width={220} height={220} />}
              <p className="mt-2 text-sm text-neutral-400">Scan to join, or enter code</p>
              <p className="font-mono text-4xl tracking-widest text-amber-200">{code}</p>
            </div>
            <div className="rounded-2xl border border-neutral-800 bg-neutral-900 p-4">
              <p className="text-lg font-semibold text-amber-100">
                {data.status === "lobby" ? "Waiting to start" : `Round ${data.round}`}
                {remaining !== null && data.status === "active" && <span className="float-right font-mono">{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}</span>}
              </p>
              <ul className="mt-2 space-y-1 text-lg">
                {data.heroes.map((h) => (
                  <li key={h.name} className="flex justify-between">
                    <span>{h.name}</span>
                    <span className={h.acted ? "text-emerald-300" : "text-neutral-500"}>{h.acted ? "Ready" : "…"}</span>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </div>
      )}
    </main>
  );
}

export default function ScreenPage() {
  return (
    <Suspense fallback={null}>
      <Screen />
    </Suspense>
  );
}
