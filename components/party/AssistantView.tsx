"use client";

import { useEffect, useRef, useState } from "react";
import Narration from "@/components/party/Narration";
import type { PartyAction } from "@/components/party/partyClient";
import type { PartyView, Tracker, TrackerEntry } from "@/lib/party";

const card = "rounded-2xl border border-neutral-800 bg-neutral-900 p-4";
const input = "w-full rounded-xl border border-neutral-700 bg-neutral-950 p-2.5 text-base outline-none focus:border-amber-400";

function roll(sides: number): number {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return (a[0] % sides) + 1;
}

const KINDS: { id: string; label: string; hint: string }[] = [
  { id: "rules", label: "Rules question", hint: "How does grappling work?" },
  { id: "npc", label: "Make an NPC", hint: "A nervous innkeeper who knows about the missing caravan" },
  { id: "encounter", label: "Build an encounter", hint: "Forest ambush, medium difficulty" },
  { id: "loot", label: "Roll loot", hint: "A bandit leader's chest" },
  { id: "scene", label: "Describe a scene", hint: "A flooded crypt lit by green candles" },
  { id: "other", label: "Something else", hint: "Ideas for a plot twist" },
];

function DiceRoller() {
  const [count, setCount] = useState(1);
  const [mod, setMod] = useState(0);
  const [mode, setMode] = useState<"normal" | "adv" | "dis">("normal");
  const [log, setLog] = useState<string[]>([]);
  function go(sides: number) {
    let dice = Array.from({ length: count }, () => roll(sides));
    let note = "";
    if (sides === 20 && count === 1 && mode !== "normal") {
      const b = roll(20);
      note = ` (${dice[0]} and ${b}, ${mode === "adv" ? "advantage" : "disadvantage"})`;
      dice = [mode === "adv" ? Math.max(dice[0], b) : Math.min(dice[0], b)];
    }
    const total = dice.reduce((a, b) => a + b, 0) + mod;
    setLog((l) => [`${count}d${sides}${mod ? (mod > 0 ? `+${mod}` : mod) : ""}: ${dice.join(" + ")}${mod ? ` ${mod > 0 ? "+" : "-"} ${Math.abs(mod)}` : ""} = ${total}${note}`, ...l].slice(0, 8));
  }
  return (
    <section className={card}>
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-amber-200">Dice (free)</h2>
      <div className="mb-2 grid grid-cols-3 gap-2 text-sm">
        <label>
          Dice
          <input type="number" min={1} max={20} className={input} value={count} onChange={(e) => setCount(Math.max(1, Math.min(20, Number(e.target.value) || 1)))} />
        </label>
        <label>
          Bonus
          <input type="number" className={input} value={mod} onChange={(e) => setMod(Math.max(-20, Math.min(30, Number(e.target.value) || 0)))} />
        </label>
        <label>
          d20 mode
          <select className={input} value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
            <option value="normal">Normal</option>
            <option value="adv">Advantage</option>
            <option value="dis">Disadvantage</option>
          </select>
        </label>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {[4, 6, 8, 10, 12, 20, 100].map((s) => (
          <button key={s} type="button" onClick={() => go(s)} className="rounded-xl border border-neutral-600 py-2 font-semibold hover:border-amber-400">
            d{s}
          </button>
        ))}
      </div>
      {log.length > 0 && (
        <ul className="mt-3 space-y-1 font-mono text-sm">
          {log.map((l, i) => (
            <li key={i} className={i === 0 ? "text-amber-200" : "text-neutral-500"}>
              {l}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function TrackerPanel({ party, act }: { party: PartyView; act: PartyAction }) {
  const [tracker, setTracker] = useState<Tracker>(party.tracker ?? { entries: [], turn: 0, round: 1 });
  const [name, setName] = useState("");
  const [bonus, setBonus] = useState(0);
  const [hp, setHp] = useState(10);
  const [ac, setAc] = useState(12);
  const [count, setCount] = useState(1);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function update(next: Tracker) {
    setTracker(next);
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => void act({ op: "tracker", tracker: next }), 800);
  }
  const sorted = (entries: TrackerEntry[]) =>
    [...entries].sort((a, b) => (b.initiative ?? -99) - (a.initiative ?? -99) || b.initiativeBonus - a.initiativeBonus);

  function addHeroes() {
    const have = new Set(tracker.entries.map((e) => e.id));
    const add: TrackerEntry[] = party.members
      .filter((m) => m.hero && !have.has(`hero-${m.userId}`))
      .map((m) => ({
        id: `hero-${m.userId}`,
        name: m.characterName,
        initiative: null,
        initiativeBonus: m.hero!.initiative,
        hp: m.hero!.hp,
        maxHp: m.hero!.maxHp,
        ac: m.hero!.ac,
        isPlayer: true,
        conditions: "",
      }));
    update({ ...tracker, entries: [...tracker.entries, ...add] });
  }
  function addMonster() {
    if (!name.trim()) return;
    const n = Math.max(1, Math.min(12, count));
    const add: TrackerEntry[] = Array.from({ length: n }, (_, i) => ({
      id: `m-${Date.now()}-${i}`,
      name: n > 1 ? `${name.trim()} ${i + 1}` : name.trim(),
      initiative: null,
      initiativeBonus: bonus,
      hp,
      maxHp: hp,
      ac,
      isPlayer: false,
      conditions: "",
    }));
    update({ ...tracker, entries: [...tracker.entries, ...add] });
    setName("");
  }
  function rollInitiative() {
    update({
      ...tracker,
      turn: 0,
      round: 1,
      entries: sorted(
        tracker.entries.map((e) =>
          (e.isPlayer ? party.settings.autoInitPlayers : party.settings.autoInitMonsters) ? { ...e, initiative: roll(20) + e.initiativeBonus } : e,
        ),
      ),
    });
  }
  function patch(id: string, p: Partial<TrackerEntry>) {
    update({ ...tracker, entries: tracker.entries.map((e) => (e.id === id ? { ...e, ...p } : e)) });
  }
  function next() {
    if (tracker.entries.length === 0) return;
    const t = tracker.turn + 1;
    update({ ...tracker, turn: t % tracker.entries.length, round: tracker.round + (t >= tracker.entries.length ? 1 : 0) });
  }

  return (
    <section className={`${card} space-y-3`}>
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-amber-200">Initiative and hit points</h2>
        <span className="text-xs text-neutral-400">Round {tracker.round}</span>
      </div>
      <div className="flex flex-wrap gap-2 text-sm">
        <button type="button" onClick={addHeroes} className="rounded-xl border border-neutral-600 px-3 py-2">
          Add the heroes
        </button>
        <button type="button" onClick={rollInitiative} className="rounded-xl border border-neutral-600 px-3 py-2">
          Roll initiative
        </button>
        <button type="button" onClick={() => update({ ...tracker, entries: sorted(tracker.entries), turn: 0 })} className="rounded-xl border border-neutral-600 px-3 py-2">
          Sort
        </button>
        <button type="button" onClick={next} className="rounded-xl bg-amber-400 px-3 py-2 font-semibold text-neutral-950">
          Next turn
        </button>
        <button type="button" onClick={() => update({ entries: tracker.entries.filter((e) => e.isPlayer), turn: 0, round: 1 })} className="rounded-xl border border-neutral-700 px-3 py-2 text-neutral-400">
          Clear monsters
        </button>
      </div>
      <p className="text-xs text-neutral-500">
        Roll initiative rolls for {party.settings.autoInitPlayers ? "heroes" : ""}
        {party.settings.autoInitPlayers && party.settings.autoInitMonsters ? " and " : ""}
        {party.settings.autoInitMonsters ? "monsters" : ""}
        {!party.settings.autoInitPlayers && !party.settings.autoInitMonsters ? "nobody (type every initiative yourself)" : ""}; type the rest in.
      </p>
      <ul className="space-y-2">
        {tracker.entries.map((e, i) => (
          <li key={e.id} className={`rounded-xl border p-2.5 text-sm ${i === tracker.turn ? "border-amber-400 bg-amber-400/10" : "border-neutral-800"}`}>
            <div className="flex items-center gap-2">
              <input
                type="number"
                aria-label="Initiative"
                className="w-14 rounded-lg border border-neutral-700 bg-neutral-950 p-1 text-center"
                value={e.initiative ?? ""}
                onChange={(ev) => patch(e.id, { initiative: ev.target.value === "" ? null : Number(ev.target.value) })}
              />
              <span className={`flex-1 font-semibold ${e.isPlayer ? "text-amber-100" : "text-red-200"}`}>{e.name}</span>
              <span className="text-xs text-neutral-400">AC {e.ac}</span>
              <button type="button" aria-label="Remove" onClick={() => update({ ...tracker, entries: tracker.entries.filter((x) => x.id !== e.id) })} className="px-1 text-neutral-500">
                ×
              </button>
            </div>
            <div className="mt-2 flex items-center gap-1.5">
              <button type="button" onClick={() => patch(e.id, { hp: e.hp - 5 })} className="rounded-lg border border-neutral-700 px-2">−5</button>
              <button type="button" onClick={() => patch(e.id, { hp: e.hp - 1 })} className="rounded-lg border border-neutral-700 px-2">−1</button>
              <span className={`min-w-[70px] text-center font-mono ${e.hp <= 0 ? "text-red-400" : e.hp <= e.maxHp / 2 ? "text-amber-300" : "text-emerald-300"}`}>
                {e.hp}/{e.maxHp}
              </span>
              <button type="button" onClick={() => patch(e.id, { hp: Math.min(e.maxHp, e.hp + 1) })} className="rounded-lg border border-neutral-700 px-2">+1</button>
              <button type="button" onClick={() => patch(e.id, { hp: Math.min(e.maxHp, e.hp + 5) })} className="rounded-lg border border-neutral-700 px-2">+5</button>
              <input
                className="ml-1 min-w-0 flex-1 rounded-lg border border-neutral-700 bg-neutral-950 p-1 text-xs"
                placeholder="Conditions"
                value={e.conditions}
                onChange={(ev) => patch(e.id, { conditions: ev.target.value })}
              />
            </div>
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-6 gap-2 text-xs">
        <input className={`${input} col-span-6`} placeholder="Monster or NPC name (for example Goblin)" value={name} onChange={(e) => setName(e.target.value)} />
        <label className="col-span-2">
          How many
          <input type="number" className={input} value={count} onChange={(e) => setCount(Number(e.target.value) || 1)} />
        </label>
        <label className="col-span-2">
          Init bonus
          <input type="number" className={input} value={bonus} onChange={(e) => setBonus(Number(e.target.value) || 0)} />
        </label>
        <label>
          HP
          <input type="number" className={input} value={hp} onChange={(e) => setHp(Number(e.target.value) || 1)} />
        </label>
        <label>
          AC
          <input type="number" className={input} value={ac} onChange={(e) => setAc(Number(e.target.value) || 10)} />
        </label>
        <button type="button" onClick={addMonster} className="col-span-6 rounded-xl border border-neutral-600 py-2 text-sm font-semibold">
          Add to the tracker
        </button>
      </div>
    </section>
  );
}

export default function AssistantView({ party, act }: { party: PartyView; act: PartyAction }) {
  const [kind, setKind] = useState("rules");
  const [ask, setAsk] = useState("");
  const [asking, setAsking] = useState(false);
  const heroes = party.members.filter((m) => m.hero);
  const answers = party.messages.filter((m) => m.kind === "assistant" || (m.kind === "chat" && m.author === "You asked"));
  const endRef = useRef<HTMLDivElement>(null);
  const lastId = answers[answers.length - 1]?.id;
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [lastId]);

  if (!party.isHost)
    return (
      <section className={`${card} mt-4 space-y-3`}>
        <p className="text-sm text-neutral-300">
          You are at the table with your hero. Your Dungeon Master runs the game in person and can see your hero&apos;s hit points, Armor Class and initiative.
        </p>
        {party.members.find((m) => m.userId === party.me)?.campaignId && (
          <a href={`/adventure/${party.members.find((m) => m.userId === party.me)!.campaignId}`} className="block text-sm text-amber-300 underline">
            Open my hero&apos;s sheet
          </a>
        )}
        <button
          type="button"
          onClick={() => {
            if (confirm("Leave this table? Your hero keeps everything.")) void act({ op: "leave" });
          }}
          className="w-full rounded-xl border border-neutral-700 px-3 py-2 text-sm text-neutral-300"
        >
          Leave the table
        </button>
      </section>
    );

  return (
    <div className="mt-4 space-y-4">
      <section className={card}>
        <p className="text-sm text-neutral-300">
          Players join with code <span className="font-mono text-lg text-amber-200">{party.inviteCode}</span> (Play Together, then Join with a code) so you can
          see their heroes.
        </p>
        {heroes.length > 0 && (
          <ul className="mt-2 space-y-1 text-sm">
            {heroes.map((m) => (
              <li key={m.userId}>
                <span className="font-semibold">{m.characterName}</span> <span className="text-xs text-neutral-400">{m.summary}</span>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-3 space-y-1 text-sm">
          {(
            [
              ["autoInitPlayers", "Roll initiative for the heroes"],
              ["autoInitMonsters", "Roll initiative for monsters and NPCs"],
            ] as const
          ).map(([k, label]) => (
            <label key={k} className="flex items-center gap-2">
              <input type="checkbox" checked={party.settings[k]} onChange={(e) => void act({ op: "settings", settings: { [k]: e.target.checked } })} />
              {label}
            </label>
          ))}
        </div>
      </section>

      <TrackerPanel party={party} act={act} />
      <DiceRoller />

      <section className={`${card} space-y-3`}>
        <h2 className="text-sm font-semibold uppercase tracking-wide text-amber-200">AI help</h2>
        <div className="space-y-3">
          {answers.map((m) =>
            m.kind === "assistant" ? (
              <div key={m.id} className="rounded-xl bg-stone-950 p-3">
                <Narration text={m.content} className="text-sm text-neutral-100" />
              </div>
            ) : (
              <p key={m.id} className="text-xs text-amber-200">
                You asked: {m.content}
              </p>
            ),
          )}
          <div ref={endRef} />
        </div>
        <select className={input} value={kind} onChange={(e) => setKind(e.target.value)}>
          {KINDS.map((k) => (
            <option key={k.id} value={k.id}>
              {k.label}
            </option>
          ))}
        </select>
        <textarea
          className={`${input} min-h-[80px] resize-none`}
          maxLength={1500}
          placeholder={KINDS.find((k) => k.id === kind)?.hint}
          value={ask}
          onChange={(e) => setAsk(e.target.value)}
        />
        <button
          type="button"
          disabled={asking || !ask.trim()}
          onClick={async () => {
            setAsking(true);
            if (await act({ op: "ask", kind, text: ask })) setAsk("");
            setAsking(false);
          }}
          className="w-full rounded-xl bg-amber-400 px-4 py-3 font-bold text-neutral-950 disabled:opacity-40"
        >
          {asking ? "Thinking…" : "Ask"}
        </button>
      </section>

      <button
        type="button"
        onClick={() => {
          if (confirm("End this table for everyone?")) void act({ op: "end" });
        }}
        className="w-full rounded-xl border border-red-500/60 px-3 py-2 text-sm text-red-200"
      >
        End the table
      </button>
    </div>
  );
}
