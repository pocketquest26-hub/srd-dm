/**
 * lib/attack-audit.ts
 *
 * Checks a finished narration against the dice it shows. The AI sometimes writes a miss for a high roll
 * or a hit for a natural 1; this finds those so the turn can be rewritten before the player sees it.
 * Only certain cases are flagged:
 *  - a natural 1 followed by damage (a natural 1 always misses)
 *  - a natural 20 with no damage after it (a natural 20 always hits)
 *  - an enemy attack (a roll with no ability tag such as STR or Prof) against the player's known AC:
 *    a total at or above AC must deal damage, and a lower total must not.
 */

const TOKEN = /⟦([^⟧]*)⟧/g;
const D20 = /^(.*?):\s*(\d+)\/20(?:\s*([+-][^=]*?))?(?:\s*=\s*(-?\d+))?\s*$/;
const ABILITY_TAG = /\((?:STR|DEX|CON|INT|WIS|CHA|Prof|Spell|Rage)[^)]*\)/i;
const DAMAGE_WORDS = /damage|burn|chill|smite|sneak|\b\d+\/(?:4|6|8|10|12)\b/i;

interface Tok {
  label: string;
  die: number;
  total: number | null;
  index: number;
  isAttack: boolean;
  hasAbility: boolean;
}

export function auditAttacks(
  text: string,
  playerAc: number | null,
  foe?: { ac: number | null; attackNames: string[] },
): string[] {
  const problems: string[] = [];
  const toks: { raw: string; at: number; end: number }[] = [];
  for (const m of text.matchAll(TOKEN)) toks.push({ raw: m[1], at: m.index ?? 0, end: (m.index ?? 0) + m[0].length });

  const attacks: Tok[] = [];
  const kinds: ("attack" | "damage" | "other")[] = [];
  toks.forEach((t, i) => {
    const m = D20.exec(t.raw);
    if (m && /attack|strike/i.test(m[1]) && !/damage/i.test(m[1])) {
      kinds.push("attack");
      attacks.push({
        label: m[1].trim(),
        die: Number(m[2]),
        total: m[4] !== undefined ? Number(m[4]) : null,
        index: i,
        isAttack: true,
        hasAbility: ABILITY_TAG.test(m[3] ?? ""),
      });
    } else if (DAMAGE_WORDS.test(t.raw) && !m) {
      kinds.push("damage");
    } else {
      kinds.push("other");
    }
  });

  attacks.forEach((a, n) => {
    const stop = n + 1 < attacks.length ? attacks[n + 1].index : kinds.length;
    let dealt = false;
    for (let i = a.index + 1; i < stop; i++) if (kinds[i] === "damage") dealt = true;

    const segStart = toks[a.index].end;
    const segEnd = n + 1 < attacks.length ? toks[attacks[n + 1].index].at : text.length;
    const proseDamage = /\b\d+\s+(?:points? of\s+)?(?:\w+\s+)?damage\b/i.test(text.slice(segStart, segEnd));

    if (a.die === 1 && (dealt || proseDamage)) {
      problems.push(`"${a.label}" rolled a natural 1, which always misses, but the narration deals damage after it.`);
    } else if (a.die === 20 && !dealt) {
      problems.push(`"${a.label}" rolled a natural 20, which always hits, but there is no damage roll after it.`);
    } else if (a.die !== 20 && a.hasAbility && a.total !== null && a.total >= 21 && !dealt) {
      problems.push(`"${a.label}" totals ${a.total}, which beats almost any Armor Class (the highest ordinary one is 20), but the narration shows no damage. Narrate it as a hit with a damage roll.`);
    } else if (!a.hasAbility && a.total === null && a.die !== 1 && a.die !== 20) {
      problems.push(`"${a.label}" is shown as a bare d20 with no attack bonus, so it cannot be compared with Armor Class. Show the attacker's real attack bonus as a number (for example 8/20+4=12), compare the total to the target's Armor Class${playerAc !== null ? ` (the player's is ${playerAc})` : ""}, and only roll damage and narrate a hit if the total is at or above it.`);
    } else if (
      foe &&
      foe.ac !== null &&
      a.total !== null &&
      a.die !== 1 &&
      a.die !== 20 &&
      foe.attackNames.some((n) => n.length > 2 && a.label.toLowerCase().includes(n))
    ) {
      const shouldHit = a.total >= foe.ac;
      if (shouldHit && !dealt) {
        problems.push(`"${a.label}" totals ${a.total} against the foe's recorded Armor Class ${foe.ac} (see FOES IN THIS FIGHT), so it HITS and needs a damage roll. Do not narrate a miss unless the story has changed its Armor Class (cover, a raised shield) and you say so.`);
      } else if (!shouldHit && dealt) {
        problems.push(`"${a.label}" totals ${a.total} against the foe's recorded Armor Class ${foe.ac} (see FOES IN THIS FIGHT), so it MISSES; remove the damage.`);
      }
    } else if (playerAc !== null && !a.hasAbility && a.total !== null && a.die !== 1 && a.die !== 20) {
      const shouldHit = a.total >= playerAc;
      if (shouldHit && !dealt) {
        problems.push(`"${a.label}" totals ${a.total} against the player's Armor Class ${playerAc}, so it hits and needs a damage roll, but the narration shows no damage.`);
      } else if (!shouldHit && dealt) {
        problems.push(`"${a.label}" totals ${a.total} against the player's Armor Class ${playerAc}, so it misses, but the narration deals damage.`);
      }
    }
  });
  return problems;
}

/** Flags narration that calls the player's character by name instead of "you" (dialogue is ignored). */
export function auditPointOfView(text: string, characterName: string | null | undefined): string[] {
  const name = (characterName ?? "").trim();
  if (name.length < 3) return [];
  const outsideQuotes = text.replace(/"[^"]*"/g, " ").replace(/\u201c[^\u201d]*\u201d/g, " ");
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (!new RegExp(`\\b${escaped}\\b`, "i").test(outsideQuotes)) return [];
  return [
    `The narration calls the player's character "${name}" (or he/she) instead of "you". Rewrite so the player's character is always "you" and "your"; the name appears only inside other characters' spoken dialogue.`,
  ];
}

/** Flags narration that talks about the dice or numbers themselves instead of telling the story. */
export function auditRollTalk(text: string): string[] {
  const prose = text.replace(/\u27e6[^\u27e7]*\u27e7/g, " ");
  const pattern =
    /\b(the|your|that|this|his|her|their) (total|roll|rolls|dice|die|d20|modifier|result of the (roll|check|save))\b|\b(natural|nat) (1|20|one|twenty)\b|\bDC\b|\b(roll|rolled|total|check|save) (of|is|was|came to|comes to) \d|\b(the|your) (check|save|saving throw) (succeeds|succeeded|fails|failed|passes|passed|holds|is enough|was enough)\b|\bis enough\b/i;
  const m = pattern.exec(prose);
  if (!m) return [];
  return [
    `The narration talks about the dice or numbers ("${m[0]}"). Never mention rolls, totals, DCs, modifiers or the check or save itself in the prose. The roll token already shows the numbers. Tell only what happens in the story, shaped by the result (success, failure, how close it was), as if the characters could not see any dice.`,
  ];
}

/**
 * Checks the DM's declared turn order (report_turn.round_order) against the Initiative rolls shown in the narration:
 * the same numbers, highest first, everyone present, and every party ally taking a turn.
 */
export function auditRoundOrder(text: string, roundOrder: unknown, allyNames: string[], playerName: string): string[] {
  const tokens: { name: string; total: number }[] = [];
  const re = /\u27e6Initiative(?: \(([^)]*)\))?:\s*(\d+)\/20([^\u27e7]*)\u27e7/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const eq = /=\s*(\d+)/.exec(m[3] ?? "");
    tokens.push({ name: (m[1] ?? "You").trim() || "You", total: eq ? Number(eq[1]) : Number(m[2]) });
  }
  if (tokens.length === 0) return [];
  const fix = "Fill round_order with one entry per combatant in turn order (highest Initiative first): name, initiative, and the action that combatant takes this round (carry out exactly what the player told each ally to do), then narrate the round in that same order, with nobody skipped.";
  if (!Array.isArray(roundOrder) || roundOrder.length === 0) return [`Initiative was rolled but round_order is missing. ${fix}`];
  const entries = roundOrder
    .map((e) => (e && typeof e === "object" ? (e as Record<string, unknown>) : {}))
    .map((e) => ({ name: String(e.name ?? "").trim(), init: Number(e.initiative), action: String(e.action ?? "").trim() }));
  const problems: string[] = [];
  const isPlayer = (n: string) => /^(you|player)$/i.test(n) || (playerName && n.toLowerCase() === playerName.toLowerCase());
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase() || (isPlayer(a) && isPlayer(b));
  for (let i = 1; i < entries.length; i++) {
    if (entries[i].init > entries[i - 1].init) {
      problems.push(`round_order is not highest Initiative first (${entries[i].name} ${entries[i].init} is listed after ${entries[i - 1].name} ${entries[i - 1].init}).`);
      break;
    }
  }
  for (const t of tokens) {
    const e = entries.find((x) => same(x.name, t.name));
    if (!e) problems.push(`${t.name} rolled Initiative but has no turn in round_order.`);
    else if (e.init !== t.total) problems.push(`${t.name}'s Initiative in round_order (${e.init}) does not match the roll shown (${t.total}).`);
  }
  for (const ally of allyNames) {
    const e = entries.find((x) => same(x.name, ally));
    if (!e || e.action.length < 3) problems.push(`${ally}, a party ally, has no action in round_order. Allies take a turn every round and follow the player's instructions.`);
  }
  return problems.length ? [`${problems.join(" ")} ${fix}`] : [];
}

