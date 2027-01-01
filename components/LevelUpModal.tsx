"use client";

import { customSubclassesFor } from "@/lib/custom-subclasses";
import { subclassFeatureList } from "@/lib/srd-subclasses";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  ABILITY_KEYS,
  ABILITY_NAMES,
  CLASS_IDS,
  CLASSES,
  abilityModifier,
  SKILLS,
  type AbilityKey,
  type ClassId,
  type SkillKey,
} from "@/lib/srd-data";
import type { Campaign, CampaignMessage } from "@/lib/campaign";
import SpellPicker from "@/components/SpellPicker";
import { miGroups, miSwapOptions, type MiList, type MiSwap } from "@/lib/magic-initiate";
import { isHybridSheet } from "@/lib/hybrid-growth";
import { SKILL_KEYS } from "@/lib/character-builder";
import { ALL_SPELLS, SPELLS_LOADED, spellsForClass } from "@/lib/srd-spells";
import {
  applyLevelUp,
  asiFeatOptions,
  epicBoonOptions,
  fightingStyleOptions,
  multiclassNeeds,
  describeClassLevels,
  fixedHp,
  getClassLevels,
  knownClassSpells,
  levelForXp,
  levelUpSpellNeeds,
  multiclassCheck,
  planLevelUp,
  type LevelUpChoice,
} from "@/lib/leveling";
import { errText } from "@/lib/error-text";

interface Props {
  campaign: Campaign;
  onClose: () => void;
  onDone: (update: { campaign: Campaign; message: CampaignMessage | null }) => void;
  /** When set, `campaign.character_sheet` is this companion's sheet and the result is saved to them. */
  companionId?: string;
}

interface ReqLine {
  text: string;
  met: boolean;
}

/** Lists every 13+ requirement for taking a level in `target`, each marked met or not. */
function requirementLines(
  scores: Record<AbilityKey, number>,
  held: ClassId[],
  target: ClassId,
): ReqLine[] {
  const lines: ReqLine[] = [];
  for (const classId of [...held, target]) {
    const name = CLASSES[classId].name;
    const abilities = CLASSES[classId].primaryAbilities;
    if (classId === "fighter" && abilities.length > 1) {
      lines.push({
        text: `${name}: ${abilities.map((a) => ABILITY_NAMES[a]).join(" or ")} 13+ (you have ${abilities
          .map((a) => scores[a])
          .join(" / ")})`,
        met: abilities.some((a) => scores[a] >= 13),
      });
    } else {
      for (const a of abilities) {
        lines.push({
          text: `${name}: ${ABILITY_NAMES[a]} 13+ (you have ${scores[a]})`,
          met: scores[a] >= 13,
        });
      }
    }
  }
  return lines;
}

const sign = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

function Chip({
  selected,
  disabled,
  onClick,
  children,
}: {
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`rounded-full border px-3 py-2 text-sm transition disabled:cursor-not-allowed disabled:opacity-40 ${
        selected
          ? "border-amber-400 bg-amber-400/20 text-amber-100"
          : "border-neutral-700 bg-neutral-900 text-neutral-200 hover:border-neutral-500"
      }`}
    >
      {children}
    </button>
  );
}

