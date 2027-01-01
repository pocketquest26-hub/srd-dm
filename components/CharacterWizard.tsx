"use client";

import { speciesLookSuggestion, combineLook } from "@/lib/species-look";
import ClassJourney from "@/components/ClassJourney";
import { describeGear, gearOptions } from "@/lib/class-gear";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import SheetView from "@/components/SheetView";
import SpellPicker from "@/components/SpellPicker";
import MagicInitiateChooser from "@/components/MagicInitiateChooser";
import { ALL_SPELLS, findSpell, spellsForClass } from "@/lib/srd-spells";
import { spellPlan } from "@/lib/spellcasting";
import { FIGHTING_STYLES } from "@/lib/feats";
import { buildOpeningScene, EMPTY_NOTES, situationFor } from "@/lib/campaign";
import SituationPicker from "@/components/SituationPicker";
import DifficultyPicker from "@/components/DifficultyPicker";
import { createClient } from "@/lib/supabase/client";
import GuestSavePrompt from "@/components/GuestSavePrompt";
import {
  ABILITY_KEYS,
  ABILITY_NAMES,
  BACKGROUND_IDS,
  BACKGROUNDS,
  CLASS_IDS,
  CLASSES,
  ORIGIN_FEATS,
  POINT_BUY,
  SKILLS,
  SPECIES,
  CLASSIC_SPECIES_IDS,
  abilityModifier,
  pointBuyCost,
  pointBuyTotal,
  type AbilityKey,
  type SkillKey,
} from "@/lib/srd-data";
import {
  HYBRID_BUDGET,
  HYBRID_CATEGORY_LABELS,
  HYBRID_TRAITS,
  hybridBlockReason,
  hasMutantLook,
  hybridCost,
  hybridLookSuggestion,
  hybridProblems,
  removeHybridTrait,
  SIZE_SCALING_TEXT,
  upgradeBlockReason,
  upgradeId,
  type HybridCategory,
  type HybridTrait,
} from "@/lib/hybrid-traits";
import {
  ALIGNMENTS,
  ALIGNMENT_UNDECIDED,
  CLASS_EXTRA,
  GAMING_SETS,
  SKILLED_TOOLS,
  SKILL_KEYS,
  baseProficientSkills,
  buildCharacterSheet,
  featConflict,
  featDescription,
  finalScores,
  initialState,
  isStepValid,
  miNeeds,
  EMPTY_MI,
  overlappingSkills,
  sanitize,
  stepsFor,
  type StepId,
  type WizardState,
} from "@/lib/character-builder";
import { errText } from "@/lib/error-text";

/* ------------------------------------------------------------------ */
/* Small UI pieces                                                     */
/* ------------------------------------------------------------------ */

type Patch = (p: Partial<WizardState>) => void;
interface StepProps {
  state: WizardState;
  patch: Patch;
}

const ATTRIBUTION =
  'This work includes material taken from the System Reference Document 5.2.1 ("SRD 5.2.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License, available at https://creativecommons.org/licenses/by/4.0/legalcode.';

const ABILITY_ABBR: Record<AbilityKey, string> = {
  str: "Str",
  dex: "Dex",
  con: "Con",
  int: "Int",
  wis: "Wis",
  cha: "Cha",
};

const fmt = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

/** Skill name with its ability, for example "Acrobatics (Dex)". */
const skillLabel = (k: SkillKey) => `${SKILLS[k].name} (${ABILITY_ABBR[SKILLS[k].ability]})`;

function Bubble({ children }: { children: ReactNode }) {
  return (
    <div className="mb-4 rounded-2xl rounded-tl-sm bg-neutral-800 p-4 text-sm leading-relaxed text-neutral-100">
      {children}
    </div>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-4 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200">{title}</h3>
      {children}
    </section>
  );
}

function Choice({
  selected,
  disabled,
  onClick,
  children,
}: {
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`w-full rounded-xl border p-4 text-left transition disabled:cursor-not-allowed disabled:opacity-40 ${
        selected
          ? "border-amber-400 bg-amber-400/10"
          : "border-neutral-700 bg-neutral-900 hover:border-neutral-500"
      }`}
    >
      {children}
    </button>
  );
}