/**
 * Catches a fight that runs without Initiative: either the DM filled in a round order but never rolled
 * Initiative, or attacks were made on two turns in a row and no Initiative shows in the recent story.
 */
export function auditInitiativeRolled(shown: string, roundOrder: unknown, recentDm: string[]): string[] {
  if (/\u27e6Initiative/i.test(shown)) return [];
  if (recentDm.slice(-12).some((t) => /\u27e6Initiative/i.test(t))) return [];
  const attack = /\u27e6[^\u27e7]*\bAttack[^\u27e7]*\u27e7/i;
  const filled = Array.isArray(roundOrder) && roundOrder.length > 0;
  const twoTurnsOfAttacks = attack.test(shown) && recentDm.length > 0 && attack.test(recentDm[recentDm.length - 1]);
  if (!filled && !twoTurnsOfAttacks) return [];
  return [
    "A fight is under way but no Initiative was rolled. Roll Initiative now with the roll_dice tool for the player, for each party ally and for each enemy creature (a d20 plus Dexterity modifier and any Initiative bonus), show each as an Initiative roll, tell the player the order in the narration (for example: Order: you 17, Mara 14, guards 11), fill round_order with everyone highest first, and then narrate this round in that order with nobody skipped. Every living enemy takes its turn.",
  ];
}

