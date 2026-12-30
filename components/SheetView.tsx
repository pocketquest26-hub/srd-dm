import { rageSheetText } from "@/lib/class-feature-text";
import type { ReactNode } from "react";
import SheetSpellList from "@/components/SheetSpellList";
import {
  ABILITY_KEYS,
  ABILITY_NAMES,
  BACKGROUNDS,
  CLASSES,
  HEROIC_INSPIRATION_TEXT,
  SKILLS,
  SPECIES,
  type AbilityKey,
} from "@/lib/srd-data";
import { SKILL_KEYS, speciesLabel } from "@/lib/character-builder";
import type { PlaySheet } from "@/lib/campaign";
import { rechargeLabel, resourcesFor } from "@/lib/resources";
import DragonPanel from "@/components/DragonPanel";
import ClassJourney from "@/components/ClassJourney";
import SubclassJourney from "@/components/SubclassJourney";
import { AGES, COLORS } from "@/lib/dragon";

const fmt = (n: number) => (n >= 0 ? `+${n}` : `${n}`);
const pips = (filled: number, total: number) => "●".repeat(filled) + "○".repeat(Math.max(0, total - filled));

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-4 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200">{title}</h3>
      {children}
    </section>
  );
}

function Stat({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded-lg border border-neutral-800 bg-neutral-950 p-2 text-center">
      <div className="text-[10px] uppercase tracking-wide text-neutral-400">{label}</div>
      <div className="text-lg font-bold">{value}</div>
      {sub && <div className="text-[10px] text-neutral-500">{sub}</div>}
    </div>
  );
}

function FeatureList({ items }: { items: { name: string; description: string; source?: string }[] }) {
  if (items.length === 0) return <p className="text-sm text-neutral-500">None.</p>;
  return (
    <ul className="space-y-2 text-sm text-neutral-300">
      {items.map((f) => (
        <li key={f.name}>
          <span className="font-medium text-neutral-100">{f.name}</span>
          {f.source ? ` (${f.source === "True Dragon" ? "Dragon" : f.source})` : ""}: {f.description}
        </li>
      ))}
    </ul>
  );
}

/** The sheet's own description of an ability that a resource counts uses of (matched by name, ignoring bracketed notes). */
function resourceDescription(sheet: PlaySheet, resourceName: string): string {
  const norm = (n: string) => n.toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z' ]/g, "").trim();
  const want = norm(resourceName);
  if (!want) return "";
  const all = [...(sheet.classFeatures ?? []), ...(sheet.speciesTraits ?? []), ...(sheet.feats ?? [])];
  const exact = all.find((f) => norm(f.name) === want);
  const loose = all.find((f) => {
    const n = norm(f.name);
    return n.length > 3 && (n.startsWith(want) || want.startsWith(n));
  });
  return (exact ?? loose)?.description ?? "";
}