function Chip({
  selected,
  disabled,
  onClick,
  children,
}: {
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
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

/* ------------------------------------------------------------------ */
/* Step 1: Gender                                                      */
/* ------------------------------------------------------------------ */

function GenderStep({ state, patch }: StepProps) {
  return (
    <div>
      <Bubble>Before anything else: is your character male or female?</Bubble>
      <div className="grid gap-3">
        {(["Male", "Female"] as const).map((g) => (
          <Choice key={g} selected={state.gender === g} onClick={() => patch({ gender: g })}>
            <span className="text-lg font-semibold">{g}</span>
          </Choice>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Step 2: Species                                                     */
/* ------------------------------------------------------------------ */

function SpeciesStep({ state, patch, initialKind }: StepProps & { initialKind: "classic" | "monster" }) {
  // The kind of character (classic species, monster hybrid, dragon) is chosen on the home screen.
  const kind = initialKind;
  return (
    <div>
      <Bubble>Welcome, adventurer. Next, who are you? Choose your species.</Bubble>
      {kind === "monster" && <HybridPicker state={state} patch={patch} />}
      <div className={kind === "monster" ? "hidden" : "grid gap-3"}>
        {CLASSIC_SPECIES_IDS.map((id) => {
          const sp = SPECIES[id];
          const selected = state.speciesId === id;
          return (
            <Choice
              key={id}
              selected={selected}
              onClick={() => {
                if (selected) return;
                patch({
                  speciesId: id,
                  speciesOptionId: null,
                  size: null,
                  spellAbility: null,
                  keenSensesSkill: null,
                  skillfulSkill: null,
                  versatileFeat: null,
                  skilledSkills: [],
                  skilledTools: [],
                });
              }}
            >
              <div className="font-semibold">{sp.name}</div>
              <div className="mt-1 flex flex-wrap gap-x-6 gap-y-1 text-xs text-neutral-300">
                <span>Size: {sp.sizes.join(" or ")}</span>
                <span>Speed: {sp.speed} ft</span>
              </div>
              {!selected && (
                <p className="mt-2 text-xs text-neutral-500">{sp.traits.map((t) => t.name).join(", ")}</p>
              )}
              {selected && (
                <ul className="mt-3 space-y-2 border-t border-neutral-700 pt-3 text-xs text-neutral-300">
                  {sp.traits.map((t) => (
                    <li key={t.name}>
                      <span className="font-medium text-neutral-100">
                        {t.name}
                        {t.level ? ` (level ${t.level})` : ""}
                      </span>
                      : {t.description}
                    </li>
                  ))}
                </ul>
              )}
            </Choice>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Monster Hybrid: pick traits with a 4-point budget                    */
/* ------------------------------------------------------------------ */

const SOURCE_LABEL: Record<HybridTrait["src"], string> = { M: "Monster", SRD: "Classic species", A: "Celestial" };

function HybridPicker({ state, patch }: StepProps) {
  const [open, setOpen] = useState<string[]>([]);
  const ids = state.hybridTraits;
  const spent = hybridCost(ids);
  const left = HYBRID_BUDGET - spent;
  const problems = hybridProblems(state);

  const toggleOpen = (id: string) => setOpen((o) => (o.includes(id) ? o.filter((x) => x !== id) : [...o, id]));
  const setChoice = (key: string, value: string[], drop?: string[]) => {
    const next = { ...state.hybridChoices, [key]: value };
    for (const d of drop ?? []) delete next[d];
    patch({ hybridChoices: next });
  };
  const toggleTrait = (t: HybridTrait) => {
    if (ids.includes(t.id)) {
      patch({ hybridTraits: removeHybridTrait(ids, t.id) });
      return;
    }
    if (hybridBlockReason(ids, t.id)) return;
    patch({ hybridTraits: [...ids, t.id] });
    setOpen((o) => (o.includes(t.id) ? o : [...o, t.id]));
  };
  const toggleUpgrade = (t: HybridTrait) => {
    const up = upgradeId(t.id);
    if (ids.includes(up)) patch({ hybridTraits: ids.filter((x) => x !== up) });
    else if (!upgradeBlockReason(ids, t.id)) patch({ hybridTraits: [...ids, up] });
  };

  const renderTrait = (t: HybridTrait) => {
    const picked = ids.includes(t.id);
    const block = picked ? null : hybridBlockReason(ids, t.id);
    const expanded = picked || open.includes(t.id);
    return (
      <div
        key={t.id}
        className={`rounded-xl border p-3 ${picked ? "border-amber-400 bg-amber-400/10" : "border-neutral-700 bg-neutral-900"} ${block ? "opacity-60" : ""}`}
      >
        <button type="button" disabled={Boolean(block)} onClick={() => toggleTrait(t)} className="w-full text-left disabled:cursor-not-allowed">
          <div className="flex items-start justify-between gap-2">
            <span className="font-semibold text-neutral-100">
              {picked ? "\u2713 " : ""}
              {t.name}
            </span>
            <span className="shrink-0 rounded-full border border-amber-400/50 px-2 py-0.5 text-xs text-amber-200">
              {t.cost} {t.cost === 1 ? "point" : "points"}
            </span>
          </div>
          <p className="mt-1 text-xs text-neutral-300">{t.blurb}</p>
          {block && !block.startsWith("Needs") && <p className="mt-1 text-[11px] text-red-300">{block}</p>}
          {t.upgrade && !picked && (
            <p className="mt-2 rounded-md border border-amber-400/40 bg-amber-400/10 px-2 py-1 text-xs text-amber-100">
              Upgrade (+1 point): <span className="font-semibold">{t.upgrade.name}</span> - {t.upgrade.text}
            </p>
          )}
        </button>

        {picked && t.upgrade && (
          <div className="mt-2 rounded-lg border border-amber-400/40 bg-amber-400/10 p-2 text-xs text-neutral-200">
            <Chip
              selected={ids.includes(upgradeId(t.id))}
              disabled={!ids.includes(upgradeId(t.id)) && Boolean(upgradeBlockReason(ids, t.id))}
              onClick={() => toggleUpgrade(t)}
            >
              Upgrade: {t.upgrade.name} (+1 point)
            </Chip>
            <p className="mt-1">{t.upgrade.text}</p>
          </div>
        )}

        <p className="mt-1 text-[11px] text-neutral-500">
          {SOURCE_LABEL[t.src]}
          {t.rider ? " / Damage rider" : ""}
          {t.uses === "rest" && (
            <>
              {" / "}
              <a href="#limited-uses" className="text-amber-200 underline">
                Limited uses
              </a>
            </>
          )}
          {t.uses === "long" && (
            <>
              {" / "}
              <a href="#limited-uses" className="text-amber-200 underline">
                Once per Long Rest
              </a>
            </>
          )}
        </p>

        {!picked && (
          <button type="button" onClick={() => toggleOpen(t.id)} className="mt-1 text-xs text-amber-200 underline">
            {expanded ? "Hide details" : "Read the full text"}
          </button>
        )}

        {expanded && (
          <div className="mt-2 space-y-3 border-t border-neutral-700 pt-2 text-xs text-neutral-300">
            <p>{t.text}</p>

            {picked &&
              (t.choices ?? []).map((c) => {
                const key = `${t.id}:${c.key}`;
                const current = state.hybridChoices[key] ?? [];
                const count = c.count ?? 1;
                const weaponType = state.hybridChoices["natural-weapon:type"]?.[0];
                const options = c.options.filter((o) => !o.only || (weaponType && o.only.includes(weaponType)));
                return (
                  <div key={key}>
                    <div className="mb-1 font-medium text-neutral-100">
                      {c.label}
                      {count > 1 ? ` (${current.length} of ${count})` : ""}
                    </div>
                    {t.id === "natural-weapon" && c.key === "mastery" && !weaponType ? (
                      <p className="text-neutral-400">Pick the natural weapon first.</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {options.map((o) => {
                          const on = current.includes(o.id);
                          return (
                            <Chip
                              key={o.id}
                              selected={on}
                              onClick={() => {
                                if (count === 1) {
                                  setChoice(key, [o.id], t.id === "natural-weapon" && c.key === "type" ? ["natural-weapon:mastery"] : undefined);
                                } else if (on) {
                                  setChoice(key, current.filter((x) => x !== o.id));
                                } else if (current.length < count) {
                                  setChoice(key, [...current, o.id]);
                                }
                              }}
                            >
                              {o.label}
                            </Chip>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

            {picked && t.id === "versatile" && (
              <div>
                <div className="mb-1 font-medium text-neutral-100">Origin feat (choose one)</div>
                <div className="grid gap-2">
                  {ORIGIN_FEATS.map((f) => (
                    <Choice
                      key={f}
                      selected={state.versatileFeat === f}
                      onClick={() => patch({ versatileFeat: state.versatileFeat === f ? null : f })}
                    >
                      <div className="font-semibold">
                        {f}
                        {f === "Skilled" ? " (recommended)" : ""}
                      </div>
                      <p className="mt-1 text-xs text-neutral-300">{featDescription(f)}</p>
                    </Choice>
                  ))}
                </div>
                {state.versatileFeat === "Skilled" && (
                  <div className="mt-2">
                    <div className="mb-1 font-medium text-neutral-100">
                      Skilled: choose any 3 skills or tools ({state.skilledSkills.length + state.skilledTools.length} of 3)
                    </div>
                    <div className="mb-2 flex flex-wrap gap-2">
                      {SKILL_KEYS.map((k) => {
                        const on = state.skilledSkills.includes(k);
                        const full = !on && state.skilledSkills.length + state.skilledTools.length >= 3;
                        return (
                          <Chip
                            key={k}
                            selected={on}
                            disabled={full}
                            onClick={() =>
                              patch({ skilledSkills: on ? state.skilledSkills.filter((x) => x !== k) : [...state.skilledSkills, k] })
                            }
                          >
                            {skillLabel(k)}
                          </Chip>
                        );
                      })}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {SKILLED_TOOLS.map((tool) => {
                        const on = state.skilledTools.includes(tool);
                        const full = !on && state.skilledSkills.length + state.skilledTools.length >= 3;
                        return (
                          <Chip
                            key={tool}
                            selected={on}
                            disabled={full}
                            onClick={() =>
                              patch({ skilledTools: on ? state.skilledTools.filter((x) => x !== tool) : [...state.skilledTools, tool] })
                            }
                          >
                            {tool}
                          </Chip>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  const sections: { cat: HybridCategory; groups: { title?: string; items: HybridTrait[] }[] }[] = (
    ["move", "offense", "defense", "utility"] as HybridCategory[]
  ).map((cat) => {
    const items = HYBRID_TRAITS.filter((t) => t.cat === cat);
    if (cat === "offense") {
      return {
        cat,
        groups: [
          { items: items.filter((t) => !t.rider) },
          { title: "Damage riders (you can take several, but only one rider can be added to each hit)", items: items.filter((t) => t.rider) },
        ],
      };
    }
    return { cat, groups: [{ items }] };
  });

  return (
    <div>
      <Panel title="Monster Hybrid">
        <p className="text-sm text-neutral-300">
          You are a Small or Medium humanoid built from traits borrowed from different monsters. You have {HYBRID_BUDGET} points to
          spend. Weaker traits cost 1 point, stronger ones 2, and a few very strong ones 3. Tap a trait to take it (it opens to show
          its full text, upgrades and choices). Tap it again to put it back.
        </p>
        <p className="mt-2 text-xs text-neutral-400">
          Rule: only one damage rider applies to each hit.
        </p>
      </Panel>

      <Panel title="Size and your traits">
        <p className="text-sm text-neutral-300">{SIZE_SCALING_TEXT}</p>
      </Panel>

      <Panel title="Mutant Look (free drawback)">
        <p className="text-sm text-neutral-300">
          You are a kind of being no one has ever seen before. People stare, whisper and don&apos;t know what to make of you, and that makes
          it harder to charm, trick or impress them. You start with -2 to Charisma checks (Persuasion, Deception and Performance) with
          people who see your mutations. Saves and spellcasting are not affected. Take Passable Looks (1 point) to remove it.
        </p>
      </Panel>

      <div id="limited-uses" className="scroll-mt-24">
        <Panel title="Limited uses: how they work">
          <p className="text-sm text-neutral-300">
            Some traits can only be used a set number of times. You get a number of uses equal to your Proficiency Bonus (2 at levels 1 to
            4, 3 at levels 5 to 8, 4 at levels 9 to 12, 5 at levels 13 to 16, 6 at levels 17 to 20). A Long Rest gives all your uses
            back. A Short Rest gives back 1 use through level 9, and 2 uses from level 10 on. Each trait counts its own uses. Stubborn
            Life and Radiant Awakening work once per Long Rest. The game tracks your uses on the sheet.
          </p>
        </Panel>
      </div>

      <div className="sticky top-0 z-10 mb-4 rounded-xl border border-amber-400/40 bg-neutral-950/95 p-3">
        <div className="flex items-center justify-between text-sm">
          <span className="font-semibold text-amber-100">
            Points: {spent} of {HYBRID_BUDGET} spent
          </span>
          <span className={left < 0 ? "text-red-300" : "text-neutral-300"}>{left} left</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-neutral-800">
          <div className="h-full bg-amber-400 transition-all" style={{ width: `${Math.min(100, (spent / HYBRID_BUDGET) * 100)}%` }} />
        </div>
      </div>

      <Panel title="Size">
        <div className="flex flex-wrap gap-2">
          {(["Medium", "Small"] as const).map((sz) => (
            <Chip key={sz} selected={state.size === sz} onClick={() => patch({ size: sz })}>
              {sz}
            </Chip>
          ))}
        </div>
      </Panel>

      {sections.map(({ cat, groups }) => (
        <section key={cat} className="mb-6">
          <h3 className="mb-2 text-sm font-bold uppercase tracking-wide text-amber-200">{HYBRID_CATEGORY_LABELS[cat]}</h3>
          {groups.map((g, i) => (
            <div key={i} className="mb-3">
              {g.title && <p className="mb-2 mt-4 text-xs font-semibold text-neutral-300">{g.title}</p>}
              <div className="grid gap-2">{g.items.map(renderTrait)}</div>
            </div>
          ))}
        </section>
      ))}

      {problems.length > 0 && (
        <div className="mb-4 rounded-xl border border-neutral-700 bg-neutral-900 p-3 text-xs text-neutral-300">
          <div className="mb-1 font-semibold text-neutral-100">Still to do before you can continue:</div>
          <ul className="list-disc space-y-1 pl-4">
            {problems.map((p, i) => (
              <li key={i}>{p}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Step 3: Species options                                             */
/* ------------------------------------------------------------------ */

/** Describes the spells that come with a species option (cantrips now, later spells at their levels). */
function SpeciesSpellBlurbs({ cantrips, granted }: { cantrips?: string[]; granted?: { level: number; spell: string }[] }) {
  const items = [
    ...(cantrips ?? []).map((n) => ({ name: n, tag: "Cantrip" })),
    ...(granted ?? []).map((g) => ({ name: g.spell, tag: `Gained at level ${g.level}` })),
  ];
  if (items.length === 0) return null;
  return (
    <div className="mt-3 space-y-2 rounded-lg border border-amber-400/30 bg-neutral-900 p-3">
      <div className="text-xs font-semibold uppercase tracking-wide text-amber-200">Spells that come with this choice</div>
      {items.map((it) => {
        const sp = findSpell(it.name);
        const text = sp ? sp.description : "";
        return (
          <div key={it.name} className="text-xs text-neutral-300">
            <div>
              <span className="font-semibold text-neutral-100">{it.name}</span>{" "}
              <span className="text-neutral-400">
                ({it.tag}
                {sp ? `, ${sp.school}, ${sp.castingTime}, ${sp.range}` : ""})
              </span>
            </div>
            {text && <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-neutral-300">{text}</p>}
          </div>
        );
      })}
    </div>
  );
}

function OptionsStep({ state, patch }: StepProps) {
  if (!state.speciesId) return null;
  const sp = SPECIES[state.speciesId];
  const group = sp.optionGroup;

  return (
    <div>
      <Bubble>
        Good choice. Your {sp.name} heritage comes with a few decisions. Make each one below.
      </Bubble>

      <Panel title="Ability modifiers">
        <p className="text-sm text-neutral-300">
          None. In the 2024 rules a species does not change your ability scores. Your increases come from
          your background, which you choose later.
        </p>
      </Panel>

      <Panel title="Species traits">
        <ul className="space-y-2 text-sm text-neutral-300">
          {sp.traits.map((t) => (
            <li key={t.name}>
              <span className="font-medium text-neutral-100">
                {t.name}
                {t.level ? ` (level ${t.level})` : ""}
              </span>
              :{" "}
              {sp.id === "human" && t.name === "Versatile"
                ? "You gain an Origin feat of your choice (Skilled is recommended). (Choose below.)"
                : t.description}
            </li>
          ))}
        </ul>
      </Panel>

      {sp.sizes.length > 1 && (
        <Panel title="Size">
          <div className="flex flex-wrap gap-2">
            {sp.sizes.map((sz) => (
              <Chip key={sz} selected={state.size === sz} onClick={() => patch({ size: sz })}>
                {sz}
              </Chip>
            ))}
          </div>
        </Panel>
      )}

      {group && (
        <Panel title={group.prompt}>
          <div className="grid gap-3">
            {group.options.map((o) => (
              <Choice
                key={o.id}
                selected={state.speciesOptionId === o.id}
                onClick={() => patch({ speciesOptionId: o.id })}
              >
                <div className="font-semibold">{o.name}</div>
                <p className="mt-1 text-xs text-neutral-300">{o.description}</p>
                <div className="mt-2 space-y-1 text-xs text-neutral-400">
                  {o.damageType && <div>Damage type: {o.damageType}</div>}
                  {o.speed && <div>Speed: {o.speed} ft</div>}
                  {o.darkvision && <div>Darkvision: {o.darkvision} ft</div>}
                  {o.resistances && <div>Resistance: {o.resistances.join(", ")}</div>}
                  {o.cantrips && <div>Cantrips: {o.cantrips.join(", ")}</div>}
                  {o.grantedSpells && (
                    <div>
                      Later spells: {o.grantedSpells.map((g) => `${g.spell} (level ${g.level})`).join(", ")}
                    </div>
                  )}
                </div>
                {state.speciesOptionId === o.id && <SpeciesSpellBlurbs cantrips={o.cantrips} granted={o.grantedSpells} />}
              </Choice>
            ))}
          </div>
        </Panel>
      )}

      {sp.spellcastingAbilityChoices && (
        <Panel title="Spellcasting ability for your species spells">
          <div className="flex flex-wrap gap-2">
            {sp.spellcastingAbilityChoices.map((k) => (
              <Chip key={k} selected={state.spellAbility === k} onClick={() => patch({ spellAbility: k })}>
                {ABILITY_NAMES[k]}
              </Chip>
            ))}
          </div>
        </Panel>
      )}

      {sp.id === "elf" && (
        <Panel title="Keen Senses: choose a skill proficiency">
          <div className="flex flex-wrap gap-2">
            {(["insight", "perception", "survival"] as SkillKey[]).map((k) => (
              <Chip
                key={k}
                selected={state.keenSensesSkill === k}
                onClick={() => patch({ keenSensesSkill: k })}
              >
                {skillLabel(k)}
              </Chip>
            ))}
          </div>
        </Panel>
      )}

      {sp.id === "human" && (
        <>
          <Panel title="Skillful: choose one skill proficiency">
            <div className="flex flex-wrap gap-2">
              {SKILL_KEYS.map((k) => (
                <Chip
                  key={k}
                  selected={state.skillfulSkill === k}
                  onClick={() => patch({ skillfulSkill: k })}
                >
                  {skillLabel(k)}
                </Chip>
              ))}
            </div>
          </Panel>
          <Panel title="Versatile: choose an Origin feat">
            <div className="grid gap-3">
              {ORIGIN_FEATS.map((f) => (
                <Choice
                  key={f}
                  selected={state.versatileFeat === f}
                  onClick={() => patch({ versatileFeat: state.versatileFeat === f ? null : f })}
                >
                  <div className="font-semibold">
                    {f}
                    {f === "Skilled" ? " (recommended)" : ""}
                  </div>
                  <p className="mt-1 text-xs text-neutral-300">{featDescription(f)}</p>
                </Choice>
              ))}
            </div>
            <p className="mt-2 text-xs text-neutral-400">
              Tap a feat to choose it, and tap it again to unselect. You choose the spells for Magic Initiate after you pick
              your background.
            </p>
          </Panel>
          {state.versatileFeat === "Skilled" && (
            <Panel
              title={`Skilled: choose any 3 skills or tools (${state.skilledSkills.length + state.skilledTools.length} of 3)`}
            >
              <div className="mb-1 text-xs text-neutral-400">Skills</div>
              <div className="mb-3 flex flex-wrap gap-2">
                {SKILL_KEYS.filter((k) => k !== state.skillfulSkill && k !== state.keenSensesSkill).map((k) => {
                  const picked = state.skilledSkills.includes(k);
                  const full = !picked && state.skilledSkills.length + state.skilledTools.length >= 3;
                  return (
                    <Chip
                      key={k}
                      selected={picked}
                      onClick={() => {
                        if (full) return;
                        patch({
                          skilledSkills: picked
                            ? state.skilledSkills.filter((x) => x !== k)
                            : [...state.skilledSkills, k],
                        });
                      }}
                    >
                      {skillLabel(k)}
                    </Chip>
                  );
                })}
              </div>
              <div className="mb-1 text-xs text-neutral-400">Tools</div>
              <div className="flex flex-wrap gap-2">
                {SKILLED_TOOLS.map((t) => {
                  const picked = state.skilledTools.includes(t);
                  const full = !picked && state.skilledSkills.length + state.skilledTools.length >= 3;
                  return (
                    <Chip
                      key={t}
                      selected={picked}
                      onClick={() => {
                        if (full) return;
                        patch({
                          skilledTools: picked
                            ? state.skilledTools.filter((x) => x !== t)
                            : [...state.skilledTools, t],
                        });
                      }}
                    >
                      {t}
                    </Chip>
                  );
                })}
              </div>
              <p className="mt-2 text-xs text-neutral-400">
                Tap to choose or unchoose. If a skill you pick here is also granted by your background, you will
                choose a replacement later.
              </p>
            </Panel>
          )}
        </>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Step 4: Ability scores (Point Buy)                                  */
/* ------------------------------------------------------------------ */

function AbilitiesStep({ state, patch }: StepProps) {
  const spent = pointBuyTotal(state.scores) ?? 0;
  const remaining = POINT_BUY.totalPoints - spent;

  return (
    <div>
      <Bubble>
        Now your raw talents. You have {POINT_BUY.totalPoints} points to spend. Every score starts at 8 and
        can be raised to 15. Your background adds its bonuses later.
      </Bubble>

      <div className="sticky top-0 z-10 mb-4 rounded-xl border border-amber-400/40 bg-neutral-950/95 p-3 text-center">
        <span className="text-xs uppercase tracking-wide text-neutral-400">Points remaining</span>
        <div className={`text-3xl font-bold ${remaining === 0 ? "text-emerald-400" : "text-amber-200"}`}>
          {remaining}
        </div>
      </div>

      <div className="space-y-3">
        {ABILITY_KEYS.map((k) => {
          const score = state.scores[k];
          const nextCost = pointBuyCost(score + 1);
          const stepCost = nextCost === null ? null : nextCost - (pointBuyCost(score) ?? 0);
          const canUp = stepCost !== null && stepCost <= remaining;
          const canDown = score > POINT_BUY.minScore;
          return (
            <div
              key={k}
              className="flex items-center justify-between rounded-xl border border-neutral-700 bg-neutral-900 p-3"
            >
              <div>
                <div className="font-semibold">{ABILITY_NAMES[k]}</div>
                <div className="text-xs text-neutral-400">
                  Modifier {fmt(abilityModifier(score))}
                  {stepCost !== null ? ` / next point costs ${stepCost}` : " / maximum"}
                </div>
                {k === "cha" && state.speciesId === "hybrid" && hasMutantLook(state.hybridTraits) && (
                  <div className="mt-1 text-xs text-amber-300">
                    Mutant Look: -2 to Charisma checks (Persuasion, Deception, Performance), applied on your sheet.
                  </div>
                )}
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-label={`Decrease ${ABILITY_NAMES[k]}`}
                  disabled={!canDown}
                  onClick={() => patch({ scores: { ...state.scores, [k]: score - 1 } })}
                  className="h-10 w-10 rounded-full border border-neutral-600 text-xl disabled:opacity-30"
                >
                  -
                </button>
                <span className="w-8 text-center text-xl font-bold">{score}</span>
                <button
                  type="button"
                  aria-label={`Increase ${ABILITY_NAMES[k]}`}
                  disabled={!canUp}
                  onClick={() => patch({ scores: { ...state.scores, [k]: score + 1 } })}
                  className="h-10 w-10 rounded-full border border-neutral-600 text-xl disabled:opacity-30"
                >
                  +
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => patch({ scores: { ...initialState.scores } })}
        className="mt-4 text-sm text-neutral-400 underline"
      >
        Reset all to 8
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Step 5: Class                                                       */
/* ------------------------------------------------------------------ */

function ClassStep({ state, patch }: StepProps) {
  const extra = state.classId ? CLASS_EXTRA[state.classId] : null;
  const speciesSkills = [
    state.keenSensesSkill,
    state.skillfulSkill,
    ...(state.versatileFeat === "Skilled" ? state.skilledSkills : []),
  ];

  // When a class is newly chosen, scroll down to the class skills box.
  const skillsRef = useRef<HTMLDivElement>(null);
  const previousClass = useRef(state.classId);
  useEffect(() => {
    if (state.classId && state.classId !== previousClass.current) {
      skillsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    previousClass.current = state.classId;
  }, [state.classId]);

  return (
    <div>
      <Bubble>What path will you walk? Choose your class.</Bubble>
      <div className="grid gap-3">
        {CLASS_IDS.map((id) => {
          const c = CLASSES[id];
          return (
            <Choice
              key={id}
              selected={state.classId === id}
              onClick={() => {
                if (state.classId === id) return;
                patch({ classId: id, classSkills: [], fightingStyle: null, cantrips: [], spells: [], prepared: [] });
              }}
            >
              <div className="font-semibold">{c.name}</div>
              <div className="mt-1 flex flex-wrap gap-x-6 gap-y-1 text-xs text-neutral-300">
                <span>Hit Point Die: d{c.hitDie}</span>
                <span>Primary Ability: {c.primaryAbilityNote}</span>
              </div>
              <p className="mt-2 text-xs text-neutral-400">{c.description}</p>
            </Choice>
          );
        })}
      </div>

      {state.classId === "fighter" && (
        <div className="mt-6">
          <Panel title="Choose your Fighting Style feat">
            <div className="grid gap-2">
              {FIGHTING_STYLES.map((f) => (
                <Choice
                  key={f.name}
                  selected={state.fightingStyle === f.name}
                  onClick={() => patch({ fightingStyle: state.fightingStyle === f.name ? null : f.name })}
                >
                  <div className="font-semibold">{f.name}</div>
                  <p className="mt-1 text-xs text-neutral-300">{f.description}</p>
                </Choice>
              ))}
            </div>
          </Panel>
        </div>
      )}

      {state.classId && (
        <div className="mt-6">
          <ClassJourney classId={state.classId} />
        </div>
      )}

      {state.classId && extra && (
        <div ref={skillsRef} className="mt-6 scroll-mt-4">
          <Panel title={`Choose class skills (${state.classSkills.length} of ${extra.skillCount})`}>
            <div className="flex flex-wrap gap-2">
              {extra.skillChoices.map((k) => {
                const picked = state.classSkills.includes(k);
                const takenBySpecies = speciesSkills.includes(k);
                const full = !picked && state.classSkills.length >= extra.skillCount;
                return (
                  <Chip
                    key={k}
                    selected={picked}
                    disabled={takenBySpecies || full}
                    onClick={() =>
                      patch({
                        classSkills: picked
                          ? state.classSkills.filter((x) => x !== k)
                          : [...state.classSkills, k],
                      })
                    }
                  >
                    {skillLabel(k)}
                  </Chip>
                );
              })}
            </div>
            <p className="mt-2 text-xs text-neutral-400">
              Saving throws: {CLASSES[state.classId].savingThrows.map((k) => ABILITY_NAMES[k]).join(" and ")}
            </p>
          </Panel>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Class spells                                                        */
/* ------------------------------------------------------------------ */

function SpellsStep({ state, patch }: StepProps) {
  if (!state.classId) return null;
  const classId = state.classId;
  const cls = CLASSES[classId];
  const plan = spellPlan(classId, 1);
  const isWizard = classId === "wizard";
  const count = isWizard ? plan.spellbook : plan.prepared;

  const cantripOptions = spellsForClass(classId, 0, 0);
  const spellOptions = spellsForClass(classId, 1, plan.maxSpellLevel);
  const preparedOptions = ALL_SPELLS.filter((sp) => state.spells.includes(sp.name));

  return (
    <div>
      <Bubble>
        {cls.name} spells. You can only choose spells you are able to cast right now (level {plan.maxSpellLevel} and
        lower). Tap a spell to choose it and read its details; tap it again to deselect it.
      </Bubble>

      {plan.cantrips > 0 && (
        <Panel title={`Cantrips (${state.cantrips.length} of ${plan.cantrips})`}>
          <SpellPicker
            options={cantripOptions}
            selected={state.cantrips}
            max={plan.cantrips}
            onChange={(names) => patch({ cantrips: names })}
          />
        </Panel>
      )}

      <Panel
        title={
          isWizard
            ? `Spellbook (${state.spells.length} of ${count})`
            : `Prepared spells (${state.spells.length} of ${count})`
        }
      >
        {isWizard && (
          <p className="mb-3 text-xs text-neutral-400">
            Your spellbook holds six level 1 Wizard spells. Next you choose which of them to prepare.
          </p>
        )}
        <SpellPicker
          options={spellOptions}
          selected={state.spells}
          max={count}
          onChange={(names) => patch({ spells: names })}
        />
      </Panel>

      {isWizard && state.spells.length > 0 && (
        <Panel title={`Prepared spells (${state.prepared.length} of ${plan.prepared})`}>
          <p className="mb-3 text-xs text-neutral-400">
            Choose which spells from your spellbook are ready. You can change them after a Long Rest.
          </p>
          <SpellPicker
            options={preparedOptions}
            selected={state.prepared}
            max={plan.prepared}
            onChange={(names) => patch({ prepared: names })}
          />
        </Panel>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Step 6: Background                                                  */
/* ------------------------------------------------------------------ */

function InitiateStep({ state, patch }: StepProps) {
  const needs = miNeeds(state);
  const known = [...state.cantrips, ...state.spells];
  return (
    <div>
      <Bubble>
        Magic Initiate gives you two cantrips and one level 1 spell from a spell list, and you pick the ability that powers
        them. Tap a spell to read it and choose it; tap it again to deselect it.
      </Bubble>
      {needs.map((n) => (
        <div key={n.key} className="mb-6">
          <h2 className="mb-2 text-base font-bold text-amber-100">
            {n.feat}
            {n.key === "miVer" ? " (from your Human Versatile feat)" : " (from your background)"}
          </h2>
          <MagicInitiateChooser
            fixedList={n.fixed}
            value={state[n.key] ?? EMPTY_MI}
            known={n.key === "miVer" ? [...known, ...(state.miBg?.cantrips ?? []), ...(state.miBg?.spell ? [state.miBg.spell] : [])] : known}
            onChange={(v) => patch({ [n.key]: v } as Partial<WizardState>)}
          />
        </div>
      ))}
    </div>
  );
}

function BackgroundStep({ state, patch }: StepProps) {
  const bg = state.backgroundId ? BACKGROUNDS[state.backgroundId] : null;
  const overlap = overlappingSkills(state);
  const base = baseProficientSkills(state);
  const conflict = featConflict(state);
  const finals = finalScores(state);

  return (
    <div>
      <Bubble>Where did you come from? Choose your background. The SRD includes four.</Bubble>
      <div className="grid gap-3">
        {BACKGROUND_IDS.map((id) => {
          const b = BACKGROUNDS[id];
          const selected = state.backgroundId === id;
          return (
            <Choice
              key={id}
              selected={selected}
              onClick={() => {
                if (selected) return;
                patch({
                  backgroundId: id,
                  bgPlus2: null,
                  bgPlus1: null,
                  gamingSet: null,
                  replacementSkills: [],
                });
              }}
            >
              <div className="font-semibold">{b.name}</div>
              <div className="mt-2 space-y-1 text-xs text-neutral-300">
                <div>Ability scores: {b.abilityScores.map((k) => ABILITY_NAMES[k]).join(", ")}</div>
                <div>Origin feat: {b.originFeat}</div>
                <div>Skills: {b.skillProficiencies.map(skillLabel).join(", ")}</div>
                <div>Tool: {b.toolProficiency}</div>
              </div>
              {selected && (
                <div className="mt-3 border-t border-neutral-700 pt-3 text-xs text-neutral-300">
                  <div className="font-medium text-neutral-100">Origin feat: {b.originFeat}</div>
                  <p className="mt-1">{featDescription(b.originFeat)}</p>
                </div>
              )}
            </Choice>
          );
        })}
      </div>

      {bg && (
        <div className="mt-6">
          <Panel title="Ability score increases">
            <div className="mb-3 flex flex-wrap gap-2">
              <Chip selected={state.bgBonusMode === "2-1"} onClick={() => patch({ bgBonusMode: "2-1" })}>
                +2 and +1
              </Chip>
              <Chip selected={state.bgBonusMode === "1-1-1"} onClick={() => patch({ bgBonusMode: "1-1-1" })}>
                +1 to all three
              </Chip>
            </div>
            {state.bgBonusMode === "2-1" && (
              <div className="space-y-3">
                <div>
                  <div className="mb-1 text-xs text-neutral-400">Raise one by 2</div>
                  <div className="flex flex-wrap gap-2">
                    {bg.abilityScores.map((k) => (
                      <Chip
                        key={k}
                        selected={state.bgPlus2 === k}
                        disabled={state.bgPlus1 === k}
                        onClick={() => patch({ bgPlus2: k })}
                      >
                        {ABILITY_NAMES[k]} ({state.scores[k]})
                      </Chip>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="mb-1 text-xs text-neutral-400">Raise a different one by 1</div>
                  <div className="flex flex-wrap gap-2">
                    {bg.abilityScores.map((k) => (
                      <Chip
                        key={k}
                        selected={state.bgPlus1 === k}
                        disabled={state.bgPlus2 === k}
                        onClick={() => patch({ bgPlus1: k })}
                      >
                        {ABILITY_NAMES[k]} ({state.scores[k]})
                      </Chip>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="mt-4 rounded-lg border border-neutral-800 bg-neutral-950 p-3">
              <div className="mb-2 text-xs uppercase tracking-wide text-neutral-400">
                Current score and new score
              </div>
              <ul className="space-y-1 text-sm">
                {bg.abilityScores.map((k) => {
                  const before = state.scores[k];
                  const after = finals[k];
                  return (
                    <li key={k} className="flex justify-between">
                      <span>{ABILITY_NAMES[k]}</span>
                      <span className={after > before ? "font-semibold text-emerald-400" : "text-neutral-300"}>
                        {before} → {after}
                        {after > before ? ` (+${after - before})` : ""}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </Panel>

          {state.backgroundId === "soldier" && (
            <Panel title="Tool proficiency: choose a Gaming Set">
              <div className="flex flex-wrap gap-2">
                {GAMING_SETS.map((g) => (
                  <Chip key={g} selected={state.gamingSet === g} onClick={() => patch({ gamingSet: g })}>
                    {g}
                  </Chip>
                ))}
              </div>
            </Panel>
          )}

          {state.classId && (
            <Panel title="Class starting gear">
              <div className="grid gap-3">
                {gearOptions(state.classId).map((o) => (
                  <Choice
                    key={o.id}
                    selected={state.classEquipment === o.id}
                    onClick={() => patch({ classEquipment: o.id })}
                  >
                    <span className="text-sm">
                      Option {o.id}: {describeGear(o)}
                    </span>
                  </Choice>
                ))}
              </div>
            </Panel>
          )}

          <Panel title="Background gear">
            <div className="grid gap-3">
              <Choice
                selected={state.equipmentChoice === "A"}
                onClick={() => patch({ equipmentChoice: "A" })}
              >
                <span className="text-sm">
                  Option A: {bg.equipmentA.items.join(", ")}, {bg.equipmentA.gp} GP
                </span>
              </Choice>
              <Choice
                selected={state.equipmentChoice === "B"}
                onClick={() => patch({ equipmentChoice: "B" })}
              >
                <span className="text-sm">Option B: {bg.equipmentBGp} GP</span>
              </Choice>
            </div>
          </Panel>

          {overlap.length > 0 && (
            <Panel title={`Replacement skills (${state.replacementSkills.length} of ${overlap.length})`}>
              <p className="mb-2 text-sm text-neutral-300">
                You already chose {overlap.map((k) => SKILLS[k].name).join(", ")}, and this background
                grants it too. Pick {overlap.length === 1 ? "a different skill" : "different skills"} instead.
              </p>
              <div className="flex flex-wrap gap-2">
                {SKILL_KEYS.filter((k) => !base.includes(k)).map((k) => {
                  const picked = state.replacementSkills.includes(k);
                  const full = !picked && state.replacementSkills.length >= overlap.length;
                  return (
                    <Chip
                      key={k}
                      selected={picked}
                      disabled={full}
                      onClick={() =>
                        patch({
                          replacementSkills: picked
                            ? state.replacementSkills.filter((x) => x !== k)
                            : [...state.replacementSkills, k],
                        })
                      }
                    >
                      {skillLabel(k)}
                    </Chip>
                  );
                })}
              </div>
            </Panel>
          )}

          {conflict && (
            <div className="rounded-xl border border-red-500/50 bg-red-500/10 p-3 text-sm text-red-200">
              You already took {state.versatileFeat} as your Human Versatile feat, and this background gives
              it too. Go back to the species options and pick a different feat, or choose another background.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Steps 7 and 8: Name, alignment, backstory, appearance               */
/* ------------------------------------------------------------------ */

function BackstoryStep({ state, patch }: StepProps) {
  return (
    <div>
      <Bubble>Every hero has a story. What is your name, and what brought you here?</Bubble>
      <label className="mb-1 block text-xs uppercase tracking-wide text-neutral-400">Character name</label>
      <input
        value={state.name}
        onChange={(e) => patch({ name: e.target.value })}
        maxLength={60}
        placeholder="Name"
        className="mb-4 w-full rounded-xl border border-neutral-700 bg-neutral-900 p-3 text-base outline-none focus:border-amber-400"
      />

      <label className="mb-2 block text-xs uppercase tracking-wide text-neutral-400">Alignment</label>
      <div className="mb-3 flex flex-wrap gap-2">
        {ALIGNMENTS.map((a) => (
          <Chip key={a} selected={state.alignment === a} onClick={() => patch({ alignment: a })}>
            {a}
          </Chip>
        ))}
      </div>
      <div className="mb-4">
        <Choice
          selected={state.alignment === ALIGNMENT_UNDECIDED}
          onClick={() => patch({ alignment: ALIGNMENT_UNDECIDED })}
        >
          <span className="text-sm">{ALIGNMENT_UNDECIDED}</span>
        </Choice>
      </div>

      <label className="mb-1 block text-xs uppercase tracking-wide text-neutral-400">Short backstory</label>
      <textarea
        value={state.backstory}
        onChange={(e) => patch({ backstory: e.target.value })}
        rows={7}
        maxLength={1500}
        placeholder="A few sentences about where you came from and what drives you."
        className="w-full rounded-xl border border-neutral-700 bg-neutral-900 p-3 text-base outline-none focus:border-amber-400"
      />
    </div>
  );
}

function AppearanceStep({ state, patch }: StepProps) {
  const suggestion = state.speciesId === "hybrid" ? hybridLookSuggestion(state) : speciesLookSuggestion(state.speciesId, state.speciesOptionId);
  const hybridKind = state.speciesId === "hybrid";
  return (
    <div>
      <Bubble>One last detail. How do you look to the people you meet?</Bubble>
      {suggestion && (
        <div className="mb-3 rounded-xl border border-amber-400/40 bg-amber-400/5 p-3">
          <div className="mb-1 text-xs uppercase tracking-wide text-amber-300">
            {hybridKind ? "Suggested look, from your traits" : "Suggested look for your species"}
          </div>
          <p className="text-sm text-neutral-200">{suggestion}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => patch({ appearance: suggestion })}
              className="rounded-lg border border-amber-400 px-3 py-1.5 text-sm text-amber-200"
            >
              Use this description
            </button>
            {state.appearance.trim().length > 0 && (
              <button
                type="button"
                onClick={() => patch({ appearance: hybridKind ? `${state.appearance.trim()} ${suggestion}`.slice(0, 1000) : combineLook(suggestion, state.appearance) })}
                className="rounded-lg border border-neutral-600 px-3 py-1.5 text-sm text-neutral-200"
              >
                {hybridKind ? "Add it to mine" : "Combine with mine"}
              </button>
            )}
          </div>
        </div>
      )}
      <label className="mb-1 block text-xs uppercase tracking-wide text-neutral-400">
        Physical description
      </label>
      <textarea
        value={state.appearance}
        onChange={(e) => patch({ appearance: e.target.value })}
        rows={7}
        maxLength={1000}
        placeholder="Height, build, hair, eyes, clothing, scars, anything memorable."
        className="w-full rounded-xl border border-neutral-700 bg-neutral-900 p-3 text-base outline-none focus:border-amber-400"
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Main wizard                                                         */
/* ------------------------------------------------------------------ */

export default function CharacterWizard({ initialKind = "classic" }: { initialKind?: "classic" | "monster" }) {
  const [state, setState] = useState<WizardState>(() =>
    initialKind === "monster" ? { ...initialState, speciesId: "hybrid" } : initialState,
  );
  const [stepIndex, setStepIndex] = useState(0);

  // Start each new step at the top of the page.
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [stepIndex]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [characterId, setCharacterId] = useState<string | null>(null);
  const [situationId, setSituationId] = useState<string>("random");
  const [difficulty, setDifficulty] = useState(0);
  const [guestPrompt, setGuestPrompt] = useState(false);
  const router = useRouter();

  const withInitiate = miNeeds(state).length > 0;
  const steps = useMemo(() => stepsFor(state.speciesId, state.classId, withInitiate), [state.speciesId, state.classId, withInitiate]);
  const current: StepId = steps[Math.min(stepIndex, steps.length - 1)];
  const sheet = useMemo(() => buildCharacterSheet(state), [state]);

  const patch: Patch = (p) => setState((prev) => sanitize({ ...prev, ...p }));
  const valid = isStepValid(current, state);

  async function save() {
    if (!sheet) return;
    setSaving(true);
    setSaveError(null);
    try {
      const supabase = createClient();
      const { data: userData } = await supabase.auth.getUser();
      let user = userData.user;
      if (!user) {
        const { data, error } = await supabase.auth.signInAnonymously();
        if (error || !data.user) {
          throw new Error(error?.message ?? "Could not start a session.");
        }
        user = data.user;
      }
      // 1. Save the character (skipped on a retry if it already saved)
      let charId = characterId;
      if (!charId) {
        charId = crypto.randomUUID();
        const { error: charError } = await supabase.from("characters").insert({
          id: charId,
          user_id: user.id,
          name: sheet.name,
          level: sheet.level,
          species_id: sheet.speciesId,
          class_id: sheet.classId,
          background_id: sheet.backgroundId,
          sheet: { ...sheet, id: charId },
          choices: state,
        });
        if (charError) throw new Error(charError.message);
        setCharacterId(charId);
      }

      // 2. Create the campaign with a random regional situation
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

      // 3. Go to the adventure
      setSavedId(campaignId);
      if (user.is_anonymous || !user.email) setGuestPrompt(true);
      else router.push(`/adventure/${campaignId}`);
    } catch (e) {
      setSaveError(errText(e, "Something went wrong while saving."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl px-4 pb-32 pt-6">
      <header className="mb-4">
        <h1 className="text-lg font-bold text-amber-100">Create your character</h1>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-neutral-800">
          <div
            className="h-full bg-amber-400 transition-all"
            style={{ width: `${((stepIndex + 1) / steps.length) * 100}%` }}
          />
        </div>
        <p className="mt-1 text-xs text-neutral-400">
          Step {stepIndex + 1} of {steps.length}
        </p>
      </header>

      {current === "gender" && <GenderStep state={state} patch={patch} />}
      {current === "species" && <SpeciesStep state={state} patch={patch} initialKind={initialKind} />}
      {current === "options" && <OptionsStep state={state} patch={patch} />}
      {current === "abilities" && <AbilitiesStep state={state} patch={patch} />}
      {current === "class" && <ClassStep state={state} patch={patch} />}
      {current === "spells" && <SpellsStep state={state} patch={patch} />}
      {current === "background" && <BackgroundStep state={state} patch={patch} />}
      {current === "initiate" && <InitiateStep state={state} patch={patch} />}
      {current === "backstory" && <BackstoryStep state={state} patch={patch} />}
      {current === "appearance" && <AppearanceStep state={state} patch={patch} />}

      {current === "sheet" && (
        <div>
          <Bubble>Here is your character, fully worked out. Look it over.</Bubble>
          {sheet ? <SheetView sheet={sheet} /> : <p className="text-sm text-red-300">Some choices are missing.</p>}
        </div>
      )}

      {current === "confirm" && (
        <div>
          {savedId ? (
            <div>
              <Bubble>Your character is ready and your adventure has begun. Taking you there now...</Bubble>
              <Link
                href={`/adventure/${savedId}`}
                className="block w-full rounded-xl bg-amber-400 p-4 text-center font-bold text-neutral-950"
              >
                Enter your adventure
              </Link>
            </div>
          ) : (
            <div>
              <Bubble>
                Ready? Once you confirm, {sheet?.name ?? "your character"} is saved and a new adventure begins.
              </Bubble>
              <SituationPicker value={situationId} onChange={setSituationId} />
          <DifficultyPicker value={difficulty} onChange={setDifficulty} />
              {saveError && (
                <div className="mb-4 rounded-xl border border-red-500/50 bg-red-500/10 p-3 text-sm text-red-200">
                  {saveError}
                </div>
              )}
              <button
                type="button"
                disabled={saving || !sheet || Boolean(savedId)}
                onClick={save}
                className="w-full rounded-xl bg-amber-400 p-4 text-lg font-bold text-neutral-950 disabled:opacity-50"
              >
                {saving ? "Starting your adventure..." : "Confirm and begin adventure"}
              </button>
            </div>
          )}
        </div>
      )}

      {guestPrompt && savedId && <GuestSavePrompt onContinue={() => router.push(`/adventure/${savedId}`)} />}

      <p className="mt-10 text-[10px] leading-relaxed text-neutral-600">{ATTRIBUTION}</p>

      {!savedId && (
        <nav className="fixed inset-x-0 bottom-0 border-t border-neutral-800 bg-neutral-950/95 p-3">
          <div className="mx-auto flex max-w-xl gap-3">
            <button
              type="button"
              disabled={stepIndex === 0}
              onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
              className="w-1/3 rounded-xl border border-neutral-600 p-3 font-semibold disabled:opacity-30"
            >
              Back
            </button>
            {current !== "confirm" && (
              <button
                type="button"
                disabled={!valid}
                onClick={() => setStepIndex((i) => Math.min(steps.length - 1, i + 1))}
                className="w-2/3 rounded-xl bg-amber-400 p-3 font-bold text-neutral-950 disabled:opacity-40"
              >
                {current === "sheet" ? "Looks good" : "Next"}
              </button>
            )}
          </div>
        </nav>
      )}
    </div>
  );
}