/**
 * Catches damage rolled twice for one hit with no explanation. The Savage Attacker feat really does let a hit
 * roll its weapon dice twice and keep either, so that is allowed when the narration names the feat.
 */
export function auditDuplicateDamage(shown: string): string[] {
  if (/savage attacker/i.test(shown)) return [];
  if (/\(second roll\)/i.test(shown)) {
    return ["The narration shows a second damage roll for one hit without naming a feat. A hit gets ONE weapon damage roll (plus separate extra dice for named features such as Sneak Attack, and double dice on a critical hit). The only exception is a character whose sheet lists the Savage Attacker feat: then label the two rolls with (Savage Attacker), say that the higher one is used, and add only that one to the damage. Otherwise remove the extra roll and recompute the result."];
  }
  const labels = [...shown.matchAll(/\u27e6([^\u27e7:]*?)\bDamage\b([^\u27e7:]*):/gi)].map((m) => `${m[1]}${m[2]}`.trim().toLowerCase());
  for (let i = 1; i < labels.length; i++) {
    if (labels[i] === labels[i - 1] && !/sneak|smite|divine|rage|hex|hunter|extra|bonus|fire|cold|acid|lightning|poison|radiant|necrotic|thunder|force|psychic/i.test(labels[i])) {
      return ["The same damage roll appears twice in a row for one attack. A hit gets ONE weapon damage roll. If the attacker has the Savage Attacker feat, label the two rolls (Savage Attacker) and use only the higher one; otherwise remove the duplicate and recompute the result."];
    }
  }
  return [];
}

