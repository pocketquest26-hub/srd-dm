"use client";

import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Campaign, Companion, PlaySheet } from "@/lib/campaign";
import {
  MASTERY_TEXT,
  activeMasteries,
  applyMastery,
  carriedWeapons,
  masteryMembers,
  masteryOptions,
  masteryPickNeeded,
  masteryRestOffer,
  masterySlots,
  masteryWeapon,
  skipMastery,
  type MasteryMember,
  type MasteryProperty,
} from "@/lib/weapon-mastery";

interface Props {
  campaign: Campaign;
  onClose: () => void;
  onDone: (campaign: Campaign) => void;
}

const ORDER: MasteryProperty[] = ["Cleave", "Graze", "Nick", "Push", "Sap", "Slow", "Topple", "Vex"];

/**
 * Weapon Mastery for the whole party. A new companion (or anyone with an empty place) is asked to choose right away.
 * After a Long Rest the player is asked whether to change anyone's masteries, then ticks which party members to change,
 * sees what everyone carries, and chooses.
 */
export default function PartyMasteryModal({ campaign, onClose, onDone }: Props) {
  const members = useMemo(() => masteryMembers(campaign), [campaign]);
  const needNow = members.filter((m) => masteryPickNeeded(m.sheet));
  const restOffer = masteryRestOffer(campaign);

  const [step, setStep] = useState<"ask" | "pick">(needNow.length === 0 && restOffer ? "ask" : "pick");
  const [on, setOn] = useState<string[]>(needNow.map((m) => m.id));
  const [active, setActive] = useState<string>(needNow[0]?.id ?? members[0]?.id ?? "player");
  const [picks, setPicks] = useState<Record<string, string[]>>(() => {
    const start: Record<string, string[]> = {};
    for (const m of members) start[m.id] = activeMasteries(m.sheet);
    return start;
  });
  const [showGear, setShowGear] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const chosen = members.filter((m) => on.includes(m.id));
  const current = members.find((m) => m.id === active && on.includes(m.id)) ?? chosen[0];

  /** After a Long Rest a member with all places filled may change one choice. A member with empty places just fills them. */
  const isSwap = (m: MasteryMember) => restOffer && !masteryPickNeeded(m.sheet);

  function memberValid(m: MasteryMember): string | null {
    const sel = picks[m.id] ?? [];
    const slots = masterySlots(m.sheet);
    const cur = activeMasteries(m.sheet);
    if (sel.length !== slots) return `${m.name}: choose ${slots} weapon${slots === 1 ? "" : "s"} (${sel.length} chosen).`;
    const kept = sel.filter((n) => cur.includes(n)).length;
    if (isSwap(m) && sel.length - kept > 1) return `${m.name}: only one choice can change after a Long Rest.`;
    if (!isSwap(m) && kept < cur.length) return `${m.name}: keep the current weapons and fill the empty places.`;
    return null;
  }

  function toggleMember(id: string) {
    setError(null);
    if (needNow.some((m) => m.id === id)) {
      // Places that must be filled stay on.
      if (!on.includes(id)) setOn([...on, id]);
      setActive(id);
      return;
    }
    if (on.includes(id)) {
      const next = on.filter((x) => x !== id);
      setOn(next);
      if (active === id && next.length > 0) setActive(next[0]);
    } else {
      setOn([...on, id]);
      setActive(id);
    }
  }

  function toggleWeapon(m: MasteryMember, name: string) {
    setError(null);
    setPicks((p) => {
      const sel = p[m.id] ?? [];
      const slots = masterySlots(m.sheet);
      if (sel.includes(name)) return { ...p, [m.id]: sel.filter((n) => n !== name) };
      if (sel.length >= slots) return p;
      return { ...p, [m.id]: [...sel, name] };
    });
  }

  async function saveAll(finalSheet: PlaySheet, companions: Companion[] | null) {
    setSaving(true);
    setError(null);
    try {
      const update: Record<string, unknown> = { character_sheet: finalSheet, updated_at: new Date().toISOString() };
      if (companions) update.notes = { ...campaign.notes, companions };
      const { data, error: e } = await createClient().from("campaigns").update(update).eq("id", campaign.id).select("*").single();
      if (e || !data) throw new Error(e?.message ?? "Could not save the weapons.");
      onDone(data as Campaign);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setSaving(false);
    }
  }

  /** Ends the Long Rest offer on the player's sheet. */
  function closeOffer(sheet: PlaySheet): PlaySheet {
    const next = skipMastery(sheet);
    delete next.partyMasterySwap;
    return next;
  }

  function declineAll() {
    void saveAll(closeOffer(campaign.character_sheet), null);
  }

  function confirm() {
    for (const m of chosen) {
      const problem = memberValid(m);
      if (problem) {
        setError(problem);
        return;
      }
    }
    try {
      let player = campaign.character_sheet;
      let companions: Companion[] | null = null;
      for (const m of chosen) {
        const base: PlaySheet = { ...m.sheet, masterySwap: isSwap(m) };
        const applied = applyMastery(base, picks[m.id] ?? []);
        if (m.isPlayer) player = applied;
        else {
          companions = (companions ?? campaign.notes.companions ?? []).map((c) => (c.id === m.id ? { ...c, sheet: applied } : c));
        }
      }
      void saveAll(closeOffer(player), companions);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    }
  }

  const everyone: { id: string; name: string; sheet: PlaySheet }[] = [
    { id: "player", name: campaign.character_sheet.name, sheet: campaign.character_sheet },
    ...(campaign.notes.companions ?? []).filter((c) => c.inParty).map((c) => ({ id: c.id, name: c.sheet.name, sheet: c.sheet })),
  ];

  const joined = needNow.filter((m) => !m.isPlayer).map((m) => m.name);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-2 text-neutral-100">
      <div className="max-h-[94dvh] w-full max-w-xl overflow-y-auto rounded-2xl border-2 border-amber-400 bg-neutral-950 px-4 pb-8 pt-4 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-bold text-amber-100">Weapon Mastery</h2>
          <button type="button" onClick={onClose} disabled={saving} className="text-sm text-neutral-400 underline">
            Not now
          </button>
        </div>

        {step === "ask" ? (
          <div>
            <p className="text-sm text-neutral-200">
              You finished a Long Rest. Do you want to change anyone&apos;s weapon masteries? Each person can change one choice.
            </p>
            <div className="mt-4 flex gap-3">
              <button
                type="button"
                onClick={declineAll}
                disabled={saving}
                className="w-1/3 rounded-xl border border-neutral-600 p-3 text-sm font-semibold disabled:opacity-40"
              >
                No
              </button>
              <button
                type="button"
                onClick={() => setStep("pick")}
                disabled={saving}
                className="w-2/3 rounded-xl bg-amber-400 p-3 font-bold text-neutral-950 disabled:opacity-40"
              >
                Yes, change some
              </button>
            </div>
            {error && <p className="mt-3 rounded-xl border border-red-500/50 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
          </div>
        ) : (
          <div>
            {joined.length > 0 && (
              <p className="mb-2 text-sm text-neutral-200">
                {joined.join(" and ")} {joined.length === 1 ? "has" : "have"} joined your party. Choose which weapons they have trained to master.
              </p>
            )}
            {restOffer && needNow.length === 0 && (
              <p className="mb-2 text-sm text-neutral-200">Tick the party members whose masteries you want to change, then choose.</p>
            )}

            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-amber-200">Party members</h3>
            <div className="mb-3 flex flex-wrap gap-2">
              {members.map((m) => {
                const checked = on.includes(m.id);
                const must = needNow.some((n) => n.id === m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleMember(m.id)}
                    disabled={saving || (!restOffer && !must)}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                      checked ? "border-amber-400 bg-amber-400/20 text-amber-100" : "border-neutral-600 text-neutral-300"
                    } disabled:opacity-50`}
                  >
                    {checked ? "[x] " : "[ ] "}
                    {m.name}
                    {must ? " (needs weapons)" : ""}
                  </button>
                );
              })}
            </div>

            <div className="mb-3 rounded-xl border border-neutral-800 bg-neutral-900 p-3">
              <button type="button" onClick={() => setShowGear((v) => !v)} className="flex w-full items-center justify-between text-left">
                <span className="text-xs font-semibold uppercase tracking-wide text-amber-200">What everyone carries</span>
                <span className="text-xs text-neutral-400">{showGear ? "Hide" : "Show"}</span>
              </button>
              {showGear && (
                <ul className="mt-2 space-y-2">
                  {everyone.map((p) => {
                    const owned = (p.sheet.equipment ?? []).filter((e) => (e.quantity ?? 1) > 0);
                    const masteredNow = new Set(activeMasteries(p.sheet));
                    return (
                      <li key={p.id} className="text-xs text-neutral-300">
                        <span className="font-semibold text-amber-100">{p.name}</span>
                        <span className="ml-1 text-neutral-500">
                          ({p.sheet.classId ?? "no class"}
                          {masteredNow.size > 0 ? `, mastered: ${Array.from(masteredNow).join(", ")}` : ""})
                        </span>
                        <span className="block text-neutral-400">
                          {owned.length === 0
                            ? "Carries nothing."
                            : owned
                                .map((e) => {
                                  const wp = masteryWeapon(e.name);
                                  return wp ? `${e.name}${(e.quantity ?? 1) > 1 ? ` x${e.quantity}` : ""} [${wp.mastery}]` : `${e.name}${(e.quantity ?? 1) > 1 ? ` x${e.quantity}` : ""}`;
                                })
                                .join(", ")}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {chosen.length === 0 && <p className="text-sm text-neutral-400">Tick at least one party member above.</p>}

            {chosen.length > 1 && (
              <div className="mb-2 flex flex-wrap gap-2">
                {chosen.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setActive(m.id)}
                    className={`rounded-lg border px-3 py-1 text-xs font-bold ${
                      current?.id === m.id ? "border-amber-400 bg-amber-400 text-neutral-950" : "border-neutral-600 text-neutral-200"
                    }`}
                  >
                    {m.name} ({(picks[m.id] ?? []).length}/{masterySlots(m.sheet)})
                  </button>
                ))}
              </div>
            )}

            {current && (
              <MemberPicker
                member={current}
                selected={picks[current.id] ?? []}
                swap={isSwap(current)}
                saving={saving}
                onToggle={(name) => toggleWeapon(current, name)}
              />
            )}

            <div className="mb-3 mt-3 rounded-xl border border-neutral-800 bg-neutral-900 p-3">
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-amber-200">What each mastery does</h3>
              <ul className="space-y-1.5">
                {ORDER.map((p) => (
                  <li key={p} className="text-xs text-neutral-300">
                    <span className="font-semibold text-amber-100">{p}</span>
                    <span className="block text-neutral-400">{MASTERY_TEXT[p]}</span>
                  </li>
                ))}
              </ul>
            </div>

            {error && <p className="mt-3 rounded-xl border border-red-500/50 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}

            <div className="mt-4 flex gap-3">
              {restOffer && needNow.length === 0 && (
                <button
                  type="button"
                  onClick={declineAll}
                  disabled={saving}
                  className="w-1/3 rounded-xl border border-neutral-600 p-3 text-sm font-semibold disabled:opacity-40"
                >
                  Keep current
                </button>
              )}
              <button
                type="button"
                onClick={confirm}
                disabled={saving || chosen.length === 0}
                className="flex-1 rounded-xl bg-amber-400 p-3 font-bold text-neutral-950 disabled:opacity-40"
              >
                {saving ? "Saving..." : "Confirm weapons"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function MemberPicker({
  member,
  selected,
  swap,
  saving,
  onToggle,
}: {
  member: MasteryMember;
  selected: string[];
  swap: boolean;
  saving: boolean;
  onToggle: (name: string) => void;
}) {
  const options = masteryOptions(member.sheet);
  const slots = masterySlots(member.sheet);
  const carried = new Set(carriedWeapons(member.sheet).map((x) => x.name));
  const groups = [
    { label: `Weapons ${member.name} carries`, items: options.filter((o) => carried.has(o.name)) },
    { label: "Simple weapons", items: options.filter((o) => o.category === "Simple" && !carried.has(o.name)) },
    { label: "Martial weapons", items: options.filter((o) => o.category === "Martial" && !carried.has(o.name)) },
  ];
  return (
    <div>
      <p className="mb-1 text-sm font-semibold text-amber-100">{member.name}</p>
      <p className="mb-2 text-xs text-neutral-400">
        {selected.length} of {slots} chosen. Tap a weapon to choose it, and tap it again to remove it.
        {swap ? " Only one choice can change: remove one, then choose another." : ""}
      </p>
      {groups
        .filter((g) => g.items.length > 0)
        .map((g) => (
          <div key={g.label} className="mb-3">
            <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-amber-200">{g.label}</h4>
            <ul className="space-y-1">
              {g.items.map((o) => {
                const isOn = selected.includes(o.name);
                return (
                  <li key={o.name}>
                    <button
                      type="button"
                      onClick={() => onToggle(o.name)}
                      disabled={saving}
                      className={`w-full rounded-xl border p-2 text-left ${isOn ? "border-amber-400 bg-amber-400/15" : "border-neutral-700 bg-neutral-900"}`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold">
                          {isOn ? "[x] " : "[ ] "}
                          {o.name}
                        </span>
                        <span className="text-xs text-neutral-400">
                          {o.damage} / {o.mastery}
                        </span>
                      </span>
                      {isOn && <span className="mt-1 block text-xs text-neutral-300">{MASTERY_TEXT[o.mastery]}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
    </div>
  );
}
