"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Campaign, CampaignMessage, Companion } from "@/lib/campaign";
import { getClassLevels } from "@/lib/leveling";
import { COMPANION_ROLES } from "@/lib/companion-roles";
import { CLASSES } from "@/lib/srd-data";
import { customSubclassesFor } from "@/lib/custom-subclasses";
import { subclassFeatureList } from "@/lib/srd-subclasses";
import { errText } from "@/lib/error-text";

interface Recommendation {
  subclass: string;
  reason: string;
  prefs: Record<string, unknown>;
}

/** Where the Automatic questions stand for one companion. */
interface Flow {
  id: string;
  stage: "role" | "thinking" | "question" | "recommend";
  role?: string;
  answers: { question: string; answer: string }[];
  question?: { text: string; options: string[] };
  rec?: Recommendation;
}

interface Props {
  campaign: Campaign;
  onClose: () => void;
  /** The player wants to pick this companion's level-up themselves. */
  onChoose: (companionId: string) => void;
  /** The DM levelled a companion up. */
  onDone: (update: { campaign: Campaign; message: CampaignMessage | null }) => void;
}

/** Lists companions who are behind the player's level and asks how each should grow. */
export default function CompanionLevelUps({ campaign, onClose, onChoose, onDone }: Props) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  /** The Automatic questions in progress (role, follow-ups, recommended subclass). */
  const [flow, setFlow] = useState<Flow | null>(null);
  const target = campaign.character_sheet.level;
  const behind = (campaign.notes.companions ?? []).filter((c) => c.inParty && c.sheet.level < target);

  /** True when this level up passes level 3 and the companion has no subclass yet. */
  function needsSubclass(c: Companion): boolean {
    const first = getClassLevels(c.sheet)[0];
    return c.sheet.level < 3 && target >= 3 && !first.subclass;
  }

  async function post(body: Record<string, unknown>): Promise<Record<string, unknown>> {
    const supabase = createClient();
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    const response = await fetch("/api/companion/levelup", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ campaignId: campaign.id, ...body }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error((data as { error?: string }).error ?? "That did not work. Please try again.");
    return data as Record<string, unknown>;
  }

  async function dmChooses(companionId: string, role?: string, prefs?: Record<string, unknown>) {
    setFlow(null);
    setBusy(companionId);
    setError("");
    try {
      const data = await post({ companionId, ...(role ? { role } : {}), ...(prefs ? { prefs } : {}) });
      onDone({ campaign: data.campaign as Campaign, message: (data.message as CampaignMessage | null) ?? null });
    } catch (e) {
      setError(errText(e, "Something went wrong."));
    } finally {
      setBusy(null);
    }
  }

  function subclassOptions(c: Companion): string[] {
    const classId = getClassLevels(c.sheet)[0].classId;
    return [CLASSES[classId].srdSubclass, ...customSubclassesFor(classId).map((x) => x.name)];
  }

  /** Asks the Dungeon Master for the next follow-up question, or its subclass recommendation. */
  async function suggest(c: Companion, role: string | undefined, answers: { question: string; answer: string }[]) {
    setError("");
    setFlow({ id: c.id, stage: "thinking", role, answers });
    try {
      const data = await post({ companionId: c.id, mode: "suggest", ...(role ? { role } : {}), answers });
      if (data.type === "question") {
        setFlow({
          id: c.id,
          stage: "question",
          role,
          answers,
          question: { text: String(data.question), options: (data.options as string[]) ?? [] },
        });
      } else {
        setFlow({
          id: c.id,
          stage: "recommend",
          role,
          answers,
          rec: {
            subclass: String(data.subclass),
            reason: String(data.reason ?? ""),
            prefs: (data.prefs as Record<string, unknown>) ?? {},
          },
        });
      }
    } catch (e) {
      setFlow({ id: c.id, stage: "role", role, answers: [] });
      setError(errText(e, "Something went wrong."));
    }
  }

  function pickRole(c: Companion, role?: string) {
    if (needsSubclass(c) && subclassOptions(c).length > 1) void suggest(c, role, []);
    else void dmChooses(c.id, role);
  }

  function SubclassCard({ c, name }: { c: Companion; name: string }) {
    const classId = getClassLevels(c.sheet)[0].classId;
    const custom = customSubclassesFor(classId).find((x) => x.name === name);
    const features = subclassFeatureList(name);
    return (
      <div className="mt-2 rounded-lg border border-neutral-700 bg-neutral-950 p-3">
        <div className="font-semibold text-amber-100">{name}</div>
        <p className="mt-1 text-xs text-neutral-300">
          {custom?.description ?? "The SRD subclass for this class."}
        </p>
        {features.length > 0 ? (
          <ul className="mt-2 space-y-2 text-xs text-neutral-300">
            {features.map((f) => (
              <li key={`${f.level}-${f.name}`}>
                <span className="font-medium text-neutral-100">
                  Level {f.level}: {f.name}
                </span>
                . {f.description}
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-xs text-neutral-500">Its features are applied by the Dungeon Master in play.</p>
        )}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
      <div className="max-h-[94dvh] w-full max-w-md overflow-y-auto rounded-2xl border-2 border-amber-400 bg-neutral-950 p-4 text-neutral-100 shadow-2xl">
        <h2 className="mb-1 text-lg font-bold text-amber-100">Companions can level up</h2>
        <p className="mb-3 text-sm text-neutral-400">
          Choose how each companion grows yourself (Manual), or let it happen automatically based on their
          temperament and background (Automatic).
        </p>
        {behind.length === 0 && <p className="text-sm text-neutral-300">All your companions are at your level.</p>}
        <ul className="space-y-3">
          {behind.map((c) => (
            <li key={c.id} className="rounded-lg border border-neutral-800 p-3">
              <div className="font-medium text-amber-100">{c.sheet.name}</div>
              <div className="mb-2 text-xs text-neutral-400">
                Level {c.sheet.level} to {target}
                {c.temperament ? ` · ${c.temperament}` : ""}
              </div>
              {needsSubclass(c) && (
                <p className="mb-2 text-sm text-neutral-200">
                  {c.sheet.name} reaches level 3 and must choose a subclass, their path. How would you like it to be
                  chosen?
                </p>
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => onChoose(c.id)}
                  className="flex-1 rounded-lg border border-neutral-600 px-3 py-2 text-sm disabled:opacity-50"
                >
                  Manual
                </button>
                <button
                  type="button"
                  disabled={busy !== null}
                  onClick={() => setFlow(flow?.id === c.id ? null : { id: c.id, stage: "role", answers: [] })}
                  className="flex-1 rounded-lg bg-amber-600 px-3 py-2 text-sm font-semibold text-neutral-950 disabled:opacity-50"
                >
                  {busy === c.id ? "Choosing..." : "Automatic"}
                </button>
              </div>
              {flow?.id === c.id && flow.stage === "role" && (
                <div className="mt-3 rounded-lg border border-amber-500/60 bg-neutral-900 p-3">
                  <p className="mb-2 text-sm text-neutral-200">
                    What role should {c.sheet.name} play in combat and exploration?
                  </p>
                  <div className="grid gap-2">
                    {COMPANION_ROLES[getClassLevels(c.sheet)[0].classId].map((r) => (
                      <button
                        key={r.label}
                        type="button"
                        disabled={busy !== null}
                        onClick={() => pickRole(c, r.label)}
                        className="rounded-lg border border-neutral-600 px-3 py-2 text-left text-sm hover:border-amber-400 disabled:opacity-50"
                      >
                        {r.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => pickRole(c)}
                      className="rounded-lg border border-neutral-700 px-3 py-2 text-left text-sm text-neutral-300 disabled:opacity-50"
                    >
                      No preference, surprise me
                    </button>
                  </div>
                </div>
              )}
              {flow?.id === c.id && flow.stage === "thinking" && (
                <p className="mt-3 text-sm text-neutral-300">Thinking about the best path for {c.sheet.name}...</p>
              )}
              {flow?.id === c.id && flow.stage === "question" && flow.question && (
                <div className="mt-3 rounded-lg border border-amber-500/60 bg-neutral-900 p-3">
                  <p className="mb-2 text-sm text-neutral-200">{flow.question.text}</p>
                  <div className="grid gap-2">
                    {flow.question.options.map((o) => (
                      <button
                        key={o}
                        type="button"
                        onClick={() =>
                          void suggest(c, flow.role, [...flow.answers, { question: flow.question?.text ?? "", answer: o }])
                        }
                        className="rounded-lg border border-neutral-600 px-3 py-2 text-left text-sm hover:border-amber-400"
                      >
                        {o}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {flow?.id === c.id && flow.stage === "recommend" && flow.rec && (
                <div className="mt-3 rounded-lg border border-amber-500/60 bg-neutral-900 p-3">
                  <p className="text-sm text-neutral-200">
                    From your answers, I think the best subclass for {c.sheet.name} is{" "}
                    <span className="font-semibold text-amber-100">{flow.rec.subclass}</span>.
                  </p>
                  {flow.rec.reason && <p className="mt-1 text-xs text-neutral-400">{flow.rec.reason}</p>}
                  <SubclassCard c={c} name={flow.rec.subclass} />
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => setFlow({ id: c.id, stage: "role", answers: [] })}
                      className="flex-1 rounded-lg border border-neutral-600 px-3 py-2 text-sm"
                    >
                      Start over
                    </button>
                    <button
                      type="button"
                      onClick={() => void dmChooses(c.id, flow.role, flow.rec?.prefs ?? {})}
                      className="flex-1 rounded-lg bg-amber-600 px-3 py-2 text-sm font-semibold text-neutral-950"
                    >
                      Confirm
                    </button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
        {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
        <button
          type="button"
          onClick={onClose}
          disabled={busy !== null}
          className="mt-4 w-full rounded-lg border border-neutral-700 px-3 py-2 text-sm"
        >
          {behind.length === 0 ? "Close" : "Later"}
        </button>
      </div>
    </div>
  );
}
