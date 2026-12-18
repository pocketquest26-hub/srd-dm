"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import SituationPicker from "@/components/SituationPicker";
import { capitalize, loadHeroes, partyFetch, type HeroOption } from "@/components/party/partyClient";
import { DEFAULT_SETTINGS, MODE_NAMES, TIMER_CHOICES, type PartyMode, type PartySettings } from "@/lib/party";

const MODE_TEXT: Record<PartyMode, string> = {
  online: "Play with friends over the internet. Everyone acts, then the Dungeon Master narrates the whole round at once.",
  table: "Play in person. One screen (TV, laptop or tablet) shows the story; everyone joins on their phone. Roll real dice if you like.",
  assistant: "A real person is the Dungeon Master. PocketQuest gives them a dice roller, an initiative and HP tracker, and quick AI help.",
};

const card = "rounded-2xl border border-neutral-800 bg-neutral-900 p-4";
const input = "w-full rounded-xl border border-neutral-700 bg-neutral-950 p-3 text-base outline-none focus:border-amber-400";

function Toggle({ label, hint, value, onChange }: { label: string; hint: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-neutral-800 p-3 text-sm">
      <input type="checkbox" className="mt-1" checked={value} onChange={(e) => onChange(e.target.checked)} />
      <span>
        <span className="block font-semibold text-neutral-100">{label}</span>
        <span className="text-xs text-neutral-400">{hint}</span>
      </span>
    </label>
  );
}

function HeroPicker({ heroes, value, onChange }: { heroes: HeroOption[]; value: string; onChange: (id: string) => void }) {
  if (heroes.length === 0)
    return (
      <p className="text-sm text-neutral-400">
        You have no saved heroes yet. <Link href="/" className="underline">Make one first</Link>.
      </p>
    );
  return (
    <select className={input} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Choose your hero…</option>
      {heroes.map((h) => (
        <option key={h.id} value={h.id}>
          {h.title}
          {h.lvl ? ` (Level ${h.lvl} ${capitalize(h.cls)})` : ""}
        </option>
      ))}
    </select>
  );
}