/** Flags a turn whose narration says items or coins were taken but whose report recorded none. */
export function auditLootRecorded(text: string, report: unknown): string[] {
  const prose = text.replace(/\u27e6[^\u27e7]*\u27e7/g, " ");
  const verbs = "take|takes|took|pocket|pockets|pocketed|pick up|picks up|picked up|gather|gathers|gathered|collect|collects|collected|claim|claims|claimed|loot|loots|looted|strip|strips|stripped|pull|pulls|pulled|add|adds|added|tuck|tucks|tucked|stow|stows|stowed|slip|slips|slipped|keep|keeps|kept";
  const nouns = "coins?|gold|silver|copper|sword|dagger|crossbow|bolts|arrows|armor|jerkin|key|letter|potion|ring|amulet|scroll|purse|pouch|map|kit|rope|weapons?|gear|loot|bow|shield|torch|tools?";
  const acquired = new RegExp(`\\b(you|mara)\\b[^.\\n]{0,40}\\b(${verbs})\\b[^.\\n]{0,70}\\b(${nouns})\\b|\\b(to|into|in|inside) (your|the) (pack|purse|satchel|bag|pouches|inventory)\\b`, "i");
  if (!acquired.test(prose)) return [];
  const r = report && typeof report === "object" ? (report as Record<string, unknown>) : {};
  const cc = r.character_changes && typeof r.character_changes === "object" ? (r.character_changes as Record<string, unknown>) : {};
  const pc = r.party_changes && typeof r.party_changes === "object" ? (r.party_changes as Record<string, unknown>) : {};
  const hasList = (v: unknown) => Array.isArray(v) && v.length > 0;
  const coins = cc.coin_changes && typeof cc.coin_changes === "object" ? Object.values(cc.coin_changes as Record<string, unknown>).some((n) => Number(n) !== 0) : false;
  if (hasList(cc.equipment_changes) || coins || hasList(pc.gear) || hasList(pc.recruit)) return [];
  return [
    "The narration says items or coins were taken, found or looted, but nothing was recorded. Call report_turn again with the SAME rolls and record it now: character_changes.equipment_changes (add each item with SRD names and quantities) and character_changes.coin_changes for coins, or party_changes.gear for a companion. If nothing was really acquired, rewrite the narration so it does not say so.",
  ];
}


/** Flags a turn where the story names an item as taken (by anyone) but the report never records that item, even if other loot was recorded. */
export function auditLootItemsRecorded(text: string, report: unknown): string[] {
  const prose = text.replace(/\u27e6[^\u27e7]*\u27e7/g, " ");
  const verbs = /\b(?:take|takes|took|taken|pocket|pockets|pocketed|pick(?:s|ed)? up|gather(?:s|ed)?|collect(?:s|ed)?|claim(?:s|ed)?|loot(?:s|ed)?|strip(?:s|ped)?|pull(?:s|ed)?|tuck(?:s|ed)?|stow(?:s|ed)?|slip(?:s|ped)?|keep|keeps|kept|bundle[sd]?|carry|carries|carried|find|finds|found|recover(?:s|ed)?|sling(?:s)?|slung)\b/i;
  const skip = /\b(?:leave|leaves|left|stays?|stay|remains?|ignore[sd]?|not|never|no|without|still (?:lies|lie|hangs|hang|sits|stands|in the wall))\b/i;
  const nouns = ["cup", "goblet", "mug", "tankard", "shortsword", "longsword", "greatsword", "scimitar", "rapier", "dagger", "club", "mace", "spear", "axe", "cloak", "boots", "gloves", "clothes", "clothing", "tunic", "belt", "helm", "helmet", "shield", "tally", "ledger", "candle", "lantern", "flask", "mirror", "pendant", "locket", "brooch", "whistle", "dice", "cards", "signet"];
  const r = report && typeof report === "object" ? (report as Record<string, unknown>) : {};
  const cc = r.character_changes && typeof r.character_changes === "object" ? (r.character_changes as Record<string, unknown>) : {};
  const pc = r.party_changes && typeof r.party_changes === "object" ? (r.party_changes as Record<string, unknown>) : {};
  const recorded = JSON.stringify([cc.equipment_changes ?? [], pc.gear ?? [], pc.restore_gear ?? []]).toLowerCase().replace(/[\s_-]+/g, "");
  const missing = new Set<string>();
  for (const sentence of prose.split(/(?<=[.!?])\s+/)) {
    if (!verbs.test(sentence) || skip.test(sentence)) continue;
    const flat = sentence.toLowerCase();
    for (const n of nouns) {
      if (!new RegExp(`\\b${n}s?\\b|\\b${n.replace("shortsword", "short sword").replace("longsword", "long sword")}s?\\b`).test(flat)) continue;
      if (!recorded.includes(n)) missing.add(n);
    }
  }
  if (missing.size === 0) return [];
  return [
    `The narration says these were taken, but none of them is in the report: ${[...missing].join(", ")}. Call report_turn again with the SAME rolls and add every one with character_changes.equipment_changes (the player's pack) or party_changes.gear (a companion's own pack), with the exact quantity the story gave. Group items you narrated as a bundle (cloaks, boots, gloves, clothes) as separate items with quantities. If an item was really left behind, rewrite the narration so it says so.`,
  ];
}