export default function SheetView({
  sheet,
  onCast,
  onUseResource,
  onUseAttack,
}: {
  sheet: PlaySheet;
  onCast?: (spell: string) => void;
  /** Dragons only: tap to use (-1 back) one use of a counter. */
  onUseResource?: (id: string, delta: number) => void;
  /** Dragons only: tap Use to put this attack into the adventure's text box. */
  onUseAttack?: (attackName: string) => void;
}) {
  const cls = CLASSES[sheet.classId];
  const bg = BACKGROUNDS[sheet.backgroundId];
  const species = SPECIES[sheet.speciesId];
  const sc = sheet.spellcasting;
  const hitDice = sheet.hitDice[0];

  return (
    <div>
      {/* Header */}
      <div className="mb-4 rounded-xl border border-amber-400/40 bg-neutral-900 p-4">
        <h2 className="text-2xl font-bold text-amber-100">{sheet.name}</h2>
        <p className="text-sm text-neutral-300">
          {sheet.dragon
            ? `Level ${sheet.level} ${sheet.gender} ${AGES[sheet.dragon.age].name} ${COLORS[sheet.dragon.color].name} Dragon`
            : `Level ${sheet.level} ${sheet.gender} ${speciesLabel(sheet.speciesId, sheet.speciesOptionId)} ${cls.name}`}
        </p>
        <p className="text-xs text-neutral-400">
          {sheet.dragon
            ? `${sheet.size} Dragon / ${sheet.alignment}`
            : `${bg.name} background / ${sheet.size} ${species.creatureType} / ${sheet.alignment}`}
        </p>
        <p className="mt-1 text-xs text-neutral-500">
          Experience points: {sheet.xp} / Heroic Inspiration: {sheet.heroicInspiration ? "Yes" : "No"}
        </p>
        <details className="mt-1 text-xs text-neutral-400">
          <summary className="cursor-pointer text-amber-200 underline">What is Heroic Inspiration?</summary>
          <p className="mt-1">{HEROIC_INSPIRATION_TEXT}</p>
        </details>
      </div>

      {sheet.dragon && <DragonPanel sheet={sheet} />}
      {(sheet.traitPoints ?? 0) > 0 && (
        <div className="mb-4 rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-100">
          Trait Points saved: {sheet.traitPoints}. Spend them with the Trait button in the adventure screen.
        </div>
      )}

      {/* Core combat numbers */}
      <div className="mb-4 grid grid-cols-3 gap-2">
        <Stat label="Armor Class" value={sheet.armorClass} sub={sheet.shieldEquipped ? "Shield equipped" : "No shield"} />
        <Stat label="Initiative" value={fmt(sheet.initiative)} />
        <Stat
          label="Speed"
          value={`${sheet.speed} ft${Object.entries(sheet.otherSpeeds ?? {}).map(([k, v]) => `, ${k} ${v}`).join("")}`}
        />
        <Stat label="Proficiency" value={fmt(sheet.proficiencyBonus)} />
        <Stat label="Hit Points" value={`${sheet.hitPoints.current}/${sheet.hitPoints.max}`} sub={`Temp ${sheet.hitPoints.temporary}`} />
        <Stat
          label="Hit Dice"
          value={`${hitDice.total - hitDice.spent}d${hitDice.die}`}
          sub={`${hitDice.spent} spent`}
        />
      </div>

      <Panel title="Death saves, conditions">
        <p className="text-sm text-neutral-300">
          Successes {pips(sheet.deathSaves.successes, 3)} / Failures {pips(sheet.deathSaves.failures, 3)}
        </p>
        <p className="text-sm text-neutral-300">
          Conditions: {sheet.conditions.length ? sheet.conditions.join(", ") : "None"}
        </p>
      </Panel>

      {/* Abilities with saving throws and their skills */}
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200">
        Ability scores, saving throws, and skills
      </h3>
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        {ABILITY_KEYS.map((k: AbilityKey) => {
          const a = sheet.abilities[k];
          const mutant = sheet.speciesTraits.some((t) => t.name.startsWith("Mutant Look"));
          const skills = SKILL_KEYS.filter((s) => SKILLS[s].ability === k);
          return (
            <div key={k} className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
              <div className="flex items-baseline justify-between">
                <span className="font-semibold">{ABILITY_NAMES[k]}</span>
                <span className="text-2xl font-bold">{a.score}</span>
              </div>
              <div className="text-xs text-neutral-400">Modifier {fmt(a.modifier)}</div>
              {mutant && k === "cha" && (
                <div className="mt-1 rounded-md border border-amber-400/40 bg-amber-400/10 px-2 py-1 text-xs text-amber-200">
                  Mutant Look: -2 to Charisma checks with people who see your mutations (already included in Persuasion, Deception and Performance below).
                </div>
              )}
              <ul className="mt-2 space-y-1 text-sm">
                <li className={`flex justify-between ${a.saveProficient ? "text-amber-100" : "text-neutral-400"}`}>
                  <span>
                    {a.saveProficient ? "● " : "○ "}Saving Throw
                  </span>
                  <span>{fmt(a.saveBonus)}</span>
                </li>
                {skills.map((s) => {
                  const sk = sheet.skills[s];
                  return (
                    <li
                      key={s}
                      className={`flex justify-between ${sk.proficient ? "text-amber-100" : "text-neutral-400"}`}
                    >
                      <span>
                        {sk.expertise ? "◆ " : sk.proficient ? "● " : "○ "}
                        {SKILLS[s].name}
                        {mutant && (s === "persuasion" || s === "deception" || s === "performance") ? (
                          <span className="ml-1 text-xs text-amber-300">(Mutant Look -2)</span>
                        ) : null}
                      </span>
                      <span>{fmt(sk.bonus)}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
      <p className="mb-4 text-xs text-neutral-500">● proficient / ◆ expertise / ○ not proficient</p>

      <Panel title="Passive scores, senses, resistances">
        <p className="text-sm text-neutral-300">
          Passive Perception {sheet.passivePerception} / Insight {sheet.passiveInsight} / Investigation{" "}
          {sheet.passiveInvestigation}
        </p>
        <p className="text-sm text-neutral-300">Senses: {sheet.senses.length ? sheet.senses.join(", ") : "None special"}</p>
        <p className="text-sm text-neutral-300">
          Resistances: {sheet.resistances.length ? sheet.resistances.join(", ") : "None"}
        </p>
      </Panel>

      <Panel title="Weapons and damage">
        <ul className="space-y-1 text-sm text-neutral-300">
          {sheet.attacks.map((a) => (
            <li key={a.name} className="flex items-start gap-2">
              <span className="min-w-0 flex-1">
                {a.name}: {a.attackBonusOrSaveDC} to hit, {a.damage} {a.damageType}
                {a.mastery ? ` / Mastery: ${a.mastery}` : ""}
                {a.notes ? ` / ${a.notes}` : ""}
              </span>
              {sheet.dragon && onUseAttack && (
                <button
                  type="button"
                  onClick={() => onUseAttack(a.name)}
                  className="shrink-0 rounded-lg bg-amber-600 px-3 py-0.5 text-sm font-semibold text-neutral-950"
                >
                  Use
                </button>
              )}
            </li>
          ))}
        </ul>
        {!sheet.dragon && (
          <p className="mt-2 text-sm text-neutral-300">
            Weapon Mastery: {sheet.weaponMasteries.length ? sheet.weaponMasteries.join(", ") : "None chosen yet"}
          </p>
        )}
      </Panel>

      <Panel title="Class features">
        <FeatureList
          items={sheet.classFeatures.map((f) =>
            f.name === "Rage" && f.source === "Barbarian" && !sheet.dragon
              ? { ...f, description: rageSheetText(sheet.classLevels?.find((c) => c.classId === "barbarian")?.level ?? sheet.level) }
              : f,
          )}
        />
      </Panel>

      {!sheet.dragon && (
        <div className="mb-4 space-y-2">
          {(sheet.classLevels && sheet.classLevels.length > 0
            ? sheet.classLevels
            : [{ classId: sheet.classId, level: sheet.level, subclass: sheet.subclass }]
          ).map((c) => (
            <div key={c.classId} className="space-y-2">
              <ClassJourney classId={c.classId} level={c.level} />
              {(c as { subclass?: string }).subclass ? (
                <SubclassJourney classId={c.classId} subclass={(c as { subclass?: string }).subclass as string} level={c.level} />
              ) : null}
            </div>
          ))}
        </div>
      )}

      <Panel title="Species traits">
        <FeatureList items={sheet.speciesTraits} />
      </Panel>

      <Panel title="Feats">
        <FeatureList items={sheet.feats} />
      </Panel>

      <Panel title="Equipment training and proficiencies">
        <p className="text-sm text-neutral-300">
          Armor training: Light {sheet.armorTraining.light ? "●" : "○"} / Medium{" "}
          {sheet.armorTraining.medium ? "●" : "○"} / Heavy {sheet.armorTraining.heavy ? "●" : "○"} / Shields{" "}
          {sheet.armorTraining.shields ? "●" : "○"}
        </p>
        <p className="text-sm text-neutral-300">Weapons: {sheet.weaponProficiencies.join(", ")}</p>
        <p className="text-sm text-neutral-300">Tools: {sheet.toolProficiencies.join(", ")}</p>
      </Panel>

      <Panel title="Notable equipment">
        <p className="text-sm text-neutral-300">
          Magic item attunement: {sheet.attunedItems.length} of 3
          {sheet.attunedItems.length ? ` (${sheet.attunedItems.join(", ")})` : ""}
        </p>
        <p className="mt-2 text-sm text-neutral-300">
          Coins: CP {sheet.coins.cp} / SP {sheet.coins.sp} / EP {sheet.coins.ep} / GP {sheet.coins.gp} / PP{" "}
          {sheet.coins.pp}
        </p>
      </Panel>

      {resourcesFor(sheet).length > 0 && (
        <Panel title="Class resources">
          <ul className="space-y-3 text-sm text-neutral-300">
            {resourcesFor(sheet).map((r) => {
              const description = resourceDescription(sheet, r.name);
              return (
                <li key={r.id}>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-semibold text-neutral-100">{r.name}</span>
                    <span>
                      {r.max <= 12 ? `${pips(r.max - r.used, r.max)} ` : ""}({r.max - r.used} of {r.max} available)
                    </span>
                    {onUseResource && (
                      <span className="inline-flex gap-1 align-middle">
                        <button
                          type="button"
                          disabled={r.used >= r.max}
                          onClick={() => onUseResource(r.id, 1)}
                          className="rounded border border-amber-400/60 px-2 py-0.5 text-xs text-amber-100 disabled:opacity-40"
                        >
                          Use
                        </button>
                        <button
                          type="button"
                          disabled={r.used <= 0}
                          onClick={() => onUseResource(r.id, -1)}
                          className="rounded border border-neutral-600 px-2 py-0.5 text-xs text-neutral-300 disabled:opacity-40"
                        >
                          {r.id === "dragon-breath" ? "Recharged" : "Give back"}
                        </button>
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-neutral-500">Returns: {rechargeLabel(r.recharge)}</div>
                  {description && <p className="mt-1 text-xs text-neutral-400">{description}</p>}
                </li>
              );
            })}
          </ul>
        </Panel>
      )}

      {sc && (
        <Panel title="Spellcasting">
          <p className="text-sm text-neutral-300">
            Ability: {ABILITY_NAMES[sc.ability]} / Modifier {fmt(sc.modifier)} / Save DC {sc.saveDC} / Attack{" "}
            {fmt(sc.attackBonus)}
          </p>
          <ul className="mt-1 text-sm text-neutral-300">
            {([1, 2, 3, 4, 5, 6, 7, 8, 9] as const)
              .filter((l) => sc.slots[l].total > 0)
              .map((l) => (
                <li key={l}>
                  Level {l} slots: {pips(sc.slots[l].total - sc.slots[l].expended, sc.slots[l].total)} (
                  {sc.slots[l].total - sc.slots[l].expended} of {sc.slots[l].total} available)
                </li>
              ))}
          </ul>
          {sc.spells.length > 0 && <SheetSpellList spells={sc.spells} onCast={onCast} />}
        </Panel>
      )}

      <Panel title="Languages">
        <p className="text-sm text-neutral-300">{sheet.languages.join(", ")} (two more to choose later)</p>
      </Panel>

      {sheet.backstoryAndPersonality && (
        <Panel title="Backstory and personality">
          <p className="whitespace-pre-wrap text-sm text-neutral-300">{sheet.backstoryAndPersonality}</p>
        </Panel>
      )}
      {(sheet.appearance || (sheet.appearanceNotes?.length ?? 0) > 0) && (
        <Panel title="Appearance">
          {sheet.appearance && (
            <p className="whitespace-pre-wrap text-sm text-neutral-300">{sheet.appearance}</p>
          )}
          {sheet.appearanceNotes && sheet.appearanceNotes.length > 0 && (
            <div className="mt-3">
              <div className="text-xs uppercase tracking-wide text-neutral-400">Changes since creation</div>
              <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-neutral-300">
                {sheet.appearanceNotes.map((n, i) => (
                  <li key={`${i}-${n}`}>{n}</li>
                ))}
              </ul>
            </div>
          )}
        </Panel>
      )}
    </div>
  );
}