function PartyHome() {
  const router = useRouter();
  const params = useSearchParams();
  const [heroes, setHeroes] = useState<HeroOption[]>([]);
  const [mine, setMine] = useState<{ id: string; name: string; mode: PartyMode; status: string; inviteCode: string; isHost: boolean }[]>([]);
  const [tab, setTab] = useState<"join" | "create">(params.get("code") ? "join" : "create");
  const [code, setCode] = useState((params.get("code") ?? "").toUpperCase());
  const [joinHero, setJoinHero] = useState("");
  const [mode, setMode] = useState<PartyMode>("online");
  const [name, setName] = useState("");
  const [hero, setHero] = useState("");
  const [timer, setTimer] = useState(300);
  const [situation, setSituation] = useState("random");
  const [settings, setSettings] = useState<PartySettings>(DEFAULT_SETTINGS.online);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadHeroes().then(setHeroes);
    void partyFetch<{ parties: typeof mine }>("/api/party").then((r) => {
      if (r.ok) setMine(r.data.parties);
    });
  }, []);

  function pickMode(m: PartyMode) {
    setMode(m);
    setSettings(DEFAULT_SETTINGS[m]);
    setTimer(m === "online" ? 300 : 0);
  }
  const set = (k: keyof PartySettings) => (v: boolean) => setSettings((s) => ({ ...s, [k]: v }));

  async function create() {
    setError(null);
    if (mode !== "assistant" && !hero) return setError("Choose the hero you will play.");
    setBusy(true);
    const r = await partyFetch<{ id: string }>("/api/party", {
      op: "create",
      mode,
      name,
      campaignId: mode === "assistant" ? null : hero,
      timerSeconds: timer,
      settings: { ...settings, situationId: situation },
    });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.push(`/party/${r.data.id}`);
  }

  async function join() {
    setError(null);
    if (!code.trim()) return setError("Type the party code.");
    if (!joinHero) return setError("Choose the hero you will bring.");
    setBusy(true);
    const r = await partyFetch<{ id: string }>("/api/party", { op: "join", code, campaignId: joinHero });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    router.push(`/party/${r.data.id}`);
  }

  return (
    <main className="mx-auto min-h-screen max-w-xl bg-neutral-950 p-5 pb-24 text-neutral-100">
      <Link href="/" className="text-xs text-neutral-500 underline">
        Back to PocketQuest
      </Link>
      <h1 className="mb-1 mt-4 text-3xl font-bold text-amber-100">Play Together</h1>
      <p className="mb-5 text-sm text-neutral-300">
        Bring a hero you already made. Everything your hero gains in a party (experience, loot, wounds) is saved to that hero, so nothing is lost.
      </p>

      {mine.length > 0 && (
        <section className={`${card} mb-4`}>
          <h2 className="mb-2 text-lg font-semibold text-amber-100">Your parties</h2>
          <ul className="space-y-2">
            {mine.map((p) => (
              <li key={p.id}>
                <Link href={`/party/${p.id}`} className="flex items-center justify-between rounded-xl border border-neutral-700 px-3 py-3 hover:border-amber-400">
                  <span>
                    <span className="block font-semibold">{p.name}</span>
                    <span className="text-xs text-neutral-400">
                      {MODE_NAMES[p.mode]} · {p.status === "lobby" ? "Waiting to start" : "In progress"} · Code {p.inviteCode}
                    </span>
                  </span>
                  <span className="text-amber-300">Open</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mb-4 grid grid-cols-2 gap-2">
        {(["create", "join"] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`rounded-xl px-3 py-3 font-semibold ${tab === t ? "bg-amber-400 text-neutral-950" : "border border-neutral-700 text-neutral-200"}`}
          >
            {t === "create" ? "Start a party" : "Join with a code"}
          </button>
        ))}
      </div>

      {error && <p className="mb-4 rounded-xl border border-red-500/50 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}

      {tab === "join" ? (
        <section className={`${card} space-y-3`}>
          <label className="block text-sm font-semibold text-amber-100">
            Party code
            <input className={`${input} mt-1 font-mono uppercase tracking-widest`} value={code} maxLength={6} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ABC123" />
          </label>
          <div>
            <p className="mb-1 text-sm font-semibold text-amber-100">Your hero</p>
            <HeroPicker heroes={heroes} value={joinHero} onChange={setJoinHero} />
          </div>
          <button type="button" disabled={busy} onClick={join} className="w-full rounded-xl bg-amber-400 px-4 py-3 font-bold text-neutral-950 disabled:opacity-40">
            {busy ? "Joining…" : "Join the party"}
          </button>
        </section>
      ) : (
        <section className={`${card} space-y-4`}>
          <div className="space-y-2">
            {(Object.keys(MODE_NAMES) as PartyMode[]).map((m) => (
              <label key={m} className={`block cursor-pointer rounded-xl border p-3 ${mode === m ? "border-amber-400 bg-amber-400/10" : "border-neutral-700"}`}>
                <input type="radio" name="mode" className="mr-2" checked={mode === m} onChange={() => pickMode(m)} />
                <span className="font-semibold text-amber-100">{MODE_NAMES[m]}</span>
                <span className="mt-1 block text-xs text-neutral-400">{MODE_TEXT[m]}</span>
              </label>
            ))}
          </div>

          <label className="block text-sm font-semibold text-amber-100">
            Party name
            <input className={`${input} mt-1`} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="The Lantern Company" />
          </label>

          {mode !== "assistant" && (
            <div>
              <p className="mb-1 text-sm font-semibold text-amber-100">Your hero</p>
              <HeroPicker heroes={heroes} value={hero} onChange={setHero} />
            </div>
          )}

          {mode !== "assistant" ? (
            <>
              <div className="space-y-2">
                <p className="text-sm font-semibold text-amber-100">Dice</p>
                <Toggle
                  label="The game rolls for our heroes"
                  hint="Turn off to roll your own dice and type the results."
                  value={settings.rollPlayers}
                  onChange={set("rollPlayers")}
                />
                <Toggle
                  label="The game rolls for monsters and NPCs"
                  hint="Turn off if the host wants to roll for the monsters and type the results."
                  value={settings.rollMonsters}
                  onChange={set("rollMonsters")}
                />
                {settings.rollMonsters && (
                  <Toggle
                    label="Show monster rolls"
                    hint="Turn off to keep monster and NPC rolls hidden, like a DM's screen."
                    value={settings.showMonsterRolls}
                    onChange={set("showMonsterRolls")}
                  />
                )}
              </div>
              <label className="block text-sm font-semibold text-amber-100">
                Round timer to start with
                <select className={`${input} mt-1`} value={timer} onChange={(e) => setTimer(Number(e.target.value))}>
                  {TIMER_CHOICES.map((t) => (
                    <option key={t.seconds} value={t.seconds}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <span className="mt-1 block text-xs font-normal text-neutral-400">
                  The party can vote to change it, and vote to end any round early. A round also ends when everyone has acted.
                </span>
              </label>
              <SituationPicker value={situation} onChange={setSituation} />
            </>
          ) : (
            <div className="space-y-2">
              <p className="text-sm font-semibold text-amber-100">Initiative</p>
              <Toggle
                label="Roll initiative for the heroes"
                hint="Off: players roll their own and you type them in."
                value={settings.autoInitPlayers}
                onChange={set("autoInitPlayers")}
              />
              <Toggle
                label="Roll initiative for monsters and NPCs"
                hint="Off: you roll them yourself and type them in."
                value={settings.autoInitMonsters}
                onChange={set("autoInitMonsters")}
              />
              <p className="text-xs text-neutral-400">AI help (rules, NPCs, encounters, loot, scene descriptions) is paid by the Dungeon Master.</p>
            </div>
          )}

          <button type="button" disabled={busy} onClick={create} className="w-full rounded-xl bg-amber-400 px-4 py-3 font-bold text-neutral-950 disabled:opacity-40">
            {busy ? "Creating…" : `Create ${MODE_NAMES[mode]}`}
          </button>
        </section>
      )}
    </main>
  );
}

export default function PartyPage() {
  return (
    <Suspense fallback={null}>
      <PartyHome />
    </Suspense>
  );
}