/** Flags a turn where the player pays for something and it is handed over, but no item was added to the sheet. */
export function auditPurchaseRecorded(text: string, report: unknown): string[] {
  const prose = text.replace(/\u27e6[^\u27e7]*\u27e7/g, " ");
  const paid = /\b(?:count|counts|counted|pay|pays|paid|hand|hands|handed|push|pushes|pushed|slide|slides|slid|drop|drops|dropped|toss|tosses|tossed|lay|lays|laid|set|sets|place|places|placed)\b[^.\n]{0,50}\b(?:coins?|gold|silver|copper|gp|sp|cp|purse|sack of coins)\b/i;
  const handed = /\b(?:sweeps?|swept|slides?|slid|hands?|handed|passes|passed|pushes|pushed|gives?|gave|sets?|places?|placed|tosses|tossed|wraps?|wrapped|bundles?|bundled)\b[^.\n]{0,70}\b(?:toward|towards|across to|over to|to|into) (?:you|your (?:pack|claws|talons|harness))\b|\byou (?:take|collect|pick up|accept|stow|tuck|pack) (?:them|it|the|your|both|each)\b/i;
  // A plain purchase: "you buy ..." or "you pay 15 gp for the axes", even when the story never says the goods were handed over.
  const services = /\b(?:passage|crossing|toll|fare|ride|room|bed|night|stay|meal|drink|ale|round|stabling|lodging|information|news|rumou?rs?|tip|bribe|silence|word|advertis\w*|service|work|labou?r|help|healing|treatment|repairs?|lesson|training|song|performance|fee|fine|tax|tribute|ransom|wages?|pay)\b/i;
  const payFor = /\b(?:pay|pays|paid)\b[^.\n]{0,50}\b\d+\s*(?:gp|sp|cp|pp|gold|silver|copper)\b[^.\n]{0,40}\bfor\b([^.\n]{0,60})/gi;
  let boughtGoods = /\b(?:you|they|we)\s+(?:buy|bought|purchase|purchased)\b/i.test(prose);
  for (const m of prose.matchAll(payFor)) if (!services.test(m[1])) boughtGoods = true;
  if (!(paid.test(prose) && handed.test(prose)) && !boughtGoods) return [];
  const r = report && typeof report === "object" ? (report as Record<string, unknown>) : {};
  const cc = r.character_changes && typeof r.character_changes === "object" ? (r.character_changes as Record<string, unknown>) : {};
  const pc = r.party_changes && typeof r.party_changes === "object" ? (r.party_changes as Record<string, unknown>) : {};
  const hasList = (v: unknown) => Array.isArray(v) && v.length > 0;
  if (hasList(cc.equipment_changes) || hasList(pc.gear) || hasList(pc.recruit)) return [];
  return [
    "The narration shows the player paying and being handed something, but no item was added to the sheet. If an item was bought, call report_turn again with the SAME rolls and add every item bought to character_changes.equipment_changes with its full quantity (and coin_changes for the price, if not already recorded). If it was only a service, a tip or a bribe with nothing handed over, call report_turn again unchanged.",
  ];
}

