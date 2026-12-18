"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import Narration from "@/components/party/Narration";
import type { PartyAction } from "@/components/party/partyClient";
import { majority, TIMER_CHOICES, timerLabel, type PartyView } from "@/lib/party";

const card = "rounded-2xl border border-neutral-800 bg-neutral-900 p-4";
const input = "w-full rounded-xl border border-neutral-700 bg-neutral-950 p-3 text-base outline-none focus:border-amber-400";

function useCountdown(party: PartyView): number | null {
  const offset = useMemo(() => Date.parse(party.serverTime) - Date.now(), [party.serverTime]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!party.timerSeconds || !party.roundStartedAt) return null;
  const end = Date.parse(party.roundStartedAt) + party.timerSeconds * 1000;
  return Math.max(0, Math.round((end - (now + offset)) / 1000));
}

function clock(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}

export default function RoundView({ party, act }: { party: PartyView; act: PartyAction }) {
  const me = party.members.find((m) => m.userId === party.me);
  const heroes = party.members.filter((m) => m.campaignId);
  const myHero = Boolean(me?.campaignId);
  const [text, setText] = useState(party.myAction?.content ?? "");
  const [dice, setDice] = useState(party.myAction?.dice ?? "");
  const [chat, setChat] = useState("");
  const [monsterDice, setMonsterDice] = useState(party.monsterDice);
  const [showTalk, setShowTalk] = useState(true);
  const [sending, setSending] = useState(false);
  const [round, setRound] = useState(party.round);
  const remaining = useCountdown(party);
  const endRef = useRef<HTMLDivElement>(null);

  // A new round clears the action box.
  useEffect(() => {
    if (party.round !== round) {
      setRound(party.round);
      setText("");
      setDice("");
      setMonsterDice("");
    }
  }, [party.round, round]);

  const lastId = party.messages[party.messages.length - 1]?.id;
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [lastId]);

  const endVotes = heroes.filter((m) => m.votedEnd).length;
  const need = majority(heroes.length);
  const iVotedEnd = Boolean(me?.votedEnd);
  const timerCounts = new Map<number, number>();
  for (const m of heroes) if (m.timerVote !== null) timerCounts.set(m.timerVote, (timerCounts.get(m.timerVote) ?? 0) + 1);

  async function send(op: string, body: Record<string, unknown> = {}) {
    setSending(true);
    await act({ op, ...body });
    setSending(false);
  }

  const shown = party.messages.filter((m) => showTalk || m.kind !== "chat");

  return (
    <div className="space-y-4">
      {party.isHost && party.mode === "table" && (
        <p className="text-sm text-neutral-300">
          Big screen:{" "}
          <Link href={`/party/screen?code=${party.inviteCode}`} target="_blank" className="font-semibold text-amber-300 underline">
            open it on the TV or tablet
          </Link>
          . Players scan the code there to join.
        </p>
      )}

      <section className={card}>
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-amber-200">Heroes</h2>
          {party.status === "active" && <span className="text-xs text-neutral-400">Round {party.round}</span>}
        </div>
        <ul className="mt-2 space-y-1.5">
          {heroes.map((m) => (
            <li key={m.userId} className="flex items-center justify-between gap-2 text-sm">
              <span>
                <span className="font-semibold">{m.characterName}</span>
                {m.isHost && <span className="ml-1 text-xs text-amber-300">host</span>}
                <span className="block text-xs text-neutral-400">{m.summary}</span>
              </span>
              {party.status === "active" && (
                <span className={`shrink-0 text-xs ${m.acted ? "text-emerald-300" : "text-neutral-500"}`}>{m.acted ? "Ready" : "Thinking…"}</span>
              )}
            </li>
          ))}
        </ul>
        {me?.campaignId && (
          <Link href={`/adventure/${me.campaignId}`} className="mt-3 inline-block text-xs text-amber-300 underline">
            My hero&apos;s sheet, level-ups and spells
          </Link>
        )}
      </section>

      {party.status === "lobby" ? (
        <section className={card}>
          <p className="text-sm text-neutral-300">
            Share the code <span className="font-mono text-lg text-amber-200">{party.inviteCode}</span> so friends can join with their heroes (Play Together, then
            Join with a code).
          </p>
          {party.isHost ? (
            <button
              type="button"
              disabled={sending || heroes.length === 0}
              onClick={() => send("start")}
              className="mt-3 w-full rounded-xl bg-amber-400 px-4 py-3 font-bold text-neutral-950 disabled:opacity-40"
            >
              {sending ? "The Dungeon Master is setting the scene…" : "Start the adventure"}
            </button>
          ) : (
            <p className="mt-3 text-sm text-neutral-400">Waiting for the host to start the adventure.</p>
          )}
        </section>
      ) : (
        <>
          <section className="space-y-3">
            <div className="flex justify-end">
              <label className="flex items-center gap-2 text-xs text-neutral-400">
                <input type="checkbox" checked={showTalk} onChange={(e) => setShowTalk(e.target.checked)} />
                Show table talk
              </label>
            </div>
            {shown.map((m) =>
              m.kind === "dm" ? (
                <div key={m.id} className="rounded-2xl bg-stone-900/80 p-4">
                  <Narration text={m.content} className="text-[1.02rem] text-neutral-100" />
                </div>
              ) : m.kind === "player" ? (
                <p key={m.id} className="px-2 text-sm text-amber-100/90">
                  <span className="font-semibold">{m.author}:</span> {m.content}
                </p>
              ) : m.kind === "chat" ? (
                <p key={m.id} className="px-2 text-xs text-sky-200/80">
                  <span className="font-semibold">{m.author} (table talk):</span> {m.content}
                </p>
              ) : (
                <p key={m.id} className="px-2 text-center text-xs italic text-neutral-500">
                  {m.content}
                </p>
              ),
            )}
            {party.resolving && <p className="animate-pulse px-2 text-sm text-amber-200">The Dungeon Master is narrating the round…</p>}
            <div ref={endRef} />
          </section>

          <section className={`${card} space-y-3`}>
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-amber-100">Round {party.round}</span>
              <span className={remaining !== null && remaining < 30 ? "font-semibold text-red-300" : "text-neutral-300"}>
                {remaining === null ? "No timer" : remaining > 0 ? `${clock(remaining)} left` : "Time is up"}
              </span>
            </div>

            {myHero ? (
              <>
                <textarea
                  className={`${input} min-h-[90px] resize-none`}
                  maxLength={1500}
                  placeholder="What does your hero do this round?"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  disabled={party.resolving}
                />
                {!party.settings.rollPlayers && (
                  <input
                    className={input}
                    maxLength={300}
                    placeholder="Your dice (for example: d20 14, damage 7)"
                    value={dice}
                    onChange={(e) => setDice(e.target.value)}
                    disabled={party.resolving}
                  />
                )}
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={sending || party.resolving || !text.trim()}
                    onClick={() => send("act", { text, dice })}
                    className="flex-1 rounded-xl bg-amber-400 px-4 py-3 font-bold text-neutral-950 disabled:opacity-40"
                  >
                    {party.myAction ? "Update my action" : "Lock in my action"}
                  </button>
                  {party.myAction && (
                    <button type="button" disabled={sending || party.resolving} onClick={() => send("unact")} className="rounded-xl border border-neutral-600 px-3 text-sm">
                      Take back
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  disabled={sending || party.resolving}
                  onClick={() => send("vote_end", { on: !iVotedEnd })}
                  className={`w-full rounded-xl border px-4 py-2.5 text-sm font-semibold ${iVotedEnd ? "border-amber-400 bg-amber-400/10 text-amber-100" : "border-neutral-600 text-neutral-200"}`}
                >
                  {iVotedEnd ? "You voted to end the round now (tap to undo)" : "Vote to end the round now"} · {endVotes}/{need}
                </button>
              </>
            ) : (
              <p className="text-sm text-neutral-400">You are hosting without a hero, so you watch the story.</p>
            )}

            {party.isHost && !party.settings.rollMonsters && (
              <div className="space-y-2 rounded-xl border border-neutral-800 p-3">
                <p className="text-xs font-semibold text-amber-200">Your monster and NPC dice for this round</p>
                <input className={input} maxLength={300} placeholder="For example: goblin attack 15, damage 5" value={monsterDice} onChange={(e) => setMonsterDice(e.target.value)} />
                <button type="button" disabled={sending} onClick={() => send("monster_dice", { text: monsterDice })} className="w-full rounded-xl border border-neutral-600 px-3 py-2 text-sm">
                  Save monster dice
                </button>
              </div>
            )}

            {myHero && (
              <label className="block text-xs text-neutral-400">
                Vote for the round timer (now: {timerLabel(party.timerSeconds)}; {need} votes needed)
                <select
                  className={`${input} mt-1 text-sm`}
                  value={me?.timerVote ?? ""}
                  onChange={(e) => e.target.value !== "" && send("vote_timer", { value: Number(e.target.value) })}
                >
                  <option value="">Choose…</option>
                  {TIMER_CHOICES.map((t) => (
                    <option key={t.seconds} value={t.seconds}>
                      {t.label}
                      {timerCounts.get(t.seconds) ? ` (${timerCounts.get(t.seconds)} vote${timerCounts.get(t.seconds)! > 1 ? "s" : ""})` : ""}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </section>
        </>
      )}

      <section className={`${card} space-y-2`}>
        <p className="text-xs font-semibold uppercase tracking-wide text-sky-200">Table talk (free, the Dungeon Master does not read it)</p>
        <div className="flex gap-2">
          <input className={input} maxLength={500} placeholder="Say something to the party" value={chat} onChange={(e) => setChat(e.target.value)} />
          <button
            type="button"
            disabled={sending || !chat.trim()}
            onClick={async () => {
              await send("chat", { text: chat });
              setChat("");
            }}
            className="rounded-xl border border-neutral-600 px-4 text-sm font-semibold"
          >
            Send
          </button>
        </div>
      </section>

      {party.isHost && (
        <details className={card}>
          <summary className="cursor-pointer text-sm font-semibold text-neutral-300">Host options</summary>
          <div className="mt-3 space-y-2 text-sm">
            {(
              [
                ["rollPlayers", "The game rolls for our heroes"],
                ["rollMonsters", "The game rolls for monsters and NPCs"],
                ["showMonsterRolls", "Show monster rolls"],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="flex items-center gap-2">
                <input type="checkbox" checked={party.settings[k]} onChange={(e) => send("settings", { settings: { [k]: e.target.checked } })} />
                {label}
              </label>
            ))}
            <button
              type="button"
              onClick={() => {
                if (confirm("End this party for everyone? Every hero keeps what they gained.")) void send("end");
              }}
              className="mt-2 w-full rounded-xl border border-red-500/60 px-3 py-2 text-red-200"
            >
              End the party
            </button>
          </div>
        </details>
      )}
      {!party.isHost && (
        <button
          type="button"
          onClick={() => {
            if (confirm("Leave this party? Your hero keeps everything gained and can adventure solo again.")) void send("leave");
          }}
          className="w-full rounded-xl border border-neutral-700 px-3 py-2 text-sm text-neutral-300"
        >
          Leave the party
        </button>
      )}
    </div>
  );
}
