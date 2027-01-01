"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SheetView from "@/components/SheetView";
import { buildOpeningScene, EMPTY_NOTES, situationFor } from "@/lib/campaign";
import SituationPicker from "@/components/SituationPicker";
import DifficultyPicker from "@/components/DifficultyPicker";
import { ALIGNMENTS, SKILL_KEYS } from "@/lib/character-builder";
import {
  EMPTY_IMPORT,
  buildImportedSheet,
  checkImport,
  missingFields,
  validSubclasses,
  whole,
  type ImportInput,
} from "@/lib/hero-import";
import { createClient } from "@/lib/supabase/client";
import GuestSavePrompt from "@/components/GuestSavePrompt";
import {
  ABILITY_KEYS,
  ABILITY_NAMES,
  BACKGROUNDS,
  BACKGROUND_IDS,
  CLASSES,
  CLASS_IDS,
  SKILLS,
  SPECIES,
  SPECIES_IDS,
  type AbilityKey,
  type BackgroundId,
  type ClassId,
  type SpeciesId,
} from "@/lib/srd-data";
import { errText } from "@/lib/error-text";

const field = "w-full rounded-lg border border-neutral-600 bg-neutral-950 px-3 py-2 text-base text-neutral-100";
const small = "w-full rounded-lg border border-neutral-600 bg-neutral-950 px-2 py-1.5 text-sm text-neutral-100";

function Section({ title, hint, children, open = false }: { title: string; hint?: string; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} className="mb-3 rounded-2xl border border-neutral-700 bg-neutral-900 p-4">
      <summary className="cursor-pointer text-base font-bold text-amber-100">{title}</summary>
      {hint && <p className="mt-2 text-xs text-neutral-400">{hint}</p>}
      <div className="mt-3 space-y-3">{children}</div>
    </details>
  );
}

function Label({ text, children }: { text: string; children: ReactNode }) {
  return (
    <label className="block text-sm text-neutral-300">
      <span className="mb-1 block font-semibold">{text}</span>
      {children}
    </label>
  );
}

