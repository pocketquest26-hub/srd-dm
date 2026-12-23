/**
 * lib/dm-view.ts
 *
 * The Dungeon Master does not need to see everything the player sees. These functions build a
 * shorter copy of the character sheet and the campaign notes, used ONLY inside the AI prompt to
 * save money. The full sheet and notes stay as they are for the player and in the database.
 */

import type { Campaign, CampaignNotes, PlaySheet } from "@/lib/campaign";
import { CUSTOM_SUBCLASSES } from "@/lib/custom-subclasses";

type Rec = Record<string, unknown>;

function isRec(v: unknown): v is Rec {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function asArray(v: unknown): unknown[] {
  return Array.isArray(v) ? v : [];
}

function str(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function num(v: unknown): number {
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
}

function signed(n: number): string {
  return n >= 0 ? `+${n}` : `${n}`;
}

function clip(s: string, max: number): string {
  const t = s.trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

const SKILL_LABELS: Record<string, string> = {
  acrobatics: "Acrobatics",
  animalHandling: "Animal Handling",
  arcana: "Arcana",
  athletics: "Athletics",
  deception: "Deception",
  history: "History",
  insight: "Insight",
  intimidation: "Intimidation",
  investigation: "Investigation",
  medicine: "Medicine",
  nature: "Nature",
  perception: "Perception",
  performance: "Performance",
  persuasion: "Persuasion",
  religion: "Religion",
  sleightOfHand: "Sleight of Hand",
  stealth: "Stealth",
  survival: "Survival",
};

/** Names of features whose full text the AI must see (the game's own original subclasses). */
const CUSTOM_SOURCES = new Set([...CUSTOM_SUBCLASSES.map((s) => s.name.toLowerCase()), "monster hybrid"]);

function featureLines(list: unknown): string[] {
  const out: string[] = [];
  for (const raw of asArray(list)) {
    if (!isRec(raw)) continue;
    const name = str(raw.name);
    if (!name) continue;
    const source = str(raw.source);
    const description = str(raw.description);
    if (CUSTOM_SOURCES.has(source.toLowerCase()) && description) out.push(`${name} (${source}): ${description}`);
    else out.push(name);
  }
  return out;
}

function spellcastingView(raw: unknown): Rec | undefined {
  if (!isRec(raw)) return undefined;
  const view: Rec = {};
  const ability = str(raw.ability);
  if (ability) view.ability = ability.toUpperCase();
  view.saveDC = num(raw.saveDC);
  view.attackBonus = signed(num(raw.attackBonus));

  const slots: string[] = [];
  if (isRec(raw.slots)) {
    for (let level = 1; level <= 9; level++) {
      const s = raw.slots[String(level)];
      if (!isRec(s)) continue;
      const total = num(s.total);
      if (total <= 0) continue;
      slots.push(`L${level} ${Math.max(0, total - num(s.expended))}/${total}`);
    }
  }
  if (slots.length > 0) view.slotsRemaining = slots.join(", ");

  const cantrips: string[] = [];
  const ready: Record<string, string[]> = {};
  const notReady: string[] = [];
  for (const raw2 of asArray(raw.spells)) {
    if (!isRec(raw2)) continue;
    const name = str(raw2.name);
    if (!name) continue;
    const level = num(raw2.level);
    if (level === 0) {
      cantrips.push(name);
    } else if (raw2.prepared === false) {
      notReady.push(raw2.ritual === true ? `${name} (ritual)` : name);
    } else {
      const key = `L${level}`;
      (ready[key] ??= []).push(name);
    }
  }
  if (cantrips.length > 0) view.cantrips = cantrips.join(", ");
  const readyLines = Object.keys(ready).map((k) => `${k}: ${ready[k].join(", ")}`);
  if (readyLines.length > 0) view.castable = readyLines.join("; ");
  if (notReady.length > 0) {
    view.inSpellbookNotPrepared = notReady.join(", ") + " (only (ritual) ones can be cast, as rituals)";
  }
  return view;
}


/** One gear item as a short line for the AI. */
export function gearLine(e: Rec): string {
  const qty = num(e.quantity);
  const bits = [str(e.name)];
  if (qty > 1) bits.push(`x${qty}`);
  if (e.equipped === true) bits.push("[equipped]");
  if (e.forStore === true) bits.push("[to store at camp]");
  if (e.forSale === true) bits.push(typeof e.markQty === "number" && e.markQty < qty ? `[${e.markQty} for sale]` : "[for sale]");
  if (str(e.storedIn)) bits.push(`(in ${str(e.storedIn)})`);
  if (str(e.tiedAt)) bits.push(`(tied at ${str(e.tiedAt)})`);
  const notes = str(e.notes);
  const details = e.equipped === true ? str(e.details) : "";
  const extra = [notes ? clip(notes, 80) : "", details ? clip(details, 160) : ""].filter(Boolean).join(" | ");
  return extra ? `${bits.join(" ")} - ${extra}` : bits.join(" ");
}

// Words in the player's message that call for the whole pack (looting, shopping, sorting gear).
const OPEN_PACK = /\b(loot|search|strip|inventory|backpack|pack|sell|buy|shop|trade|barter|store|hoard|stash|divide|split|share|distribute|hand (?:out|over)|give|swap|equip|unequip|put away|drop|what (?:do|have)|everything|all (?:my|our|the)|check (?:my|our)|list|gear|supplies|camp)\b/i;
// Everyday actions and the kind of item they usually need.
const ACTION_ITEMS: { when: RegExp; items: RegExp }[] = [
  { when: /\b(lock|locked|pick|unlock|lockpick|trap|disarm)\b/i, items: /thieves|lockpick|key|tools/i },
  { when: /\b(pry|prise|force|crowbar|lever|wedge|break open|open the (?:crate|chest|door|gate))\b/i, items: /crowbar|hammer|piton|axe/i },
  { when: /\b(climb|rope|descend|rappel|lower|haul|scale|cliff|wall|cross the)\b/i, items: /rope|piton|grappl|hook|ladder|chain/i },
  { when: /\b(dark|light|torch|lantern|candle|cave|tunnel|crypt|mine|ignite|fire|burn|camp)\b/i, items: /torch|lantern|candle|tinder|flint|oil|lamp/i },
  { when: /\b(eat|food|meal|hungry|ration|cook|feast|stew)\b/i, items: /ration|food|bread|meat|cheese|jerky|spice|mess kit|cooking/i },
  { when: /\b(drink|water|thirst|waterskin|canteen|refill)\b/i, items: /waterskin|flask|canteen|water|wine|ale/i },
  { when: /\b(sleep|rest|bed|bedroll|tent|camp|night)\b/i, items: /bedroll|tent|blanket|bedding/i },
  { when: /\b(heal|bandage|treat|stabili[sz]e|wound|potion|medicine|poison|antidote|bleed)\b/i, items: /healer|potion|bandage|salve|antitoxin|herbalism|kit/i },
  { when: /\b(read|write|map|scroll|letter|note|ink|journal|sign)\b/i, items: /ink|quill|parchment|paper|journal|scroll|map|book|letter/i },
  { when: /\b(swim|boat|row|raft|river|sail|ferry)\b/i, items: /rope|boat|oar|raft|pole/i },
  { when: /\b(mount|ride|horse|saddle|tack|reins|stable)\b/i, items: /saddle|bridle|tack|horse|pony|mule|stable|feed/i },
  { when: /\b(dig|shovel|bury|grave|excavate|mine)\b/i, items: /shovel|pick|spade|trowel/i },
  { when: /\b(fish|net|hook|bait|trap(?:ped)? (?:an )?animal|snare)\b/i, items: /fishing|net|snare|trap|hook/i },
  { when: /\b(disguise|forge|forged|cosmetic|costume|mask)\b/i, items: /disguise|forgery|costume|mask|paint/i },
  { when: /\b(play|music|song|sing|lute|drum|flute|perform)\b/i, items: /lute|drum|flute|horn|pipes|lyre|viol|instrument/i },
  { when: /\b(smith|forge|craft|repair|mend|sharpen|whet|carve|brew|cook)\b/i, items: /tool|hammer|whetstone|kit|anvil|needle|thread/i },
];

/**
 * Which gear to show the AI this turn. Always: what is equipped and ammunition. Also: items the player's message names,
 * items the action usually needs (lockpicks to pick a lock, a rope to climb), and the whole pack when the message is about
 * looting, shopping or sorting gear (or a buyer is open). Everything else is only counted.
 */
export function gearForTurn(items: unknown, playerText: string, tradeOpen: boolean): { shown: Rec[]; hidden: number } {
  const all = asArray(items).filter(isRec);
  const said = playerText.toLowerCase();
  const wantsAll = tradeOpen || OPEN_PACK.test(playerText);
  const needed = ACTION_ITEMS.filter((a) => a.when.test(playerText)).map((a) => a.items);
  const named = (name: string) => name.toLowerCase().split(/[^a-z]+/).some((w) => w.length >= 4 && said.includes(w));
  const shown = all.filter((e) => {
    const name = str(e.name);
    if (wantsAll || e.equipped === true || str(e.tiedAt)) return true;
    if (str(e.category) === "Ammunition" || /arrow|bolt|bullet|dart/i.test(name)) return true;
    return named(name) || needed.some((re) => re.test(name));
  });
  return { shown, hidden: all.length - shown.length };
}

/** The character sheet as the AI sees it: same facts, far fewer words. */
export function sheetForDm(sheet: PlaySheet, withEquipment = true): Rec {
  const s = sheet as unknown as Rec;
  const view: Rec = {};

  // Plain identity and numbers: copy across anything not handled below.
  const handled = new Set([
    "id",
    "size",
    "creatureType",
    "abilities",
    "skills",
    "spellcasting",
    "feats",
    "classFeatures",
    "speciesTraits",
    "equipment",
    "loadouts",
    "activeLoadout",
    "attacks",
    "coins",
    "hitPoints",
    "hitDice",
    "deathSaves",
    "exhaustionLevel",
    "armorTraining",
    "passiveInsight",
    "passiveInvestigation",
    "resourceUsed", // listed separately in the prompt
    "heroicInspiration",
    "shieldEquipped",
  ]);
  for (const key of Object.keys(s)) {
    if (handled.has(key)) continue;
    const v = s[key];
    if (v === null || v === undefined || v === "" || v === false) continue;
    if (Array.isArray(v) && v.length === 0) continue;
    if (isRec(v) && Object.keys(v).length === 0) continue;
    view[key] = v;
  }

  if (isRec(s.abilities)) {
    const abilities: Rec = {};
    for (const key of ["str", "dex", "con", "int", "wis", "cha"]) {
      const a = s.abilities[key];
      if (!isRec(a)) continue;
      abilities[key.toUpperCase()] =
        `${num(a.score)} (${signed(num(a.modifier))}), save ${signed(num(a.saveBonus))}${a.saveProficient === true ? " proficient" : ""}`;
    }
    view.abilities = abilities;
  }

  if (isRec(s.skills)) {
    const parts: string[] = [];
    for (const key of Object.keys(SKILL_LABELS)) {
      const sk = s.skills[key];
      if (!isRec(sk)) continue;
      const mark = sk.expertise === true ? " (expertise)" : sk.proficient === true ? " (proficient)" : "";
      parts.push(`${SKILL_LABELS[key]} ${signed(num(sk.bonus))}${mark}`);
    }
    view.skills = parts.join(", ");
  }

  if (isRec(s.hitPoints)) {
    const hp = s.hitPoints;
    view.hitPoints = `${num(hp.current)}/${num(hp.max)}${num(hp.temporary) > 0 ? ` (+${num(hp.temporary)} temporary)` : ""}`;
  }
  const dice = asArray(s.hitDice)
    .filter(isRec)
    .map((d) => `d${num(d.die)}: ${Math.max(0, num(d.total) - num(d.spent))}/${num(d.total)}`);
  if (dice.length > 0) view.hitDiceRemaining = dice.join(", ");

  if (isRec(s.deathSaves) && (num(s.deathSaves.successes) > 0 || num(s.deathSaves.failures) > 0)) {
    view.deathSaves = `${num(s.deathSaves.successes)} successes, ${num(s.deathSaves.failures)} failures`;
  }
  if (num(s.exhaustionLevel) > 0) view.exhaustionLevel = num(s.exhaustionLevel);
  if (s.heroicInspiration === true) view.heroicInspiration = true;
  if (s.shieldEquipped === true) view.shieldEquipped = true;
  view.passivePerception = num(s.passivePerception);

  if (isRec(s.armorTraining)) {
    const trained = Object.keys(s.armorTraining).filter((k) => (s.armorTraining as Rec)[k] === true);
    if (trained.length > 0) view.armorTraining = trained.join(", ");
  }

  if (isRec(s.coins)) {
    const c = s.coins;
    const coins = (["pp", "gp", "ep", "sp", "cp"] as const)
      .filter((k) => num(c[k]) > 0)
      .map((k) => `${num(c[k])} ${k}`);
    view.coins = coins.length > 0 ? coins.join(", ") : "none";
  }

  const attacks = asArray(s.attacks)
    .filter(isRec)
    .map((a) => `${str(a.name)}: ${str(a.attackBonusOrSaveDC)}, ${str(a.damage)} ${str(a.damageType)}`.trim());
  if (attacks.length > 0) view.attacks = attacks;

  const equipment = withEquipment ? asArray(s.equipment).filter(isRec).map(gearLine) : [];
  if (equipment.length > 0) view.equipment = equipment;
  const loadouts = asArray(s.loadouts)
    .filter(isRec)
    .map((l) => `${str(l.name)}: ${asArray(l.items).map((i) => str(i)).filter(Boolean).join(", ")}`);
  if (loadouts.length > 0) {
    view.loadouts = loadouts;
    if (str(s.activeLoadout)) view.activeLoadout = str(s.activeLoadout);
  }

  const feats = featureLines(s.feats);
  if (feats.length > 0) view.feats = feats;
  const classFeatures = featureLines(s.classFeatures);
  if (classFeatures.length > 0) view.classFeatures = classFeatures;
  const speciesTraits = featureLines(s.speciesTraits);
  if (speciesTraits.length > 0) view.speciesTraits = speciesTraits;

  const spellcasting = spellcastingView(s.spellcasting);
  if (spellcasting) view.spellcasting = spellcasting;

  return view;
}

/** True for notes about nameless, passing characters ("Shepherd's wife (unnamed)", "the guard"). */
export function isMinorNpcTitle(title: string): boolean {
  const t = title.trim();
  if (/unnamed|unknown/i.test(t)) return true;
  return /^(the|a|an|two|three|four|some|several)\s/i.test(t);
}

function sameName(a: string, b: string): boolean {
  const x = a.trim().toLowerCase();
  const y = b.trim().toLowerCase();
  if (!x || !y) return false;
  return x === y || x.startsWith(`${y} `) || x.startsWith(`${y},`) || y.startsWith(`${x} `);
}

/** Keeps the Key NPCs list short: no nameless extras, nobody who is travelling with the party. */
export function tidyNpcs(npcs: { title: string; details: string }[], partyNames: string[]) {
  return npcs.filter((n) => !isMinorNpcTitle(n.title) && !partyNames.some((p) => sameName(n.title, p)));
}

const DM_VIEW_EVENTS = 10;
const DM_VIEW_NPCS = 15;

/** The campaign notes as the AI sees them: key people, important items, and the latest big events. */
export function notesForDm(campaign: Campaign): Rec {
  const notes: CampaignNotes = campaign.notes;
  const partyNames = (notes.companions ?? []).filter((c) => c.inParty).map((c) => c.sheet.name);
  const npcs = tidyNpcs(notes.npcs ?? [], partyNames)
    .slice(-DM_VIEW_NPCS)
    .map((n) => `${n.title}: ${clip(n.details, 260)}`);
  const items = (notes.items ?? []).map((i) => `${i.title}: ${clip(i.details, 200)}`);
  const events = (notes.events ?? [])
    .slice(-DM_VIEW_EVENTS)
    .map((e) => (e.details ? `${e.title}: ${clip(e.details, 160)}` : e.title));
  const view: Rec = {};
  if (npcs.length > 0) view.keyNpcs = npcs;
  if (items.length > 0) view.importantItems = items;
  if (events.length > 0) view.recentEvents = events;
  return view;
}