/** Flags a turn whose story says XP was awarded for a task but whose report recorded no xp_gained (so the sheet never changes). */
export function auditXpRecorded(text: string, report: unknown): string[] {
  const prose = text.replace(/\u27e6[^\u27e7]*\u27e7/g, " ");
  const said = /\b(?:awarded|earn(?:s|ed)?|gain(?:s|ed)?|receive[sd]?|add(?:s|ed)?|give(?:s|n)?|gave|grant(?:s|ed)?)\b[^.\n]{0,40}\b\d{1,5}\s*(?:xp|exp|experience)\b|\b\d{1,5}\s*(?:xp|exp|experience)\b[^.\n]{0,30}\b(?:awarded|earned|gained|added|granted|received)\b/i;
  if (!said.test(prose)) return [];
  const r = report && typeof report === "object" ? (report as Record<string, unknown>) : {};
  const cc = r.character_changes && typeof r.character_changes === "object" ? (r.character_changes as Record<string, unknown>) : {};
  if (Number(cc.xp_gained) > 0) return [];
  // A fight's XP is paid by the game from the foe ledger, so a fight turn is left alone.
  if (Array.isArray(r.fight_foes) && r.fight_foes.length > 0) return [];
  if (Array.isArray(r.fight_foes_remove) && r.fight_foes_remove.length > 0) return [];
  return [
    "The narration says Experience Points were awarded, but character_changes.xp_gained is missing or 0, so the character sheet will not change. Call report_turn again with the SAME rolls and put the awarded number in character_changes.xp_gained (a positive whole number), and do not mention XP amounts in the story text itself.",
  ];
}

/** Catches words written between an attack roll and its damage roll (the rolls must sit back to back, then the story). */
export function auditRollOrder(text: string): string[] {
  const toks: { raw: string; at: number; end: number }[] = [];
  for (const m of text.matchAll(TOKEN)) toks.push({ raw: m[1], at: m.index ?? 0, end: (m.index ?? 0) + m[0].length });
  const problems: string[] = [];
  for (let i = 0; i + 1 < toks.length; i++) {
    const m = D20.exec(toks[i].raw);
    if (!(m && /attack|strike/i.test(m[1]) && !/damage/i.test(m[1]))) continue;
    const next = toks[i + 1];
    if (!(DAMAGE_WORDS.test(next.raw) && !D20.exec(next.raw))) continue;
    const between = text.slice(toks[i].end, next.at).replace(/\s+/g, " ").trim();
    if (/[A-Za-z]{3,}/.test(between)) problems.push(`Words were written between "${m[1].trim()}" and its damage roll. Put the attack roll and all its damage rolls back to back with nothing between them, then describe the result once after the last roll.`);
  }
  return problems;
}


export interface CheckParty {
  name: string;
  skills: Record<string, { bonus?: number } | undefined> | undefined;
}

const norm = (v: string) => v.toLowerCase().replace(/[^a-z]/g, "");

/** Catches ability or skill checks and saves shown with no modifier at all (a bare d20), which drops the character's bonus. */
export function auditCheckModifiers(text: string, party: CheckParty[]): string[] {
  const out: string[] = [];
  const re = /\u27e6([^\u27e6\u27e7:]*?(?:check|save|saving throw|initiative)[^\u27e6\u27e7:]*):\s*(\d{1,2})\/20([^\u27e6\u27e7]*)\u27e7/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const rest = m[3].trim();
    // Anything starting with + or - or = carries a modifier or a total.
    if (/^[+\-=]/.test(rest)) continue;
    const label = m[1].trim();
    const skillKey = norm(label.replace(/\(.*?\)/g, "").replace(/\b(check|saving throw|save)\b/gi, ""));
    const known = party
      .map((p) => {
        const entry = p.skills ? Object.entries(p.skills).find(([k]) => norm(k) === skillKey) : undefined;
        const b = entry?.[1]?.bonus;
        return typeof b === "number" ? `${p.name} ${b >= 0 ? "+" : ""}${b}` : "";
      })
      .filter(Boolean);
    out.push(
      `The roll "${label}" is shown as a bare d20 with no modifier. Every ability check, skill check and save shows the d20 PLUS the bonus on the sheet of whoever rolls, and the total, for example 11/20+3 (CHA)+2 (Prof)=16 (a roll with advantage keeps the same pattern). Write +0 only if the bonus is truly 0.${known.length > 0 ? ` Sheet bonuses for this skill: ${known.join(", ")}.` : ""} Name who is rolling in the label, such as "Intimidation Check (Corran)". Redo this roll with the SAME dice and the right bonus, and make the outcome match the new total.`,
    );
  }
  return out;
}

/**
 * Flags a turn where every enemy saving throw against the player's spell failed (total under the spell save DC)
 * but the story has an enemy dodging, taking cover, or taking half damage.
 */