export default function HeroImport() {
  const router = useRouter();
  const [input, setInput] = useState<ImportInput>(EMPTY_IMPORT);
  const [stage, setStage] = useState<"form" | "review">("form");
  const [kept, setKept] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [guestNext, setGuestNext] = useState<string | null>(null);
  const [situationId, setSituationId] = useState("random");
  const [difficulty, setDifficulty] = useState(0);

  const set = (patch: Partial<ImportInput>) => setInput((cur) => ({ ...cur, ...patch }));
  const level = whole(input.level) ?? 0;
  const species = SPECIES[input.speciesId];
  const options = species.optionGroup?.options ?? [];
  const subclasses = validSubclasses(input.classId);
  const missing = missingFields(input);
  const problems = useMemo(() => checkImport(input), [input]);
  const built = useMemo(() => (stage === "review" ? buildImportedSheet(input) : null), [stage, input]);

  function goReview() {
    setError(null);
    if (missing.length > 0) {
      setError(`Still needed: ${missing.join(", ")}.`);
      return;
    }
    const r = buildImportedSheet(input);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setStage("review");
    window.scrollTo({ top: 0 });
  }

  async function save() {
    if (!built || !built.ok) return;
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
      const sheet = built.sheet;
      const charId = crypto.randomUUID();
      const { error: charError } = await supabase.from("characters").insert({
        id: charId,
        user_id: user.id,
        name: sheet.name,
        level: sheet.level,
        species_id: sheet.speciesId,
        class_id: sheet.classId,
        background_id: sheet.backgroundId,
        sheet: { ...sheet, id: charId },
        choices: { imported: true },
      });
      if (charError) throw new Error(charError.message);
      const finalSheet = { ...sheet, id: charId };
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
        notes: difficulty ? { ...EMPTY_NOTES, difficulty } : EMPTY_NOTES,
        current_scene: scene.currentScene,
        last_narration: scene.lastNarration,
      });
      if (campaignError) throw new Error(campaignError.message);
      if (user.is_anonymous || !user.email) setGuestNext(campaignId);
      else router.push(`/adventure/${campaignId}`);
    } catch (e) {
      setError(errText(e, "Something went wrong while saving."));
      setSaving(false);
    }
  }

  /* ------------------------------ Review ------------------------------ */
  if (stage === "review") {
    return (
      <div className="mx-auto max-w-xl px-4 pb-32 pt-6">
        {guestNext && <GuestSavePrompt onContinue={() => router.push(`/adventure/${guestNext}`)} />}
        <h1 className="text-lg font-bold text-amber-100">Check your hero</h1>
        <p className="mt-1 text-sm text-neutral-300">
          The game looked over what you typed. Anything that does not add up is listed here. Use the fix, or keep your number as it is. Both are fine.
        </p>

        {problems.length === 0 ? (
          <p className="mt-4 rounded-xl border border-emerald-700 bg-emerald-950/40 p-3 text-sm text-emerald-100">Everything adds up.</p>
        ) : (
          <ul className="mt-4 space-y-3">
            {problems.map((p) => {
              const isKept = kept.includes(p.id);
              return (
                <li
                  key={p.id}
                  className={`rounded-xl border p-3 text-sm ${
                    isKept ? "border-neutral-700 bg-neutral-900 text-neutral-400" : p.kind === "fix" ? "border-red-800 bg-red-950/30 text-red-100" : "border-amber-700 bg-amber-950/20 text-amber-100"
                  }`}
                >
                  <p>{p.message}</p>
                  {isKept ? (
                    <p className="mt-2 text-xs">Kept as you wrote it.</p>
                  ) : (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {p.fix && (
                        <button
                          type="button"
                          onClick={() => set(p.fix!.patch)}
                          className="rounded-lg bg-amber-400 px-3 py-1.5 text-sm font-bold text-neutral-950"
                        >
                          {p.fix.label}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setKept((k) => [...k, p.id])}
                        className="rounded-lg border border-neutral-500 px-3 py-1.5 text-sm font-semibold"
                      >
                        Keep mine
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {built && built.ok && built.notes.length > 0 && (
          <ul className="mt-4 space-y-1 text-xs text-neutral-400">
            {built.notes.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}

        {built && !built.ok && <p className="mt-4 text-sm text-red-300">{built.error}</p>}
        {built && built.ok && (
          <div className="mt-6">
            <SheetView sheet={built.sheet} />
          </div>
        )}
        <div className="mt-6">
          <SituationPicker value={situationId} onChange={setSituationId} />
          <DifficultyPicker value={difficulty} onChange={setDifficulty} />
        </div>
        {error && <p className="mt-3 text-sm text-red-300">{error}</p>}

        <div className="fixed inset-x-0 bottom-0 border-t border-neutral-800 bg-neutral-950/95 p-3">
          <div className="mx-auto flex max-w-xl gap-2">
            <button type="button" onClick={() => setStage("form")} className="flex-1 rounded-xl border border-neutral-600 px-4 py-3 font-semibold">
              Back to edit
            </button>
            <button
              type="button"
              disabled={saving || !built || !built.ok}
              onClick={save}
              className="flex-1 rounded-xl bg-amber-400 px-4 py-3 font-bold text-neutral-950 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Begin the adventure"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  /* ------------------------------- Form ------------------------------- */
  return (
    <div className="mx-auto max-w-xl px-4 pb-32 pt-6">
      <div className="mb-1 flex items-center justify-between">
        <h1 className="text-lg font-bold text-amber-100">Import A Hero</h1>
        <Link href="/" className="text-sm text-neutral-400 underline">
          Back
        </Link>
      </div>
      <p className="mb-4 text-sm text-neutral-300">
        Copy a hero you already have. Fill in what you know. The game works out the rest, then checks your numbers and offers corrections. Only SRD species, classes and spells can be rebuilt as rules.
      </p>

      <Section title="Who they are" open>
        <Label text="Name">
          <input className={field} value={input.name} onChange={(e) => set({ name: e.target.value })} />
        </Label>
        <div className="grid grid-cols-2 gap-3">
          <Label text="Gender">
            <select className={field} value={input.gender} onChange={(e) => set({ gender: e.target.value as ImportInput["gender"] })}>
              <option>Male</option>
              <option>Female</option>
            </select>
          </Label>
          <Label text="Alignment">
            <select className={field} value={input.alignment} onChange={(e) => set({ alignment: e.target.value })}>
              {ALIGNMENTS.map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
          </Label>
        </div>
        <Label text="Species">
          <select
            className={field}
            value={input.speciesId}
            onChange={(e) => set({ speciesId: e.target.value as SpeciesId, speciesOptionId: "" })}
          >
            {SPECIES_IDS.filter((id) => id !== "hybrid").map((id) => (
              <option key={id} value={id}>
                {SPECIES[id].name}
              </option>
            ))}
          </select>
        </Label>
        {options.length > 0 && (
          <Label text={species.optionGroup?.traitName ?? "Option"}>
            <select className={field} value={input.speciesOptionId} onChange={(e) => set({ speciesOptionId: e.target.value })}>
              <option value="">Choose one</option>
              {options.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </Label>
        )}
        <Label text="Background">
          <select className={field} value={input.backgroundId} onChange={(e) => set({ backgroundId: e.target.value as BackgroundId })}>
            {BACKGROUND_IDS.map((id) => (
              <option key={id} value={id}>
                {BACKGROUNDS[id].name}
              </option>
            ))}
          </select>
        </Label>
        <Label text="Physical description">
          <textarea className={field} rows={3} value={input.appearance} onChange={(e) => set({ appearance: e.target.value })} />
        </Label>
      </Section>

      <Section title="Class and level" open>
        <Label text="Class">
          <select className={field} value={input.classId} onChange={(e) => set({ classId: e.target.value as ClassId, subclass: "" })}>
            {CLASS_IDS.map((id) => (
              <option key={id} value={id}>
                {CLASSES[id].name}
              </option>
            ))}
          </select>
        </Label>
        <div className="grid grid-cols-2 gap-3">
          <Label text="Level (1 to 20)">
            <input className={field} inputMode="numeric" value={input.level} onChange={(e) => set({ level: e.target.value })} />
          </Label>
          <Label text="Experience points">
            <input className={field} inputMode="numeric" placeholder="Blank = start of level" value={input.xp} onChange={(e) => set({ xp: e.target.value })} />
          </Label>
        </div>
        {level >= 3 && (
          <Label text="Subclass (required from level 3)">
            <select className={field} value={input.subclass} onChange={(e) => set({ subclass: e.target.value })}>
              <option value="">Choose a subclass</option>
              {subclasses.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </Label>
        )}
        {level >= 3 && input.subclass === "" && (
          <p className="text-xs text-amber-200">Your hero is level {level}, so pick a subclass above before you continue.</p>
        )}
      </Section>

      <Section title="Ability scores" hint="The final scores on your sheet, after every bonus and level-up." open>
        <div className="grid grid-cols-3 gap-3">
          {ABILITY_KEYS.map((k: AbilityKey) => (
            <Label key={k} text={ABILITY_NAMES[k]}>
              <input className={field} inputMode="numeric" value={input.scores[k]} onChange={(e) => set({ scores: { ...input.scores, [k]: e.target.value } })} />
            </Label>
          ))}
        </div>
      </Section>

      <Section title="Numbers from your sheet" hint="All optional. Blank means the game works it out. If you fill one in, it is checked and shown exactly as you wrote it.">
        <div className="grid grid-cols-2 gap-3">
          <Label text="Max hit points">
            <input className={field} inputMode="numeric" value={input.maxHp} onChange={(e) => set({ maxHp: e.target.value })} />
          </Label>
          <Label text="Armor Class">
            <input className={field} inputMode="numeric" value={input.armorClass} onChange={(e) => set({ armorClass: e.target.value })} />
          </Label>
          <Label text="Initiative">
            <input className={field} inputMode="numeric" value={input.initiative} onChange={(e) => set({ initiative: e.target.value })} />
          </Label>
          <Label text="Proficiency bonus">
            <input className={field} inputMode="numeric" value={input.profBonus} onChange={(e) => set({ profBonus: e.target.value })} />
          </Label>
        </div>
        <p className="text-sm font-semibold text-neutral-300">Saving throw bonuses</p>
        <div className="grid grid-cols-3 gap-3">
          {ABILITY_KEYS.map((k) => (
            <Label key={k} text={k.toUpperCase()}>
              <input className={field} inputMode="numeric" value={input.saves[k]} onChange={(e) => set({ saves: { ...input.saves, [k]: e.target.value } })} />
            </Label>
          ))}
        </div>
      </Section>

      <Section title="Skills" hint="Tick the skills your hero is proficient in. If you tick none, the game picks skills that fit. The bonus box is optional and is checked against the math.">
        <ul className="space-y-2">
          {SKILL_KEYS.map((k) => (
            <li key={k} className="grid grid-cols-[1fr_auto_auto_4.5rem] items-center gap-2 text-sm">
              <span>{SKILLS[k].name}</span>
              <label className="flex items-center gap-1 text-xs text-neutral-400">
                <input type="checkbox" checked={input.skillProf[k]} onChange={(e) => set({ skillProf: { ...input.skillProf, [k]: e.target.checked } })} />
                Prof
              </label>
              <label className="flex items-center gap-1 text-xs text-neutral-400">
                <input type="checkbox" checked={input.skillExpertise[k]} onChange={(e) => set({ skillExpertise: { ...input.skillExpertise, [k]: e.target.checked } })} />
                Expert
              </label>
              <input
                className={small}
                inputMode="numeric"
                aria-label={`${SKILLS[k].name} bonus`}
                placeholder="+0"
                value={input.skillBonus[k]}
                onChange={(e) => set({ skillBonus: { ...input.skillBonus, [k]: e.target.value } })}
              />
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Items and coins" hint="One item per line. Write a number first for several (2 Torch). Add (equipped) for what is worn or held. Use SRD names such as Longsword, Chain Mail, Shield.">
        <textarea
          className={field}
          rows={7}
          placeholder={"Longsword (equipped)\nChain Mail (equipped)\nShield (equipped)\n2 Potion of Healing\nRope, 50 feet"}
          value={input.items}
          onChange={(e) => set({ items: e.target.value })}
        />
        <div className="grid grid-cols-5 gap-2">
          {(["pp", "gp", "ep", "sp", "cp"] as const).map((c) => (
            <Label key={c} text={c.toUpperCase()}>
              <input className={small} inputMode="numeric" value={input.coins[c]} onChange={(e) => set({ coins: { ...input.coins, [c]: e.target.value } })} />
            </Label>
          ))}
        </div>
      </Section>

      <Section title="Spells" hint="Spellcasters only. Cantrips and spells your hero knows or has prepared, separated by commas or new lines. Spells outside the SRD are kept as notes.">
        <textarea className={field} rows={4} value={input.spells} onChange={(e) => set({ spells: e.target.value })} />
      </Section>

      <Section title="Heroic Deeds Accomplished" hint="What your hero has already done: battles won, people saved, titles earned. The Dungeon Master weaves these into the story." open>
        <textarea
          className={field}
          rows={5}
          placeholder="Held the bridge at Harrow Ford against forty goblins. Freed the miners of Deepwell. Known in three towns as the Lantern Knight."
          value={input.deeds}
          onChange={(e) => set({ deeds: e.target.value })}
        />
      </Section>

      <Section title="Backstory" open>
        <textarea className={field} rows={6} value={input.backstory} onChange={(e) => set({ backstory: e.target.value })} />
      </Section>

      {error && <p className="mb-3 text-sm text-red-300">{error}</p>}
      <div className="fixed inset-x-0 bottom-0 border-t border-neutral-800 bg-neutral-950/95 p-3">
        <div className="mx-auto max-w-xl">
          <button type="button" onClick={goReview} className="w-full rounded-xl bg-amber-400 px-4 py-3 font-bold text-neutral-950">
            Check my hero
          </button>
        </div>
      </div>
    </div>
  );
}
