"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import SheetView from "@/components/SheetView";
import SituationPicker from "@/components/SituationPicker";
import { buildOpeningScene, EMPTY_NOTES, situationFor } from "@/lib/campaign";
import { createClient } from "@/lib/supabase/client";
import { buildDragonSheet, COLORS, DRAGON_COLORS, type DragonColor } from "@/lib/dragon";

const ATTRIBUTION =
  'This work includes material taken from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.';

function Bubble({ children }: { children: ReactNode }) {
  return <div className="mb-4 rounded-2xl rounded-tl-sm bg-neutral-800 p-4 text-sm leading-relaxed text-neutral-100">{children}</div>;
}

const STEPS = ["color", "name", "story", "confirm"] as const;

export default function DragonWizard() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [color, setColor] = useState<DragonColor | null>(null);
  const [name, setName] = useState("");
  const [gender, setGender] = useState<"Male" | "Female">("Male");
  const [alignment, setAlignment] = useState("");
  const [appearance, setAppearance] = useState("");
  const [backstory, setBackstory] = useState("");
  const [situationId, setSituationId] = useState("random");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sheet = useMemo(
    () => (color ? buildDragonSheet({ name: name || "Your Dragon", color, gender, appearance, backstory, alignment }) : null),
    [color, name, gender, appearance, backstory, alignment],
  );

  const id = STEPS[step];
  const valid =
    (id === "color" && color !== null) ||
    (id === "name" && name.trim().length > 0) ||
    id === "story" ||
    id === "confirm";

  async function save() {
    if (!sheet) return;
    setSaving(true);
    setError(null);
    try {
      const supabase = createClient();
      const { data: userData } = await supabase.auth.getUser();
      let user = userData.user;
      if (!user) {
        const { data, error: e } = await supabase.auth.signInAnonymously();
        if (e || !data.user) throw new Error(e?.message ?? "Could not start a session.");
        user = data.user;
      }
      const charId = crypto.randomUUID();
      const finalSheet = { ...sheet, id: charId };
      const { error: charError } = await supabase.from("characters").insert({
        id: charId,
        user_id: user.id,
        name: sheet.name,
        level: sheet.level,
        species_id: sheet.speciesId,
        class_id: sheet.classId,
        background_id: sheet.backgroundId,
        sheet: finalSheet,
        choices: { dragon: true, color },
      });
      if (charError) throw new Error(charError.message);
      const situation = situationFor(situationId);
      const scene = buildOpeningScene(finalSheet, situation);
      const campaignId = crypto.randomUUID();
      const { error: campaignError } = await supabase.from("campaigns").insert({
        id: campaignId,
        user_id: user.id,
        character_id: charId,
        title: sheet.name,
        character_sheet: finalSheet,
        regional_situation: situation,
        notes: EMPTY_NOTES,
        current_scene: scene.currentScene,
        last_narration: scene.lastNarration,
      });
      if (campaignError) throw new Error(campaignError.message);
      router.push(`/adventure/${campaignId}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong while saving.");
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl px-4 pb-32 pt-6">
      <header className="mb-4">
        <h1 className="text-lg font-bold text-amber-100">Create your dragon</h1>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-neutral-800">
          <div className="h-full bg-amber-400 transition-all" style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
        </div>
        <p className="mt-1 text-xs text-neutral-400">
          Step {step + 1} of {STEPS.length}
        </p>
      </header>

      {id === "color" && (
        <>
          <Bubble>
            You begin as a Hatchling, level 1, and grow through the ages as you hunt, hoard and brumate. Which kind of dragon are you?
          </Bubble>
          <div className="space-y-2">
            {DRAGON_COLORS.map((c) => {
              const def = COLORS[c];
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`block w-full rounded-xl border p-3 text-left text-sm ${
                    color === c ? "border-amber-400 bg-amber-400/10" : "border-neutral-700 bg-neutral-900"
                  }`}
                >
                  <span className="font-semibold text-neutral-100">{def.name} Dragon</span>
                  <span className="ml-2 text-xs text-neutral-400">
                    {def.damage} breath ({def.shape}), {def.save} save
                  </span>
                  <span className="mt-1 block text-xs text-neutral-300">{def.blurb}</span>
                  <span className="mt-1 block text-xs text-neutral-500">{def.special}</span>
                  {color === c && (
                    <span className="mt-2 block space-y-1 rounded-lg border border-amber-900/60 bg-neutral-950 p-2 text-xs text-neutral-300">
                      <span className="block">
                        <span className="font-semibold text-amber-100">Breath weapon: </span>
                        {def.breath}, a {def.shape} of {def.damage} damage, {def.save} saving throw, recharges on a 5 or 6.
                      </span>
                      {def.secondBreath && (
                        <span className="block">
                          <span className="font-semibold text-amber-100">Second breath: </span>
                          {def.secondBreath}
                        </span>
                      )}
                      <span className="block">
                        <span className="font-semibold text-amber-100">At-will spells (from Adult age): </span>
                        {def.atWill.length > 0 ? def.atWill.join(", ") : "none"}
                      </span>
                      {def.daily.length > 0 && (
                        <span className="block">
                          <span className="font-semibold text-amber-100">Once a day: </span>
                          {def.daily.join(", ")}
                        </span>
                      )}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </>
      )}

      {id === "name" && (
        <>
          <Bubble>What is your dragon&apos;s name?</Bubble>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={60}
            placeholder="Name"
            className="mb-4 w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-neutral-100"
          />
          <div className="mb-4 flex gap-2">
            {(["Male", "Female"] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGender(g)}
                className={`flex-1 rounded-xl border px-3 py-2 text-sm ${
                  gender === g ? "border-amber-400 bg-amber-400/10 text-amber-100" : "border-neutral-700 bg-neutral-900 text-neutral-300"
                }`}
              >
                {g}
              </button>
            ))}
          </div>
          <input
            value={alignment}
            onChange={(e) => setAlignment(e.target.value)}
            maxLength={40}
            placeholder="Alignment (optional, for example Chaotic Neutral)"
            className="w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-neutral-100"
          />
        </>
      )}

      {id === "story" && (
        <>
          <Bubble>Describe how your dragon looks: scales, scars, horns, eyes, anything that makes it yours.</Bubble>
          <textarea
            value={appearance}
            onChange={(e) => setAppearance(e.target.value)}
            rows={4}
            maxLength={1200}
            className="mb-4 w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-neutral-100"
          />
          <Bubble>Now your backstory. Where did you hatch, and what drives you? Leave it blank if you want it to stay a mystery.</Bubble>
          <textarea
            value={backstory}
            onChange={(e) => setBackstory(e.target.value)}
            rows={5}
            maxLength={2500}
            className="w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-neutral-100"
          />
        </>
      )}

      {id === "confirm" && sheet && (
        <>
          <SheetView sheet={sheet} />
          <Bubble>Ready? Once you confirm, {sheet.name} is saved and the adventure begins. You can find it again under Continue Your Quest.</Bubble>
          <SituationPicker value={situationId} onChange={setSituationId} />
          {error && <div className="mb-4 rounded-xl border border-red-500/50 bg-red-500/10 p-3 text-sm text-red-200">{error}</div>}
          <button
            type="button"
            disabled={saving}
            onClick={save}
            className="w-full rounded-xl bg-amber-400 px-4 py-3 font-bold text-neutral-950 disabled:opacity-40"
          >
            {saving ? "Saving..." : "Confirm and begin"}
          </button>
        </>
      )}

      <div className="fixed inset-x-0 bottom-0 flex justify-between gap-3 border-t border-neutral-800 bg-neutral-950/95 p-4">
        <button
          type="button"
          disabled={step === 0}
          onClick={() => setStep((s) => Math.max(0, s - 1))}
          className="rounded-xl border border-neutral-700 px-5 py-2 text-sm text-neutral-200 disabled:opacity-30"
        >
          Back
        </button>
        {id !== "confirm" && (
          <button
            type="button"
            disabled={!valid}
            onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
            className="rounded-xl bg-amber-400 px-5 py-2 text-sm font-bold text-neutral-950 disabled:opacity-40"
          >
            Next
          </button>
        )}
      </div>
      <p className="mt-10 text-[10px] leading-relaxed text-neutral-600">{ATTRIBUTION}</p>
    </div>
  );
}