export default function LevelUpModal({ campaign, onClose, onDone, companionId }: Props) {
  const sheet = campaign.character_sheet;
  const scores = {} as Record<AbilityKey, number>;
  for (const k of ABILITY_KEYS) scores[k] = sheet.abilities[k].score;

  const levels = getClassLevels(sheet);
  const held = levels.map((l) => l.classId);
  const conMod = abilityModifier(scores.con);
  const reachedLevel = levelForXp(sheet.xp);

  const [stage, setStage] = useState<"class" | "details">("class");
  const [showMulticlass, setShowMulticlass] = useState(false);
  const [classId, setClassId] = useState<ClassId | null>(null);
  const [hpMethod, setHpMethod] = useState<"fixed" | "roll">("fixed");
  const [asiMode, setAsiMode] = useState<"2" | "1-1">("2");
  const [asiA, setAsiA] = useState<AbilityKey | null>(null);
  const [asiB, setAsiB] = useState<AbilityKey | null>(null);
  const [newCantrips, setNewCantrips] = useState<string[]>([]);
  const [newSpells, setNewSpells] = useState<string[]>([]);
  const [newPrepared, setNewPrepared] = useState<string[]>([]);
  const [mcSkill, setMcSkill] = useState<SkillKey | null>(null);
  const [mcInstrument, setMcInstrument] = useState<string | null>(null);
  const [mcTool, setMcTool] = useState<string | null>(null);
  const [asiKind, setAsiKind] = useState<"score" | "feat" | "trait">("score");
  const [featName, setFeatName] = useState<string | null>(null);
  const [featAbility, setFeatAbility] = useState<AbilityKey | null>(null);
  const [featSkills, setFeatSkills] = useState<SkillKey[]>([]);
  const [subclassName, setSubclassName] = useState<string | null>(null);
  const [styleName, setStyleName] = useState<string | null>(null);
  const [styleCantrips, setStyleCantrips] = useState<string[]>([]);
  const [boonName, setBoonName] = useState<string | null>(null);
  const [boonAbility, setBoonAbility] = useState<AbilityKey | null>(null);
  const [miPicks, setMiPicks] = useState<Record<string, { out: string | null; in: string | null }>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Multiclass options, split by whether the SRD prerequisites are met
  const others = CLASS_IDS.filter((id) => !held.includes(id));
  const eligible = others.filter((id) => multiclassCheck(scores, held, id).eligible);
  const locked = others.filter((id) => !multiclassCheck(scores, held, id).eligible);

  function choose(id: ClassId) {
    setClassId(id);
    setAsiA(null);
    setAsiB(null);
    setNewCantrips([]);
    setNewSpells([]);
    setNewPrepared([]);
    setMcSkill(null);
    setMcInstrument(null);
    setMcTool(null);
    setAsiKind("score");
    setFeatName(null);
    setFeatAbility(null);
    setFeatSkills([]);
    setSubclassName(null);
    setStyleName(null);
    setStyleCantrips([]);
    setBoonName(null);
    setBoonAbility(null);
    setMiPicks({});
    setError(null);
    setStage("details");
  }

  const plan = classId ? planLevelUp(sheet, classId) : null;
  const cls = classId ? CLASSES[classId] : null;
  const mc = classId && plan?.isNewClass ? multiclassNeeds(sheet, classId) : null;

  // Spells for a spellcasting class
  const needs = classId && cls && cls.caster !== "none" && SPELLS_LOADED ? levelUpSpellNeeds(sheet, classId) : null;
  const knownEntries = classId ? knownClassSpells(sheet, classId) : [];
  const knownNames = knownEntries.map((sp) => sp.name.toLowerCase());
  const cantripOptions =
    classId && needs ? spellsForClass(classId, 0, 0).filter((sp) => !knownNames.includes(sp.name.toLowerCase())) : [];
  const spellOptions =
    classId && needs
      ? spellsForClass(classId, 1, needs.maxSpellLevel).filter((sp) => !knownNames.includes(sp.name.toLowerCase()))
      : [];
  const preparableNames = [
    ...knownEntries.filter((sp) => sp.level > 0 && !sp.prepared).map((sp) => sp.name),
    ...newSpells,
  ];
  const preparedOptions = ALL_SPELLS.filter((sp) => preparableNames.includes(sp.name));

  // Magic Initiate Spell Change: one optional swap per Magic Initiate feat the character has
  const miSets = SPELLS_LOADED ? miGroups(sheet) : [];
  function miValid(): boolean {
    return miSets.every((g) => {
      const p = miPicks[g.list];
      if (!p) return true;
      return (p.out === null) === (p.in === null);
    });
  }

  function spellsValid(): boolean {
    if (!needs) return true;
    return (
      newCantrips.length === needs.cantrips &&
      newSpells.length === needs.spells &&
      newPrepared.length === needs.prepared
    );
  }

  function multiclassValid(): boolean {
    if (!mc) return true;
    if (mc.skillOptions && !mcSkill) return false;
    if (mc.instrumentOptions && !mcInstrument) return false;
    if (mc.toolReplacement && !mcTool) return false;
    return true;
  }

  const asiFeats = plan?.needsAsi ? asiFeatOptions(sheet) : [];
  const styleOptions = classId && plan?.fightingStyle ? fightingStyleOptions(sheet, classId) : [];
  const pickedStyle = styleOptions.find((o) => o.name === styleName);
  const styleCantripOptions =
    pickedStyle?.warrior && pickedStyle.list
      ? spellsForClass(pickedStyle.list, 0, 0).filter(
          (sp) => !(sheet.spellcasting?.spells ?? []).some((k) => k.name.toLowerCase() === sp.name.toLowerCase()),
        )
      : [];
  const boons = plan?.epicBoon ? epicBoonOptions(sheet) : [];
  const pickedBoon = boons.find((b) => b.name === boonName);

  function featValid(): boolean {
    if (!plan?.needsAsi || asiKind !== "feat") return true;
    if (!featName) return false;
    if (featName === "Grappler") return featAbility === "str" || featAbility === "dex";
    if (featName === "Skilled") return featSkills.length === 3;
    return true;
  }

  const customSubs = classId && plan?.subclassGained ? customSubclassesFor(classId) : [];
  function subclassValid(): boolean {
    if (!plan?.subclassGained || customSubs.length === 0) return true;
    return !!subclassName;
  }

  function styleValid(): boolean {
    if (!plan?.fightingStyle) return true;
    if (!pickedStyle) return false;
    return !pickedStyle.warrior || styleCantrips.length === 2;
  }

  function boonValid(): boolean {
    if (!plan?.epicBoon) return true;
    return !!pickedBoon && !!boonAbility && pickedBoon.abilities.includes(boonAbility) && scores[boonAbility] < 30;
  }

  function asiValid(): boolean {
    if (!plan?.needsAsi) return true;
    if (asiKind === "feat") return featValid();
    if (asiKind === "trait") return true;
    if (asiMode === "2") return asiA !== null && scores[asiA] + 2 <= 20;
    return (
      asiA !== null &&
      asiB !== null &&
      asiA !== asiB &&
      scores[asiA] + 1 <= 20 &&
      scores[asiB] + 1 <= 20
    );
  }

  async function confirm() {
    if (!classId || !cls || !plan) return;
    setSaving(true);
    setError(null);
    try {
      const choice: LevelUpChoice = { classId, hpMethod };
      if (hpMethod === "roll") {
        const buffer = new Uint32Array(1);
        crypto.getRandomValues(buffer);
        choice.rolled = (buffer[0] % cls.hitDie) + 1;
      }
      if (plan.needsAsi && asiKind === "trait") {
        choice.asiTrait = true;
      } else if (plan.needsAsi && asiKind === "feat" && featName) {
        choice.asiFeat = {
          name: featName,
          ...(featAbility ? { ability: featAbility } : {}),
          ...(featName === "Skilled" ? { skills: featSkills } : {}),
        };
      } else if (plan.needsAsi && asiA) {
        choice.asi = asiMode === "2" ? { [asiA]: 2 } : { [asiA]: 1, ...(asiB ? { [asiB]: 1 } : {}) };
      }

      if (plan.subclassGained) choice.subclass = subclassName ?? cls.srdSubclass;
      if (plan.fightingStyle && styleName) {
        choice.fightingStyle = { name: styleName, ...(pickedStyle?.warrior ? { cantrips: styleCantrips } : {}) };
      }
      if (plan.epicBoon && boonName && boonAbility) choice.epicBoon = { name: boonName, ability: boonAbility };

      if (mc) {
        choice.multiclass = {
          ...(mcSkill ? { skill: mcSkill } : {}),
          ...(mcInstrument ? { instrument: mcInstrument } : {}),
          ...(mcTool ? { tool: mcTool } : {}),
        };
      }

      const miSwaps: MiSwap[] = [];
      for (const g of miSets) {
        const p = miPicks[g.list];
        if (p?.out && p.in) miSwaps.push({ list: g.list as MiList, out: p.out, in: p.in });
      }
      if (miSwaps.length > 0) choice.miSwaps = miSwaps;

      if (needs) choice.spells = { cantrips: newCantrips, spells: newSpells, prepared: newPrepared };

      const { sheet: newSheet, summary } = applyLevelUp(sheet, choice);

      const baseNotes = {
        ...campaign.notes,
        events: [
          ...(campaign.notes.events ?? []),
          {
            title: companionId ? `${newSheet.name} reached level ${newSheet.level}` : `Reached level ${newSheet.level}`,
            details: describeClassLevels(getClassLevels(newSheet)),
          },
        ].slice(-200),
      };
      const notes = companionId
        ? {
            ...baseNotes,
            companions: (campaign.notes.companions ?? []).map((c) =>
              c.id === companionId ? { ...c, sheet: newSheet } : c,
            ),
          }
        : baseNotes;

      const supabase = createClient();
      const { data: updated, error: updateError } = await supabase
        .from("campaigns")
        .update(
          companionId
            ? { notes, updated_at: new Date().toISOString() }
            : { character_sheet: newSheet, notes, updated_at: new Date().toISOString() },
        )
        .eq("id", campaign.id)
        .select("*")
        .single();
      if (updateError || !updated) throw new Error(updateError?.message ?? "Could not save your level up.");

      // A short announcement in the story, so the Dungeon Master also sees it
      const { data: message } = await supabase
        .from("campaign_messages")
        .insert({
          campaign_id: campaign.id,
          role: "dm",
          content: companionId ? `${newSheet.name} levels up! ${summary.join(" ")}` : `Level up! ${summary.join(" ")}`,
          rolls: [],
        })
        .select("*")
        .single();

      onDone({ campaign: updated as Campaign, message: (message as CampaignMessage | null) ?? null });
    } catch (e) {
      setError(errText(e, "Something went wrong."));
      setSaving(false);
    }
  }

  /* ---------------------------------------------------------------- */

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-2 text-neutral-100">
      <div className="max-h-[94dvh] w-full max-w-xl overflow-y-auto rounded-2xl border-2 border-amber-400 bg-neutral-950 px-4 pb-8 pt-4 shadow-2xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-amber-100">{companionId ? `Level Up: ${sheet.name}` : "Level Up"}</h2>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-lg border border-neutral-600 px-3 py-1 text-sm disabled:opacity-40"
          >
            Cancel
          </button>
        </div>

        <div className="mb-4 rounded-xl border border-amber-400/40 bg-neutral-900 p-4 text-sm">
          <div className="font-semibold text-amber-100">
            Level {sheet.level} → {sheet.level + 1}
          </div>
          <div className="mt-1 text-neutral-300">
            Current classes: {describeClassLevels(levels)}. You have {sheet.xp} XP, enough for level {reachedLevel}.
          </div>
        </div>

        {stage === "class" && (
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200">
              Level up in your current class
            </h3>
            <div className="mb-6 grid gap-3">
              {levels.map((l) => (
                <button
                  key={l.classId}
                  type="button"
                  onClick={() => choose(l.classId)}
                  className="rounded-xl border border-neutral-700 bg-neutral-900 p-4 text-left hover:border-amber-400"
                >
                  <div className="font-semibold">
                    {CLASSES[l.classId].name} {l.level} → {l.level + 1}
                  </div>
                  <p className="mt-1 text-xs text-neutral-400">
                    Hit Point Die: d{CLASSES[l.classId].hitDie} / {CLASSES[l.classId].description}
                  </p>
                </button>
              ))}
            </div>

            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200">Or multiclass</h3>
            {!showMulticlass ? (
              <button
                type="button"
                onClick={() => setShowMulticlass(true)}
                className="w-full rounded-xl border border-neutral-700 bg-neutral-900 p-4 text-left hover:border-amber-400"
              >
                <div className="font-semibold">Gain a level in a new class</div>
                <p className="mt-1 text-xs text-neutral-400">
                  Mix in another class. You need a score of 13 or higher in the primary ability of the new class
                  and of each class you already have.
                </p>
              </button>
            ) : (
              <div>
                <p className="mb-3 text-xs text-neutral-400">
                  SRD rule: to take a level in a new class, you need a score of at least 13 in the primary
                  ability of the new class and of your current classes.
                </p>

                {eligible.length > 0 ? (
                  <div className="mb-6 grid gap-3">
                    {eligible.map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => choose(id)}
                        className="rounded-xl border border-neutral-600 bg-neutral-900 p-4 text-left hover:border-amber-400"
                      >
                        <div className="font-semibold">{CLASSES[id].name}</div>
                        <p className="mt-1 text-xs text-neutral-300">
                          Hit Point Die: d{CLASSES[id].hitDie} / Primary Ability: {CLASSES[id].primaryAbilityNote}
                        </p>
                        <p className="mt-1 text-xs text-neutral-400">{CLASSES[id].description}</p>
                        <p className="mt-2 text-xs text-emerald-400">Prerequisites met</p>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="mb-6 rounded-xl border border-neutral-800 bg-neutral-900 p-3 text-sm text-neutral-400">
                    You don&apos;t meet the prerequisites for any other class yet.
                  </p>
                )}

                {locked.length > 0 && (
                  <>
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-neutral-500">
                      Prerequisites not met
                    </h4>
                    <div className="grid gap-3">
                      {locked.map((id) => (
                        <div
                          key={id}
                          aria-disabled="true"
                          className="rounded-xl border border-neutral-800 bg-neutral-900/50 p-4"
                        >
                          <div className="font-semibold text-neutral-500">{CLASSES[id].name}</div>
                          <p className="mt-1 text-xs text-neutral-600">
                            Hit Point Die: d{CLASSES[id].hitDie} / Primary Ability: {CLASSES[id].primaryAbilityNote}
                          </p>
                          <ul className="mt-2 space-y-1 text-xs">
                            {requirementLines(scores, held, id).map((r) => (
                              <li
                                key={r.text}
                                className={
                                  r.met
                                    ? "text-neutral-600"
                                    : "rounded bg-red-500/15 px-2 py-1 font-semibold text-red-400"
                                }
                              >
                                {r.met ? "✓ " : "✗ "}
                                {r.text}
                              </li>
                            ))}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {stage === "details" && cls && plan && (
          <div>
            <div className="mb-4 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
              <div className="font-semibold text-amber-100">
                {plan.isNewClass
                  ? `New class: ${cls.name} (level 1)`
                  : `${cls.name} level ${plan.newClassLevel}`}
              </div>
              {plan.isNewClass && (
                <p className="mt-1 text-xs text-neutral-400">
                  When you gain your first level in a new class, you gain only some of its starting proficiencies.
                  Your Hit Points for this level use the normal level-up amount, not the level 1 amount.
                </p>
              )}
              {plan.subclassGained && (
                <p className="mt-2 text-xs text-neutral-300">
                  {customSubs.length > 0
                    ? "At this level you gain a subclass. Choose it below."
                    : `At this level you gain a subclass: ${cls.srdSubclass} (the SRD's subclass for this class).`}
                </p>
              )}
              {plan.epicBoon && (
                <p className="mt-2 text-xs text-neutral-300">
                  At this level you gain an Epic Boon feat. Choose it below.
                </p>
              )}
              {plan.fightingStyle && (
                <p className="mt-2 text-xs text-neutral-300">
                  At this level you gain a Fighting Style. Choose it below.
                </p>
              )}
            </div>

            {mc && (
              <div className="mb-4 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200">
                  New proficiencies from {cls.name}
                </h3>
                {mc.automatic.length > 0 && (
                  <p className="mb-2 text-sm text-neutral-300">You gain: {mc.automatic.join(", ")}.</p>
                )}
                {mc.automatic.length === 0 && !mc.skillOptions && !mc.instrumentOptions && !mc.toolReplacement && (
                  <p className="text-sm text-neutral-300">This class gives no new proficiencies when you multiclass into it.</p>
                )}

                {mc.skillOptions && (
                  <div className="mb-3">
                    <div className="mb-1 text-xs text-neutral-400">
                      Choose one skill proficiency (skills you already have are not offered)
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {mc.skillOptions.map((k) => (
                        <Chip key={k} selected={mcSkill === k} onClick={() => setMcSkill(mcSkill === k ? null : k)}>
                          {SKILLS[k].name}
                        </Chip>
                      ))}
                    </div>
                  </div>
                )}

                {mc.instrumentOptions && (
                  <div className="mb-3">
                    <div className="mb-1 text-xs text-neutral-400">Choose one musical instrument</div>
                    <div className="flex flex-wrap gap-2">
                      {mc.instrumentOptions.map((i) => (
                        <Chip
                          key={i}
                          selected={mcInstrument === i}
                          onClick={() => setMcInstrument(mcInstrument === i ? null : i)}
                        >
                          {i}
                        </Chip>
                      ))}
                    </div>
                  </div>
                )}

                {mc.toolReplacement && (
                  <div>
                    <div className="mb-1 text-xs text-neutral-400">
                      You already have {mc.toolReplacement.granted}, so choose a different tool instead
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {mc.toolReplacement.options.map((t) => (
                        <Chip key={t} selected={mcTool === t} onClick={() => setMcTool(mcTool === t ? null : t)}>
                          {t}
                        </Chip>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200">Hit Points</h3>
            <div className="mb-4 flex flex-wrap gap-2">
              <Chip selected={hpMethod === "fixed"} onClick={() => setHpMethod("fixed")}>
                Fixed: {fixedHp(cls.hitDie)} {sign(conMod)} Con = +{Math.max(1, fixedHp(cls.hitDie) + conMod)}
              </Chip>
              <Chip selected={hpMethod === "roll"} onClick={() => setHpMethod("roll")}>
                Roll 1d{cls.hitDie} {sign(conMod)} Con
              </Chip>
            </div>

            {plan.subclassGained && customSubs.length > 0 && (
              <div className="mb-4">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200">Subclass</h3>
                <p className="mb-2 text-xs text-neutral-400">Tap a subclass to choose it.</p>
                <div className="grid gap-2">
                  {[
                    { name: cls.srdSubclass, description: "The SRD subclass for this class.", features: [] as { name: string; level: number }[] },
                    ...customSubs,
                  ].map((o) => (
                    <button
                      key={o.name}
                      type="button"
                      onClick={() => setSubclassName(o.name)}
                      className={`rounded-xl border p-3 text-left ${
                        subclassName === o.name
                          ? "border-amber-400 bg-amber-400/10"
                          : "border-neutral-700 bg-neutral-900 hover:border-neutral-500"
                      }`}
                    >
                      <div className="font-semibold">{o.name}</div>
                      <p className="mt-1 text-xs text-neutral-300">{o.description}</p>
                      {subclassName === o.name ? (
                        <ul className="mt-2 space-y-2 border-t border-amber-400/30 pt-2 text-xs text-neutral-300">
                          {subclassFeatureList(o.name).length === 0 && (
                            <li className="text-neutral-500">The SRD&apos;s features for this subclass are added to your sheet when you level up.</li>
                          )}
                          {subclassFeatureList(o.name).map((f) => (
                            <li key={`${f.level}-${f.name}`}>
                              <span className="font-medium text-amber-100">
                                Level {f.level}: {f.name}
                              </span>
                              . {f.description}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        o.features.length > 0 && (
                          <p className="mt-1 text-xs text-neutral-500">
                            {o.features.map((f) => `${f.name} (${f.level})`).join(", ")}
                          </p>
                        )
                      )}
                    </button>
                  ))}
                </div>
                <p className="mt-3 text-xs italic text-neutral-500">
                  PocketQuest uses only the free-to-use SRD 5.2.1 rules. Subclasses from other D&amp;D books are
                  protected and not free to use, so we can&apos;t include them. To keep the feel of the classic
                  options, we created our own original subclasses.
                </p>
              </div>
            )}

            {plan.fightingStyle && (
              <div className="mb-4">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200">Fighting Style</h3>
                <p className="mb-2 text-xs text-neutral-400">
                  Styles you already have are not offered. Tap a style to choose it, tap again to unchoose.
                </p>
                <div className="grid gap-2">
                  {styleOptions.map((o) => (
                    <button
                      key={o.name}
                      type="button"
                      onClick={() => {
                        setStyleName(styleName === o.name ? null : o.name);
                        setStyleCantrips([]);
                      }}
                      className={`rounded-xl border p-3 text-left ${
                        styleName === o.name
                          ? "border-amber-400 bg-amber-400/10"
                          : "border-neutral-700 bg-neutral-900 hover:border-neutral-500"
                      }`}
                    >
                      <div className="font-semibold">{o.name}</div>
                      <p className="mt-1 text-xs text-neutral-300">{o.description}</p>
                    </button>
                  ))}
                </div>
                {pickedStyle?.warrior && (
                  <div className="mt-3">
                    <div className="mb-1 text-xs text-neutral-400">
                      Choose two {pickedStyle.list === "cleric" ? "Cleric" : "Druid"} cantrips ({styleCantrips.length}{" "}
                      of 2)
                    </div>
                    <SpellPicker
                      options={styleCantripOptions}
                      selected={styleCantrips}
                      max={2}
                      onChange={setStyleCantrips}
                    />
                  </div>
                )}
              </div>
            )}

            {plan.epicBoon && (
              <div className="mb-4">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200">Epic Boon</h3>
                <div className="grid gap-2">
                  {boons.map((b) => (
                    <button
                      key={b.name}
                      type="button"
                      disabled={!b.available}
                      onClick={() => {
                        setBoonName(boonName === b.name ? null : b.name);
                        setBoonAbility(null);
                      }}
                      className={`rounded-xl border p-3 text-left disabled:cursor-not-allowed disabled:opacity-40 ${
                        boonName === b.name
                          ? "border-amber-400 bg-amber-400/10"
                          : "border-neutral-700 bg-neutral-900 hover:border-neutral-500"
                      }`}
                    >
                      <div className="font-semibold">{b.name}</div>
                      <p className="mt-1 text-xs text-neutral-300">{b.description}</p>
                      {!b.available && <p className="mt-1 text-xs text-red-400">Needs the Spellcasting feature</p>}
                    </button>
                  ))}
                </div>
                {pickedBoon && (
                  <div className="mt-3">
                    <div className="mb-1 text-xs text-neutral-400">Raise which ability by 1 (maximum 30)?</div>
                    <div className="flex flex-wrap gap-2">
                      {pickedBoon.abilities.map((k) => (
                        <Chip
                          key={k}
                          selected={boonAbility === k}
                          disabled={scores[k] >= 30}
                          onClick={() => setBoonAbility(k)}
                        >
                          {ABILITY_NAMES[k]} {scores[k]} → {Math.min(30, scores[k] + 1)}
                        </Chip>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {plan.needsAsi && (
              <div className="mb-4">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200">
                  Ability Score Improvement, a feat{isHybridSheet(sheet) && !companionId ? ", or a Monster Hybrid trait" : ""}
                </h3>
                <div className="mb-3 flex flex-wrap gap-2">
                  <Chip selected={asiKind === "score"} onClick={() => setAsiKind("score")}>
                    Increase ability scores
                  </Chip>
                  <Chip selected={asiKind === "feat"} onClick={() => setAsiKind("feat")}>
                    Take a feat instead
                  </Chip>
                  {isHybridSheet(sheet) && !companionId && (
                    <Chip selected={asiKind === "trait"} onClick={() => setAsiKind("trait")}>
                      Take a Monster Hybrid trait
                    </Chip>
                  )}
                </div>

                {asiKind === "trait" && (
                  <p className="mb-3 rounded-xl border border-amber-400/40 bg-amber-400/5 p-3 text-xs text-neutral-200">
                    Instead of an ability score increase or a feat, you earn 1 Trait Point. When this level up is saved you can
                    spend it on a new trait right away, or save it: stronger traits cost 2 or 3 points.
                  </p>
                )}

                {asiKind === "feat" && (
                  <div className="mb-3">
                    <p className="mb-2 text-xs text-neutral-400">
                      Tap a feat to choose it, tap again to unchoose. Feats you already have are greyed out.
                    </p>
                    <div className="grid gap-2">
                      {asiFeats.map((f) => (
                        <button
                          key={f.name}
                          type="button"
                          disabled={!f.available}
                          onClick={() => {
                            setFeatName(featName === f.name ? null : f.name);
                            setFeatAbility(null);
                            setFeatSkills([]);
                          }}
                          className={`rounded-xl border p-3 text-left disabled:cursor-not-allowed disabled:opacity-40 ${
                            featName === f.name
                              ? "border-amber-400 bg-amber-400/10"
                              : "border-neutral-700 bg-neutral-900 hover:border-neutral-500"
                          }`}
                        >
                          <div className="font-semibold">{f.name}</div>
                          <p className="mt-1 text-xs text-neutral-300">{f.description}</p>
                          {!f.available && f.reason && <p className="mt-1 text-xs text-red-400">{f.reason}</p>}
                        </button>
                      ))}
                    </div>
                    <p className="mt-2 text-xs text-neutral-500">
                      Magic Initiate is not offered here yet, because its spell choices are still to come.
                    </p>

                    {featName === "Grappler" && (
                      <div className="mt-3">
                        <div className="mb-1 text-xs text-neutral-400">Raise which score by 1?</div>
                        <div className="flex flex-wrap gap-2">
                          {(["str", "dex"] as AbilityKey[]).map((k) => (
                            <Chip
                              key={k}
                              selected={featAbility === k}
                              disabled={scores[k] >= 20}
                              onClick={() => setFeatAbility(k)}
                            >
                              {ABILITY_NAMES[k]} {scores[k]} → {Math.min(20, scores[k] + 1)}
                            </Chip>
                          ))}
                        </div>
                      </div>
                    )}

                    {featName === "Skilled" && (
                      <div className="mt-3">
                        <div className="mb-1 text-xs text-neutral-400">
                          Choose three skills you are not proficient in ({featSkills.length} of 3)
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {SKILL_KEYS.filter((k) => !sheet.skills[k].proficient).map((k) => {
                            const picked = featSkills.includes(k);
                            return (
                              <Chip
                                key={k}
                                selected={picked}
                                disabled={!picked && featSkills.length >= 3}
                                onClick={() =>
                                  setFeatSkills(picked ? featSkills.filter((x) => x !== k) : [...featSkills, k])
                                }
                              >
                                {SKILLS[k].name}
                              </Chip>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {asiKind === "score" && (<>
                <div className="mb-3 flex flex-wrap gap-2">
                  <Chip
                    selected={asiMode === "2"}
                    onClick={() => {
                      setAsiMode("2");
                      setAsiB(null);
                    }}
                  >
                    +2 to one score
                  </Chip>
                  <Chip selected={asiMode === "1-1"} onClick={() => setAsiMode("1-1")}>
                    +1 to two scores
                  </Chip>
                </div>

                <div className="mb-1 text-xs text-neutral-400">
                  {asiMode === "2" ? "Raise this score by 2" : "Raise this score by 1"}
                </div>
                <div className="mb-3 flex flex-wrap gap-2">
                  {ABILITY_KEYS.map((k) => (
                    <Chip
                      key={k}
                      selected={asiA === k}
                      disabled={scores[k] + (asiMode === "2" ? 2 : 1) > 20 || asiB === k}
                      onClick={() => setAsiA(k)}
                    >
                      {ABILITY_NAMES[k]} {scores[k]} → {scores[k] + (asiMode === "2" ? 2 : 1)}
                    </Chip>
                  ))}
                </div>

                {asiMode === "1-1" && (
                  <>
                    <div className="mb-1 text-xs text-neutral-400">And a different score by 1</div>
                    <div className="flex flex-wrap gap-2">
                      {ABILITY_KEYS.map((k) => (
                        <Chip
                          key={k}
                          selected={asiB === k}
                          disabled={scores[k] + 1 > 20 || asiA === k}
                          onClick={() => setAsiB(k)}
                        >
                          {ABILITY_NAMES[k]} {scores[k]} → {scores[k] + 1}
                        </Chip>
                      ))}
                    </div>
                  </>
                )}
                </>)}
              </div>
            )}

            {needs && needs.cantrips > 0 && (
              <div className="mb-4">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200">
                  New cantrips ({newCantrips.length} of {needs.cantrips})
                </h3>
                <SpellPicker
                  options={cantripOptions}
                  selected={newCantrips}
                  max={needs.cantrips}
                  onChange={setNewCantrips}
                />
              </div>
            )}

            {needs && needs.spells > 0 && (
              <div className="mb-4">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200">
                  {needs.isWizard ? "New spellbook spells" : "New prepared spells"} ({newSpells.length} of{" "}
                  {needs.spells})
                </h3>
                <p className="mb-2 text-xs text-neutral-400">
                  Spells up to level {needs.maxSpellLevel} are available.
                </p>
                <SpellPicker
                  options={spellOptions}
                  selected={newSpells}
                  max={needs.spells}
                  onChange={(names) => {
                    setNewSpells(names);
                    setNewPrepared((p) => p.filter((n) => names.includes(n) || knownEntries.some((k) => k.name === n)));
                  }}
                />
              </div>
            )}

            {needs && needs.isWizard && needs.prepared > 0 && (
              <div className="mb-4">
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200">
                  Prepare more spells ({newPrepared.length} of {needs.prepared})
                </h3>
                <SpellPicker
                  options={preparedOptions}
                  selected={newPrepared}
                  max={needs.prepared}
                  onChange={setNewPrepared}
                />
              </div>
            )}

            {miSets.map((g) => {
              const p = miPicks[g.list] ?? { out: null, in: null };
              const current = [...g.cantrips, ...(g.spell ? [g.spell] : [])];
              const options = p.out ? miSwapOptions(sheet, g.list, p.out) : [];
              return (
                <div key={g.list} className="mb-4">
                  <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200">
                    Magic Initiate ({g.list}): change a spell (optional)
                  </h3>
                  <p className="mb-2 text-xs text-neutral-400">
                    Whenever you gain a level, you can replace one of this feat&apos;s spells with a different spell of the same
                    level from the {g.list} list. Tap the spell to replace, then tap its replacement. Skip this to keep your spells.
                  </p>
                  <div className="mb-2 flex flex-wrap gap-2">
                    {current.map((name) => (
                      <Chip
                        key={name}
                        selected={p.out === name}
                        onClick={() =>
                          setMiPicks((m) => ({ ...m, [g.list]: p.out === name ? { out: null, in: null } : { out: name, in: null } }))
                        }
                      >
                        {name}
                      </Chip>
                    ))}
                  </div>
                  {p.out && (
                    <SpellPicker
                      options={options}
                      selected={p.in ? [p.in] : []}
                      max={1}
                      onChange={(names) => setMiPicks((m) => ({ ...m, [g.list]: { out: p.out, in: names[0] ?? null } }))}
                    />
                  )}
                </div>
              );
            })}

            <p className="mb-4 text-xs text-neutral-500">
              New class features come from the SRD class table. Detailed feature entries are coming in a later update;
              the Dungeon Master applies them in play for now.
            </p>

            {error && (
              <p className="mb-4 rounded-xl border border-red-500/50 bg-red-500/10 p-3 text-sm text-red-200">
                {error}
              </p>
            )}

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setStage("class")}
                disabled={saving}
                className="w-1/3 rounded-xl border border-neutral-600 p-3 font-semibold disabled:opacity-40"
              >
                Back
              </button>
              <button
                type="button"
                onClick={confirm}
                disabled={saving || !asiValid() || !spellsValid() || !multiclassValid() || !styleValid() || !boonValid() || !subclassValid() || !miValid()}
                className="w-2/3 rounded-xl bg-amber-400 p-3 font-bold text-neutral-950 disabled:opacity-40"
              >
                {saving ? "Leveling up..." : `Level up to ${plan.newTotalLevel}`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