export function auditSaveOutcome(text: string, saveDc: number | null, friendlyNames: string[]): string[] {
  if (saveDc === null) return [];
  const friends = new Set(friendlyNames.map((n) => n.toLowerCase().replace(/[^a-z]/g, "")).filter(Boolean));
  friends.add("you");
  const totals: number[] = [];
  for (const m of text.matchAll(TOKEN)) {
    const d = D20.exec(m[1].trim());
    if (!d || !/\bsave\b/i.test(d[1]) || d[4] === undefined) continue;
    const who = /\(([^)]*)\)\s*$/.exec(d[1].trim());
    const name = who ? who[1].toLowerCase().replace(/[^a-z]/g, "") : "";
    if (!name || friends.has(name)) continue;
    totals.push(Number(d[4]));
  }
  if (totals.length === 0 || totals.some((t) => t >= saveDc)) return [];
  const prose = text.replace(/\u27e6[^\u27e7]*\u27e7/g, " ");
  const success =
    /\b(?:half (?:the )?damage|halved|weaker for the cover|throws? (?:itself|himself|herself|themselves) (?:flat|clear|aside)|dives? clear|dodges? (?:the )?(?:flames|fire|blast|bolt|spell|worst)|leaps? clear|rolls? clear|springs? clear|escapes? (?:the )?(?:flames|fire|blast|worst)|shrugs? off (?:the )?(?:flames|fire|blast|spell)|ducks? (?:behind|under) [^.\n]{0,25}(?:and|as) the (?:fire|flames|blast))\b/i;
  if (!success.test(prose)) return [];
  return [
    `Every enemy saving throw shown failed against the spell save DC of ${saveDc}, but the narration has an enemy dodging, taking cover or taking half damage. A failed save means the full effect: rewrite the narration so each enemy that failed takes the full damage and effect, with the SAME rolls (do not roll new ones).`,
  ];
}

/** Flags a turn where a leveled spell from the player's list was cast (its damage/attack/save roll is shown) but no spell slot was reported spent. */
export function auditSpellSlotSpent(text: string, report: unknown, spells: { name: string; level: number; ritual?: boolean }[]): string[] {
  const leveled = spells.filter((s) => s.level >= 1 && s.name);
  if (leveled.length === 0) return [];
  const r = report && typeof report === "object" ? (report as Record<string, unknown>) : {};
  const cc = r.character_changes && typeof r.character_changes === "object" ? (r.character_changes as Record<string, unknown>) : {};
  if (Array.isArray(cc.spell_slots_used) && cc.spell_slots_used.some((u) => u && typeof u === "object" && Number((u as Record<string, unknown>).count) > 0)) return [];
  const prose = text.replace(/\u27e6[^\u27e7]*\u27e7/g, " ");
  if (/\b(?:ritual|scroll|no slot|without (?:using|spending|expending) a (?:spell )?slot|free(?:ly)? cast)\b/i.test(prose)) return [];
  const found = new Set<string>();
  for (const m of text.matchAll(TOKEN)) {
    const label = m[1].split(":")[0].trim();
    if (label.includes("(")) continue;
    for (const s of leveled) {
      if (s.ritual) continue;
      if (label.toLowerCase().startsWith(s.name.toLowerCase())) found.add(s.name);
    }
  }
  if (found.size === 0) return [];
  return [
    `The narration shows ${[...found].join(", ")} being cast, but no spell slot was reported spent. Call report_turn again with the SAME rolls and add character_changes.spell_slots_used (one entry per slot, the slot level and count 1). If it truly cost no slot (a ritual, a scroll, a free cast), say so in the story instead.`,
  ];
}

const NUMBER_WORDS: Record<string, number> = {
  two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12,
};

function forms(base: string): string {
  const alt = [base, base + "s"];
  if (base.endsWith("f")) alt.push(base.slice(0, -1) + "ves");
  if (base.endsWith("fe")) alt.push(base.slice(0, -2) + "ves");
  if (base.endsWith("y")) alt.push(base.slice(0, -1) + "ies");
  if (base.endsWith("man")) alt.push(base.slice(0, -3) + "men");
  return `(?:${alt.join("|")})`;
}

function singular(name: string): string {
  return name.toLowerCase().replace(/\s*\(.*?\)\s*/g, " ").trim().replace(/ies$/, "y").replace(/ves$/, "f").replace(/s$/, "");
}

/**
 * Keeps the story's headcount and the game's fight ledger telling the same story: a kind already on the ledger must not be
 * registered again unless the narration brings new ones in; a fresh group must match the number the narration gives; and
 * "the last wolf" must really be the last one standing.
 */
