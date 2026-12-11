/**
 * lib/companion-roles.ts
 *
 * Role choices offered when a companion levels up automatically. The chosen text is given to the AI that
 * decides how the companion grows (abilities, feats, subclass, spells).
 */
import type { ClassId } from "@/lib/srd-data";

export interface CompanionRole {
  label: string;
  /** Written to the AI as the player's wish. */
  wish: string;
}

export const COMPANION_ROLES: Record<ClassId, CompanionRole[]> = {
  barbarian: [
    { label: "Tough front-line tank", wish: "a durable front-line tank that soaks damage and protects allies" },
    { label: "Hard-hitting brute", wish: "a brutal melee damage dealer that ends fights fast" },
    { label: "Wild scout and tracker", wish: "a fast, perceptive scout and tracker who also fights well" },
  ],
  bard: [
    { label: "Party face and talker", wish: "the party's charming negotiator and face, with strong social skills" },
    { label: "Support and healer", wish: "a support caster who buffs allies and heals" },
    { label: "Trickster and controller", wish: "a trickster who controls fights with enchantments and clever spells" },
  ],
  cleric: [
    { label: "Healer", wish: "a dedicated healer who keeps allies standing" },
    { label: "Armored frontliner", wish: "an armored melee cleric who fights beside the party" },
    { label: "Battle caster", wish: "a spell-slinging cleric focused on damage and battlefield control" },
  ],
  druid: [
    { label: "Nature caster", wish: "a spell caster focused on control and nature magic" },
    { label: "Shapeshifter fighter", wish: "a Wild Shape combatant who fights in animal form" },
    { label: "Healer and scout", wish: "a healer and wilderness scout who helps the party travel and survive" },
  ],
  fighter: [
    { label: "Sword and shield tank", wish: "a defensive front-line tank with shield and heavy armor" },
    { label: "Heavy melee damage", wish: "a heavy two-handed melee damage dealer" },
    { label: "Ranged archer", wish: "a precise ranged attacker with a bow" },
  ],
  monk: [
    { label: "Fast striker", wish: "a quick unarmed striker who hits many times" },
    { label: "Evasive skirmisher", wish: "a hard-to-hit skirmisher who darts in and out" },
    { label: "Scout and explorer", wish: "a fast scout and explorer with strong senses" },
  ],
  paladin: [
    { label: "Sword and shield guardian", wish: "a guardian tank who protects allies in melee" },
    { label: "Smiting damage dealer", wish: "a heavy melee striker who uses smites for burst damage" },
    { label: "Healer and leader", wish: "a leader who heals and strengthens the party with auras and Lay on Hands" },
  ],
  ranger: [
    { label: "Ranged archer", wish: "a deadly ranged attacker with a bow" },
    { label: "Melee skirmisher", wish: "a mobile melee fighter with two weapons" },
    { label: "Scout and tracker", wish: "an exploration expert who tracks, scouts, and survives the wild" },
  ],
  rogue: [
    { label: "Stealthy ranged attacker", wish: "a stealthy ranged attacker who sneak attacks from the shadows" },
    { label: "Melee assassin", wish: "a melee striker who flanks and sneak attacks up close" },
    { label: "Scout, locks and traps", wish: "an expert at scouting, picking locks, and disarming traps" },
  ],
  sorcerer: [
    { label: "Blaster", wish: "a damage-dealing blaster with powerful attack spells" },
    { label: "Controller", wish: "a controller who shapes the battlefield and disables foes" },
    { label: "Face and caster", wish: "a charming caster who is also the party's social speaker" },
  ],
  warlock: [
    { label: "Eldritch blaster", wish: "a ranged damage dealer built around Eldritch Blast" },
    { label: "Pact melee fighter", wish: "a melee warlock fighting with a pact weapon" },
    { label: "Controller and schemer", wish: "a controller who uses curses, charms, and cunning" },
  ],
  wizard: [
    { label: "Blaster", wish: "a damage-dealing blaster with powerful attack spells" },
    { label: "Controller", wish: "a battlefield controller who disables and traps foes" },
    { label: "Utility and knowledge", wish: "a utility caster with rituals, knowledge, and clever problem solving" },
  ],
};
