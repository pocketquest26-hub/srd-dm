"use client";

import { useState } from "react";
import type { Campaign } from "@/lib/campaign";
import type { FeatureEntry } from "@/lib/srd-data";
import { rechargeLabel, resourcesFor, type ResourceStatus } from "@/lib/resources";

/** Features that are only rules text, never something you "use". */
const ALWAYS_PASSIVE = /^(spellcasting|pact magic|weapon mastery|unarmored defense|mutant look|subclass:|growth perks|attunement slots|immunities|hoard bonus)/i;

/** Words that mean the feature is something you choose to do (an action, a reaction, a limited use). */
const ACTIVE =
  /\b(as a|as an|use a|using a)\s+(bonus action|action|magic action|reaction|utility action)|\b(bonus action|magic action|reaction|utility action)\b|\bonce per (long|short) rest|\bper (long|short) rest\b|\benter a\b|\bUses:|\bwithout (expending|using) a spell slot|\byou can (attack recklessly|expend|spend|teleport|breathe|turn|fly|transform|shape|impose|add|use your|make a special)/i;

const norm = (v: string) => v.toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z0-9]+/g, " ").trim();

interface Row {
  key: string;
  name: string;
  source: string;
  description: string;
  resource?: ResourceStatus;
  active: boolean;
}

function buildRows(campaign: Campaign): Row[] {
  const sheet = campaign.character_sheet;
  const groups: { list: FeatureEntry[]; source: string }[] = [
    { list: sheet.classFeatures ?? [], source: "Class" },
    { list: sheet.speciesTraits ?? [], source: "Species" },
    { list: sheet.feats ?? [], source: "Feat" },
  ];
  const resources = resourcesFor(sheet);
  const taken = new Set<string>();
  const rows: Row[] = [];

  for (const g of groups) {
    for (const f of g.list) {
      const fn = norm(f.name);
      const res = resources.find((r) => !taken.has(r.id) && (norm(r.name) === fn || (fn.length > 3 && norm(r.name).startsWith(fn + " "))));
      if (res) taken.add(res.id);
      const active = Boolean(res) || (!ALWAYS_PASSIVE.test(f.name) && ACTIVE.test(f.description));
      const src = f.source && /background/i.test(f.source) ? "Background" : g.source;
      rows.push({ key: `${g.source}-${f.name}`, name: f.name, source: src, description: f.description, resource: res, active });
    }
  }
  // Counters that have no matching feature line (lineage spells, Wild Shape, dragon perks...) still get a row.
  for (const r of resources) {
    if (taken.has(r.id)) continue;
    rows.push({ key: `res-${r.id}`, name: r.name, source: "Ability", description: `Limited use. Returns: ${rechargeLabel(r.recharge)}.`, resource: r, active: true });
  }
  return rows;
}

function Counter({ r }: { r: ResourceStatus }) {
  const left = r.max - r.used;
  return (
    <span className="ml-2 shrink-0 text-xs text-amber-200" title={`${left} of ${r.max} left`}>
      {r.max <= 6 ? Array.from({ length: r.max }, (_, i) => (i < left ? "●" : "○")).join("") : `${left}/${r.max}`}
    </span>
  );
}

export default function Abilities({ campaign, onUse }: { campaign: Campaign; onUse: (name: string) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [showPassive, setShowPassive] = useState(false);
  const rows = buildRows(campaign);
  const active = rows.filter((r) => r.active);
  const passive = rows.filter((r) => !r.active);

  const renderRow = (row: Row) => {
    const isOpen = open === row.key;
    const spent = row.resource ? row.resource.used >= row.resource.max : false;
    return (
      <li key={row.key}>
        <div className="flex items-stretch gap-2">
          <button
            type="button"
            aria-expanded={isOpen}
            onClick={() => setOpen(isOpen ? null : row.key)}
            className={`flex min-w-0 flex-1 items-center justify-between rounded-lg border px-3 py-2 text-left text-sm ${
              isOpen ? "border-amber-400/70 bg-amber-400/10" : "border-neutral-700 hover:border-amber-400/70"
            } ${spent ? "text-neutral-500" : "text-neutral-100"}`}
          >
            <span className="min-w-0 break-words">
              {row.name}
              <span className="ml-2 text-xs text-neutral-500">{row.source}</span>
            </span>
            <span className="ml-2 flex shrink-0 items-center text-xs text-neutral-500">
              {row.resource && <Counter r={row.resource} />}
              <span className="ml-2">{isOpen ? "▲" : "▼"}</span>
            </span>
          </button>
          {row.active && (
            <button
              type="button"
              disabled={spent}
              onClick={() => onUse(row.name)}
              className="shrink-0 rounded-lg bg-amber-400 px-4 text-sm font-bold text-neutral-950 disabled:bg-neutral-800 disabled:text-neutral-600"
            >
              Use
            </button>
          )}
        </div>
        {isOpen && (
          <div className="mt-1 rounded-lg border border-neutral-800 bg-neutral-950 p-3 text-sm text-neutral-300">
            <p className="whitespace-pre-wrap leading-relaxed">{row.description}</p>
            {row.resource && (
              <p className="mt-2 text-xs text-amber-200">
                {row.resource.max - row.resource.used} of {row.resource.max} uses left · Returns: {rechargeLabel(row.resource.recharge)}
              </p>
            )}
          </div>
        )}
      </li>
    );
  };

  return (
    <div>
      <section className="mb-4 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-200">Abilities</h3>
        <p className="mb-2 text-xs text-neutral-500">Tap an ability to read what it does. Use puts it in your message.</p>
        {active.length === 0 ? (
          <p className="text-sm text-neutral-500">No abilities you can activate yet.</p>
        ) : (
          <ul className="space-y-1">{active.map(renderRow)}</ul>
        )}
      </section>
      {passive.length > 0 && (
        <section className="mb-4 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
          <button
            type="button"
            onClick={() => setShowPassive((v) => !v)}
            aria-expanded={showPassive}
            className="flex w-full items-center justify-between text-xs font-semibold uppercase tracking-wide text-amber-200"
          >
            <span>Always-on traits ({passive.length})</span>
            <span>{showPassive ? "▲" : "▼"}</span>
          </button>
          {showPassive && <ul className="mt-2 space-y-1">{passive.map(renderRow)}</ul>}
        </section>
      )}
    </div>
  );
}