export function auditFoeCounts(
  shown: string,
  report: { fight_foes?: unknown; fight_foe_status?: unknown },
  ledger: { name: string; count: number; down?: number; away?: number }[],
): string[] {
  const problems: string[] = [];
  const prose = shown.replace(/\u27e6[^\u27e7]*\u27e7/g, " ");
  const arrival = /\b(arriv|join|appear|emerg|more|another|reinforc|burst|pour|stream|rush|charg|come|comes|coming|drop|spill|round the|behind)/i;
  const registered = Array.isArray(report.fight_foes) ? (report.fight_foes as Record<string, unknown>[]) : [];

  for (const f of registered) {
    const name = typeof f?.name === "string" ? f.name : "";
    const count = typeof f?.count === "number" ? f.count : 1;
    if (!name) continue;
    const base = singular(name);
    if (base.length < 3) continue;
    const have = ledger.find((l) => singular(l.name) === base);
    const left = have ? have.count - (have.down ?? 0) - (have.away ?? 0) : 0;
    if (have && left > 0 && !arrival.test(prose)) {
      problems.push(`fight_foes lists ${count} more ${name}, but ${left} ${name} are already on the ledger and the narration brings in no new ones. Report each foe only once: list only NEW arrivals (and narrate their arrival), or leave fight_foes alone for the ones already counted.`);
      continue;
    }
    if (!have) {
      const m = new RegExp(`\\b(\\d+|${Object.keys(NUMBER_WORDS).join("|")})\\s+(?:[a-z-]+\\s+){0,2}${forms(base)}\\b`, "i").exec(prose);
      if (m) {
        const said = /^\d+$/.test(m[1]) ? Number(m[1]) : NUMBER_WORDS[m[1].toLowerCase()];
        if (said && said !== count) problems.push(`The narration says ${said} ${name}, but fight_foes registers ${count}. The number shown to the player and the number on the ledger must match.`);
      }
    }
  }

  // "the last wolf" while the ledger says otherwise.
  const dead: Record<string, number> = {};
  if (Array.isArray(report.fight_foe_status)) {
    for (const s of report.fight_foe_status as Record<string, unknown>[]) {
      const n = typeof s?.name === "string" ? singular(s.name) : "";
      const c = typeof s?.count === "number" ? s.count : 1;
      if (n) dead[n] = (dead[n] ?? 0) + c;
    }
  }
  for (const l of ledger) {
    const base = singular(l.name);
    if (base.length < 3) continue;
    const remaining = l.count - (l.down ?? 0) - (l.away ?? 0) - (dead[base] ?? 0);
    const last = new RegExp(`\\b(?:the )?(?:last|final|lone|only remaining|sole)\\s+(?:[a-z-]+\\s+)?${forms(base)}\\b`, "i").test(prose);
    if (last && remaining > 1) problems.push(`The narration calls one ${l.name} "the last", but the ledger shows ${remaining} still standing after this turn. Make the story and the ledger agree: if the story truly has fewer, correct the ledger (fight_foes_remove or fight_foe_status); otherwise do not call it the last.`);
    if (last && remaining <= 0) problems.push(`The narration has a surviving "last ${l.name}", but every ${l.name} on the ledger is dead, fled or captured after this turn. Do not bring dead foes back; if one truly escaped, report it in fight_foe_status as fled.`);
  }
  return problems;
}

/** A Barbarian who starts a Rage must get the "Raging" condition, because the damage resistance depends on it. */
export function auditRageRecorded(
  playerText: string,
  report: { character_changes?: unknown },
  sheetConditions: string[],
): string[] {
  if (!/\b(?:use|using|enter|entering|start|activate|go into|fly into|am raging|i rage|and rage|rage and)\b[^.]{0,30}\brage\b|\bi rage\b|\brage and\b/i.test(playerText)) return [];
  if (sheetConditions.some((c) => /rag(e|ing)/i.test(c))) return [];
  const cc = (report.character_changes ?? {}) as { conditions_added?: unknown };
  const added = Array.isArray(cc.conditions_added) ? (cc.conditions_added as unknown[]).map(String) : [];
  if (added.some((c) => /rag(e|ing)/i.test(c))) return [];
  return [
    'The player entered a Rage, but character_changes.conditions_added does not include "Raging". Add "Raging" now: the sheet needs it so every Bludgeoning, Piercing and Slashing hit is halved by the Rage\'s resistance.',
  ];
}
