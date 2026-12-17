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

export function auditAttacks(text: string, playerAc: number | null): string[] {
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
