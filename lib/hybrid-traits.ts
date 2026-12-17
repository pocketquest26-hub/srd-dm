/**
 * lib/hybrid-traits.ts
 *
 * Monster Hybrid traits: the list a player builds a hybrid character from, with point costs,
 * upgrades, choices and the rules that decide whether a build is allowed.
 *
 * The names and wording are original to PocketQuest. Traits tagged "SRD" are summarized from the
 * SRD 5.2.1 (CC-BY-4.0). Traits tagged "A" are original celestial-style traits. The numbers follow
 * the general strength of the monster or species they were inspired by.
 *
 * Budget: HYBRID_BUDGET points. Weaker traits cost 1, stronger ones 2, very strong ones 3.
 * An upgrade (id ends with "+") costs 1 more and needs its base trait.
 */

import { HEROIC_INSPIRATION_TEXT, type SkillKey } from "@/lib/srd-data";

export const HYBRID_BUDGET = 4;
export const HYBRID_SPECIES_ID = "hybrid";

export type HybridCategory = "move" | "offense" | "defense" | "utility";

export interface HybridChoiceOption {
  id: string;
  label: string;
  /** Natural Weapon only: show this option just for these weapon types. */
  only?: string[];
}

export interface HybridChoice {
  key: string;
  label: string;
  options: HybridChoiceOption[];
  /** How many options to pick (default 1). */
  count?: number;
}

export interface HybridUpgrade {
  name: string;
  text: string;
}

export interface HybridTrait {
  id: string;
  name: string;
  cat: HybridCategory;
  cost: number;
  /** Where the idea comes from: M monster, SRD classic species, A celestial-style. */
  src: "M" | "SRD" | "A";
  /** One line shown next to the name. */
  blurb: string;
  /** The full wording, shown when the trait is opened. */
  text: string;
  /** Extra damage added to a single hit. Only one damage rider can apply to each hit. */
  rider?: boolean;
  /** How the uses work: "rest" = PB uses, 1 back on a Short Rest (2 from level 10), all on a Long Rest. "long" = once per Long Rest. */
  uses?: "rest" | "long";
  /** Needs one of these other traits first. */
  requires?: string[];
  upgrade?: HybridUpgrade;
  choices?: HybridChoice[];
}

const opt = (...ids: string[]): HybridChoiceOption[] => ids.map((id) => ({ id, label: id.charAt(0).toUpperCase() + id.slice(1) }));

export const WEAPON_TYPES = ["bite", "talons", "claws", "hooves", "horns"] as const;
const WEAPON_DAMAGE: Record<string, string> = {
  bite: "Piercing",
  talons: "Piercing",
  claws: "Slashing",
  hooves: "Bludgeoning",
  horns: "Bludgeoning",
};

const BLUNT = ["hooves", "horns"];
const EDGED = ["bite", "talons", "claws"];

export const HYBRID_TRAITS: HybridTrait[] = [
  /* ---------------- Senses and movement ---------------- */
  {
    id: "night-eyes", name: "Night Eyes", cat: "move", cost: 1, src: "M",
    blurb: "See in dim light and darkness within 60 feet.",
    text: "You see in dim light within 60 feet as if it were bright, and in darkness within 60 feet as if it were dim light. In darkness you see only shades of gray.",
    upgrade: { name: "Far Eyes", text: "The range becomes 120 feet." },
  },
  {
    id: "wings", name: "Wings", cat: "move", cost: 2, src: "M",
    blurb: "Flying speed 50 feet, and you hover.",
    text: "You have a flying speed of 50 feet. If you are in the air at the end of your turn, you hover instead of falling. You can't fly while wearing medium or heavy armor.",
  },
  {
    id: "glide", name: "Glide", cat: "move", cost: 1, src: "M",
    blurb: "Reaction: no falling damage, and you glide sideways.",
    text: "When you fall, you can use your Reaction to spread loose skin or feathers: you take no falling damage, and you move horizontally up to 5 feet for every 1 foot you fell. You can't use this in heavy armor or while Incapacitated.",
  },
  {
    id: "hush-feathers", name: "Hush Feathers", cat: "move", cost: 1, src: "M", requires: ["wings", "glide"],
    blurb: "Upgrade for Wings or Glide: silent flight.",
    text: "Needs Wings or Glide. Your flight and your glide make no sound, and you have Advantage on Dexterity (Stealth) checks to avoid being heard while you fly or glide.",
  },
  {
    id: "wall-crawler", name: "Wall Crawler", cat: "move", cost: 1, src: "M",
    blurb: "Climbing speed equal to your walking speed.",
    text: "You have a climbing speed equal to your walking speed.",
  },
  {
    id: "swimmer", name: "Swimmer", cat: "move", cost: 1, src: "M",
    blurb: "Swimming speed equal to your walking speed.",
    text: "You have a swimming speed equal to your walking speed.",
  },
  {
    id: "gills", name: "Gills", cat: "move", cost: 1, src: "M",
    blurb: "Breathe air and water.",
    text: "You can breathe both air and water.",
  },
  {
    id: "spring-legs", name: "Spring Legs", cat: "move", cost: 1, src: "M",
    blurb: "Long jump 20 feet, high jump 10 feet, no run-up.",
    text: "Your long jump is 20 feet and your high jump is 10 feet, with or without a running start.",
  },
  {
    id: "sprint-burst", name: "Sprint Burst", cat: "move", cost: 1, src: "M", uses: "rest",
    blurb: "Bonus Action: double your Speed this turn.",
    text: "As a Bonus Action, you double your Speed until the end of your turn.",
  },
  {
    id: "long-stride", name: "Long Stride", cat: "move", cost: 1, src: "M",
    blurb: "Walking speed +10 feet.",
    text: "Your walking speed increases by 10 feet.",
  },
  {
    id: "lunge", name: "Lunge", cat: "move", cost: 1, src: "M", uses: "rest",
    blurb: "Bonus Action: take the Dash action.",
    text: "As a Bonus Action, you take the Dash action.",
    upgrade: { name: "Lunging Rush", text: "You also gain Temporary Hit Points equal to your Proficiency Bonus when you use it." },
  },
  {
    id: "hop", name: "Hop", cat: "move", cost: 1, src: "M", uses: "rest",
    blurb: "Bonus Action: leap 5 feet times PB, no Opportunity Attacks.",
    text: "As a Bonus Action, you leap up to 5 feet times your Proficiency Bonus in a direction you choose. The hop doesn't provoke Opportunity Attacks.",
  },
  {
    id: "squeeze", name: "Squeeze", cat: "move", cost: 1, src: "M", uses: "rest",
    blurb: "Bonus Action: slip through gaps 1 inch wide for 10 minutes.",
    text: "As a Bonus Action, you compress your body for up to 10 minutes. If you wear and carry nothing for that time, you can pass through any gap at least 1 inch wide, moving at half Speed.",
  },
  {
    id: "jaunt", name: "Jaunt", cat: "move", cost: 1, src: "SRD", uses: "rest",
    blurb: "Bonus Action: teleport up to 30 feet.",
    text: "As a Bonus Action, you teleport up to 30 feet to an unoccupied space you can see.",
  },
  {
    id: "nimbleness", name: "Nimbleness", cat: "move", cost: 1, src: "SRD",
    blurb: "Move through the space of larger creatures.",
    text: "You can move through the space of any creature that is larger than you, but you can't stop there.",
  },

  /* ---------------- Offense ---------------- */
  {
    id: "natural-weapon", name: "Natural Weapon", cat: "offense", cost: 2, src: "M",
    blurb: "Your Unarmed Strike gets a damage die that grows with level, plus a Weapon Mastery.",
    text: "Pick one: bite or talons (piercing), claws (slashing), or hooves or horns (bludgeoning). Your natural weapon replaces your Unarmed Strike: every unarmed attack you make uses the Natural Weapon damage die and damage type instead of the normal Unarmed Strike damage. You are proficient with it, and you can use Strength or Dexterity for the attack and damage. Damage die: 1d8, then 1d10 at level 5, 1d12 at level 11, 2d8 at level 17 (the Monk's Martial Arts die, one step higher). Weapon Mastery: your natural weapon uses the mastery property you pick (the property of a like real weapon), and you can use that property with real weapons of the same kind. Swap the property on a Long Rest. Hooves or horns: Slow (Club), Sap (Mace) or Push (Warhammer). Bite, talons or claws: Nick (Dagger or Sickle), Vex (Rapier or Shortsword) or Sap (Spear). No Cleave and no Graze.",
    choices: [
      { key: "type", label: "Natural weapon", options: WEAPON_TYPES.map((w) => ({ id: w, label: w.charAt(0).toUpperCase() + w.slice(1) })) },
      {
        key: "mastery", label: "Weapon Mastery property",
        options: [
          { id: "Slow (Club)", label: "Slow (Club)", only: BLUNT },
          { id: "Sap (Mace)", label: "Sap (Mace)", only: BLUNT },
          { id: "Push (Warhammer)", label: "Push (Warhammer)", only: BLUNT },
          { id: "Nick (Dagger or Sickle)", label: "Nick (Dagger or Sickle)", only: EDGED },
          { id: "Vex (Rapier or Shortsword)", label: "Vex (Rapier or Shortsword)", only: EDGED },
          { id: "Sap (Spear)", label: "Sap (Spear)", only: EDGED },
        ],
      },
    ],
  },
  {
    id: "long-arms", name: "Long Arms", cat: "offense", cost: 1, src: "M",
    blurb: "Melee reach +5 feet on your turn.",
    text: "On your turn, your melee reach is 5 feet greater than normal. You still have Advantage on melee attacks against Prone targets within that extended reach (the normal rule gives Disadvantage beyond 5 feet).",
  },
  {
    id: "pack-hunter", name: "Pack Hunter", cat: "offense", cost: 2, src: "M",
    blurb: "Advantage on attacks when an ally is next to the target.",
    text: "You have Advantage on an attack roll against a creature if one of your allies is within 5 feet of it and isn't Incapacitated.",
  },
  {
    id: "bloodrush", name: "Bloodrush", cat: "offense", cost: 1, src: "M", uses: "rest",
    blurb: "After a kill, move and make a natural or unarmed attack.",
    text: "When you reduce a creature to 0 Hit Points with a melee attack (including a Natural Weapon attack or an Unarmed Strike), you can use your Bonus Action to move up to half your Speed and make one Natural Weapon attack or Unarmed Strike.",
  },
  {
    id: "quick-reflexes", name: "Quick Reflexes", cat: "offense", cost: 1, src: "M",
    blurb: "Add your PB to Initiative.",
    text: "Add your Proficiency Bonus to your Initiative rolls.",
  },
  {
    id: "toxic-skin", name: "Toxic Skin", cat: "offense", cost: 2, src: "M",
    blurb: "Creatures that grapple or hit you (or that you hit) may be Poisoned.",
    text: "A creature that grapples you, or hits you with an Unarmed Strike or a natural weapon, or that you grapple or hit with an Unarmed Strike or a natural weapon, must make a Constitution saving throw (DC 8 + PB + your Constitution modifier) or have the Poisoned condition for 1 minute. It repeats the save at the end of each of its turns, ending the effect on a success.",
  },
  {
    id: "breath-weapon", name: "Breath Weapon", cat: "offense", cost: 2, src: "SRD", uses: "rest",
    blurb: "Exhale a cone or line of damage; grows with level.",
    text: "Instead of one attack on your Attack action, you exhale in a 15-foot cone or a 30-foot line that is 5 feet wide. Each creature there makes a Dexterity saving throw (DC 8 + Constitution modifier + PB) and takes 1d10 damage of your chosen type on a failure, or half on a success. Damage becomes 2d10 at level 5, 3d10 at level 11 and 4d10 at level 17.",
    choices: [{ key: "type", label: "Damage type", options: opt("acid", "cold", "fire", "lightning", "poison") }],
  },
  {
    id: "hills-tumble", name: "Hill's Tumble", cat: "offense", cost: 1, src: "SRD", uses: "rest",
    blurb: "When you hit a creature up to one size larger than you, knock it Prone.",
    text: "When you hit a creature up to one size larger than you (or smaller) with an attack roll, you give it the Prone condition. (This deals no damage, so it can be used on the same hit as a damage rider.)",
  },
  {
    id: "spore-burst", name: "Spore Burst", cat: "offense", cost: 2, src: "M", uses: "rest",
    blurb: "Bonus Action: poison spores in a 5-foot radius around you.",
    text: "As a Bonus Action, you release a 5-foot-radius burst of spores centered on you. Each creature there other than your allies makes a Constitution saving throw (DC 8 + PB + your Constitution modifier). On a failure it takes 1d6 Poison damage and has the Poisoned condition until the end of its next turn. On a success it takes half damage and isn't Poisoned. Damage becomes 2d6 at level 5, 3d6 at level 11 and 4d6 at level 17.",
  },
  // Damage riders (grouped together; only one rider can be added to any single hit)
  {
    id: "ambushers-edge", name: "Ambusher's Edge", cat: "offense", cost: 2, src: "M", rider: true,
    blurb: "Extra 2d6 on the first hit against a creature that hasn't acted.",
    text: "The first time in each fight that you hit a creature that hasn't taken a turn yet, it takes an extra 2d6 damage of the weapon's type. Becomes 3d6 at level 11 and 4d6 at level 17.",
  },
  {
    id: "giant-biter", name: "Giant-Biter", cat: "offense", cost: 1, src: "M", rider: true, uses: "rest",
    blurb: "Extra damage equal to your level against larger creatures.",
    text: "When you hit a creature larger than you, add extra damage equal to your character level.",
  },
  {
    id: "charge", name: "Charge", cat: "offense", cost: 1, src: "M", rider: true, uses: "rest", requires: ["giants-might", "towering-build"],
    blurb: "Needs Large size. Run-up hit adds 1d6 and may shove.",
    text: "You must be Large (from Towering Build, or while Giant's Might lasts). If you move at least 20 feet in a straight line toward a creature and hit it with a melee attack in the same turn, it takes an extra 1d6 damage of the weapon's type (2d6 at level 11). If it is up to one size larger than you (or smaller), it must also succeed on a Strength saving throw (DC 8 + PB + your Strength modifier) or be pushed 10 feet away from you. If you choose this rider, you get its push too.",
  },
  {
    id: "fires-burn", name: "Fire's Burn", cat: "offense", cost: 2, src: "SRD", rider: true, uses: "rest",
    blurb: "Extra 1d10 fire damage on a hit.",
    text: "When you hit with an attack roll, you deal an extra 1d10 fire damage.",
  },
  {
    id: "frosts-chill", name: "Frost's Chill", cat: "offense", cost: 2, src: "SRD", rider: true, uses: "rest",
    blurb: "Extra 1d6 cold damage and the target is slowed.",
    text: "When you hit with an attack roll, you deal an extra 1d6 cold damage and the target's Speed is reduced by 10 feet until the start of your next turn.",
  },

  /* ---------------- Defense ---------------- */
  {
    id: "natural-plating", name: "Natural Plating", cat: "defense", cost: 2, src: "M",
    blurb: "Your Armor Class starts at 13 instead of 10.",
    text: "Your Armor Class starts at 13 instead of 10, and everything else adds on top as normal: armor, a shield, your Dexterity modifier, Wisdom (Monk), magic items and so on.",
  },
  {
    id: "shell-retreat", name: "Shell Retreat", cat: "defense", cost: 2, src: "M",
    blurb: "Bonus Action: hard shell, +4 AC, but you can't move.",
    text: "As a Bonus Action you pull into a hard shell until the start of your next turn. You gain +4 Armor Class and Advantage on Strength and Constitution saving throws, but you don't add your Dexterity modifier to Armor Class while in the shell, your Speed is 0, you have Disadvantage on Dexterity saving throws, and you can't take Reactions. You can end this early as a Bonus Action.",
  },
  {
    id: "venom-blood", name: "Venom Blood", cat: "defense", cost: 1, src: "M",
    blurb: "Resist Poison damage; Advantage against being Poisoned.",
    text: "You have Resistance to Poison damage and Advantage on saving throws against the Poisoned condition.",
  },
  {
    id: "hardy-blood", name: "Hardy Blood", cat: "defense", cost: 1, src: "M",
    blurb: "Advantage on saves against disease.",
    text: "You have Advantage on saving throws against disease.",
  },
  {
    id: "elemental-skin", name: "Elemental Skin", cat: "defense", cost: 2, src: "M",
    blurb: "Resistance to one damage type of your choice.",
    text: "You have Resistance to the damage type you picked: cold, fire, acid, lightning, necrotic or radiant.",
    choices: [{ key: "type", label: "Damage type", options: opt("cold", "fire", "acid", "lightning", "necrotic", "radiant") }],
  },
  {
    id: "spell-ward", name: "Spell Ward", cat: "defense", cost: 2, src: "M",
    blurb: "Advantage on saves against spells and magic.",
    text: "You have Advantage on saving throws against spells and other magical effects.",
  },
  {
    id: "stubborn-life", name: "Stubborn Life", cat: "defense", cost: 1, src: "M", uses: "long",
    blurb: "Once per Long Rest, drop to 1 Hit Point instead of 0.",
    text: "Once per Long Rest, at every level, when damage would reduce you to 0 Hit Points, you drop to 1 Hit Point instead.",
  },
  {
    id: "brace-for-impact", name: "Brace for Impact", cat: "defense", cost: 1, src: "M", uses: "rest",
    blurb: "Reaction: reduce damage by 1d6 + PB.",
    text: "When you take damage, you can use your Reaction to reduce it by 1d6 + your Proficiency Bonus.",
    upgrade: { name: "Heavy Brace", text: "It reduces damage by 2d6 + your Proficiency Bonus instead." },
  },
  {
    id: "lucky-nerves", name: "Lucky Nerves", cat: "defense", cost: 1, src: "M", uses: "rest",
    blurb: "Reaction: add 1d4 to a failed saving throw.",
    text: "When you fail a saving throw, you can use your Reaction to roll 1d4 and add it to the save. You can't use this while Incapacitated.",
  },
  {
    id: "steady-mind", name: "Steady Mind", cat: "defense", cost: 1, src: "M",
    blurb: "Advantage against being Charmed or Frightened.",
    text: "You have Advantage on saving throws against the Charmed and Frightened conditions.",
  },
  {
    id: "beast-surge", name: "Beast Surge", cat: "defense", cost: 3, src: "M", uses: "rest",
    blurb: "Bonus Action: a 1-minute surge; you pick the benefits each time.",
    text: "As a Bonus Action, you surge for 1 minute. You gain Temporary Hit Points equal to your character level + your Constitution modifier (minimum 1). You choose your benefits each time you use it, from: +1 Armor Class; +10 feet of Speed; a Bonus Action Natural Weapon attack (1d6); Advantage on Wisdom checks and saving throws. Number of choices: 1 at levels 1 to 4, 2 at levels 5 to 9, 3 at levels 10 to 14. At level 15 you gain all four benefits every time. At level 20 the surge is enhanced: Temporary Hit Points equal to 1.5 times your character level (rounded down) + your Constitution modifier, +2 Armor Class, +20 feet of Speed, a Natural Weapon Bonus Action attack of 1d10, and Advantage on all saving throws.",
  },
  {
    id: "toughness", name: "Toughness", cat: "defense", cost: 1, src: "SRD",
    blurb: "+1 Hit Point now and +1 more every level.",
    text: "Your Hit Point maximum increases by 1, and by 1 more every time you gain a level.",
  },
  {
    id: "storms-thunder", name: "Storm's Thunder", cat: "defense", cost: 1, src: "SRD", uses: "rest",
    blurb: "Reaction: thunder damage to a creature that hurt you.",
    text: "When a creature within 60 feet damages you, you can use your Reaction to deal 1d8 Thunder damage to it.",
  },
  {
    id: "celestial-ward", name: "Celestial Ward", cat: "defense", cost: 2, src: "A",
    blurb: "Resistance to Necrotic and Radiant damage.",
    text: "You have Resistance to Necrotic damage and Radiant damage.",
  },

  /* ---------------- Utility and social ---------------- */
  {
    id: "heavy-frame", name: "Heavy Frame", cat: "utility", cost: 1, src: "M",
    blurb: "Count as one size larger for carrying; Advantage to escape grapples.",
    text: "You count as one size larger when working out how much you can carry, push, drag or lift, and you have Advantage on checks to end the Grappled condition on yourself.",
  },
  {
    id: "quiet-step", name: "Quiet Step", cat: "utility", cost: 1, src: "M",
    blurb: "Stealth proficiency.",
    text: "You have proficiency in the Stealth skill.",
    upgrade: { name: "Silent Step", text: "You have Advantage on Stealth checks." },
  },
  {
    id: "slip-away", name: "Slip Away", cat: "utility", cost: 1, src: "M",
    blurb: "Bonus Action: Disengage or Hide.",
    text: "As a Bonus Action, you take the Disengage or Hide action.",
  },
  {
    id: "rally-spark", name: "Rally Spark", cat: "utility", cost: 1, src: "M", uses: "rest",
    blurb: "Add a bonus to a roll equal to the allies you can see (max +5).",
    text: "When you miss with an attack roll or fail an ability check or saving throw, you can add a bonus to the roll equal to the number of allies you can see within 30 feet (maximum +5).",
  },
  {
    id: "feed-to-heal", name: "Feed to Heal", cat: "utility", cost: 2, src: "M", uses: "rest",
    blurb: "Bite to heal. Swallow Tiny creatures whole.",
    text: "As a Bonus Action, you make one bite Natural Weapon attack. If it hits, you regain Hit Points equal to your Constitution modifier (minimum 1). This is real healing, not Temporary Hit Points. In combat it follows the Rest Uses rule (PB uses). Outside combat you get double that number of uses. If the bite reduces a creature two or more sizes smaller than you to 0 Hit Points (Tiny for most characters), you swallow it whole.",
  },
  {
    id: "fearsome-roar", name: "Fearsome Roar", cat: "utility", cost: 1, src: "M", uses: "rest",
    blurb: "Bonus Action: frighten creatures within 10 feet.",
    text: "As a Bonus Action, you roar. Each creature of your choice within 10 feet that can hear you must succeed on a Wisdom saving throw (DC 8 + PB + your Constitution modifier) or have the Frightened condition until the end of your next turn.",
  },
  {
    id: "trackers-instinct", name: "Tracker's Instinct", cat: "utility", cost: 1, src: "M",
    blurb: "Proficiency in two of Perception, Survival or Intimidation.",
    text: "You have proficiency in two of these skills: Perception, Survival, Intimidation.",
    upgrade: { name: "Hunter's Edge", text: "You have Advantage on checks with those two skills." },
    choices: [{ key: "skill", label: "Pick two skills", count: 2, options: [{ id: "perception", label: "Perception" }, { id: "survival", label: "Survival" }, { id: "intimidation", label: "Intimidation" }] }],
  },
  {
    id: "thought-speech", name: "Thought-speech", cat: "utility", cost: 1, src: "M",
    blurb: "Speak mind to mind, as often as you like.",
    text: "You can speak mind to mind with one creature you can see within 60 feet, as often as you like (no limit on uses). It hears your thoughts as words and, if it knows a language you know, it can answer you the same way. It doesn't read minds, and a creature can ignore it or refuse to answer.",
    upgrade: { name: "Far Thought", text: "You can use Thought-speech on any creature you have met, out to 1 mile, even if you can't see it. It must be on the same plane of existence." },
  },
  {
    id: "grasping-trunk", name: "Grasping Trunk", cat: "utility", cost: 1, src: "M",
    blurb: "A trunk for simple tasks, carrying and snorkeling.",
    text: "You have a flexible trunk. You can use it for simple object interactions, carry up to 10 pounds with it, and breathe through it as a snorkel while underwater. It can't wield weapons or use tools that need fine work.",
  },
  {
    id: "extra-arms", name: "Extra Arms", cat: "utility", cost: 1, src: "M",
    blurb: "A second pair of small arms for objects and Light weapons.",
    text: "You have a second pair of small arms. They can handle objects and can hold Light weapons, but not shields. Once on each of your turns, you can interact with one object for free using them. They give you no extra attacks. A Light weapon held in them can be used as the second weapon for Two-Weapon Fighting as normal.",
  },
  {
    id: "passable-looks", name: "Passable Looks", cat: "utility", cost: 1, src: "M",
    blurb: "Removes the Mutant Look penalty to Charisma checks.",
    text: "Your mutations are subtle, or you hide them well. You don't take the Mutant Look penalty (-2 to Charisma checks, such as Persuasion, Deception and Performance, with people who see your mutations).",
  },
  {
    id: "towering-build", name: "Towering Build", cat: "utility", cost: 1, src: "M",
    blurb: "You are Large: +5 ft Speed, double carrying capacity, bigger grapples.",
    text: "You are Large instead of Small or Medium. Large size brings: +5 feet of walking speed (longer legs), double carrying capacity and double the weight you can push, drag or lift (Heavy Frame stacks with this, counting you as Huge for carrying), the ability to grapple and shove creatures up to Huge, and your own space is 10 by 10 feet. You need room for that space: moving through gaps meant for smaller creatures is hard (each foot of movement in a space too narrow for you costs 1 extra foot, and some spaces are simply too small), you can't hide behind or through cover meant for smaller creatures, and Large-sized armor and clothes are your own sizing. Charge works for you. You can still use Giant's Might for its other benefits.",
  },
  {
    id: "flowing-limbs", name: "Flowing Limbs", cat: "utility", cost: 1, src: "M",
    blurb: "Reshape your hands into tools; 10-foot interaction reach.",
    text: "You can reshape your hands into simple tool shapes. Your reach for object interactions is 10 feet.",
  },
  {
    id: "tireless-body", name: "Tireless Body", cat: "utility", cost: 2, src: "M",
    blurb: "No need to eat, drink, breathe or sleep.",
    text: "You don't need to eat, drink, breathe or sleep. You finish a Long Rest by staying inactive but aware for 4 hours.",
  },
  {
    id: "self-repair", name: "Self-Repair", cat: "utility", cost: 1, src: "M",
    blurb: "Mend with tools during a Short Rest, yourself or helped.",
    text: "You mend instead of heal. During a Short Rest, a creature using tinker's or smith's tools on you, or you using those tools on yourself, can restore 1d8 + PB Hit Points to you. If both happen, the effect is doubled (you gain it twice: once from the helper and once from yourself). Each source works once per Short Rest. Long Rest: you enter a deeper auto-repair mode, and a Long Rest works normally for you. Magical healing also works on you normally.",
  },
  {
    id: "face-shifting", name: "Face-Shifting", cat: "utility", cost: 2, src: "M",
    blurb: "Action: take the look and voice of a Medium humanoid.",
    text: "As an Action, you can change your appearance and voice to match any Medium humanoid of your size. Your clothes and gear don't change. The change lasts until you use this again, or you die.",
  },
  {
    id: "silver-tongue", name: "Silver Tongue", cat: "utility", cost: 1, src: "M",
    blurb: "Proficiency in two social skills.",
    text: "You have proficiency in two of these skills: Deception, Insight, Intimidation, Persuasion.",
    upgrade: { name: "Honeyed Words", text: "You have Advantage on checks with those two skills." },
    choices: [{ key: "skills", label: "Pick two skills", count: 2, options: [{ id: "deception", label: "Deception" }, { id: "insight", label: "Insight" }, { id: "intimidation", label: "Intimidation" }, { id: "persuasion", label: "Persuasion" }] }],
  },
  {
    id: "inner-magic", name: "Inner Magic", cat: "utility", cost: 2, src: "M",
    blurb: "A cantrip now, and spells at levels 3, 5, 9 and 13.",
    text: "Pick one cantrip: Minor Illusion, Mage Hand, Prestidigitation or Light. At level 3, pick a 1st-level spell from a short list, which you can cast once per Long Rest without a spell slot. At level 5, pick another. At level 9 and again at level 13, pick one more spell of up to 3rd level. You pick Intelligence, Wisdom or Charisma as your spellcasting ability for them. Whenever you finish a Long Rest, you can swap your cantrip and your picked spells for others from the same lists.",
    choices: [
      { key: "cantrip", label: "Cantrip", options: [{ id: "Minor Illusion", label: "Minor Illusion" }, { id: "Mage Hand", label: "Mage Hand" }, { id: "Prestidigitation", label: "Prestidigitation" }, { id: "Light", label: "Light" }] },
      { key: "ability", label: "Spellcasting ability", options: [{ id: "int", label: "Intelligence" }, { id: "wis", label: "Wisdom" }, { id: "cha", label: "Charisma" }] },
    ],
  },
  {
    id: "giants-might", name: "Giant's Might", cat: "utility", cost: 2, src: "M", uses: "rest",
    blurb: "Bonus Action: become Large and strong for 1 minute.",
    text: "As a Bonus Action, you swell with strength for 1 minute and become Large (you must have room). You have Advantage on Strength checks and Strength saving throws, and your Speed increases by 10 feet. This is what lets you use Charge.",
  },
  {
    id: "merry-heart", name: "Merry Heart", cat: "utility", cost: 1, src: "M",
    blurb: "Performance and Persuasion, plus an instrument.",
    text: "You have proficiency in Performance and Persuasion, and in one musical instrument of your choice.",
    upgrade: { name: "Crowd Pleaser", text: "You have Advantage on Performance and Persuasion checks." },
    choices: [{ key: "instrument", label: "Instrument", options: ["Bagpipes", "Drum", "Dulcimer", "Flute", "Horn", "Lute", "Lyre", "Pan Flute", "Shawm", "Viol"].map((i) => ({ id: i, label: i })) }],
  },
  {
    id: "luck", name: "Luck", cat: "utility", cost: 1, src: "SRD",
    blurb: "Reroll a 1 on a d20.",
    text: "When you roll a 1 on the d20 of a D20 Test, you can reroll the die and must use the new roll.",
  },
  {
    id: "resourceful", name: "Resourceful", cat: "utility", cost: 1, src: "SRD",
    blurb: "Heroic Inspiration after every Long Rest.",
    text: `You gain Heroic Inspiration whenever you finish a Long Rest. ${HEROIC_INSPIRATION_TEXT}`,
  },
  {
    id: "versatile", name: "Versatile", cat: "utility", cost: 2, src: "SRD",
    blurb: "Gain an Origin feat of your choice.",
    text: "You gain one Origin feat of your choice. Tap Versatile to see the feats you can choose from.",
  },
  {
    id: "mending-touch", name: "Mending Touch", cat: "utility", cost: 2, src: "A", uses: "rest",
    blurb: "Magic action: touch to heal PB d4s.",
    text: "As a Magic action, you touch a creature (or yourself) and restore a number of d4s equal to your Proficiency Bonus in Hit Points.",
  },
  {
    id: "radiant-awakening", name: "Radiant Awakening", cat: "utility", cost: 3, src: "A", uses: "long", rider: true,
    blurb: "Level 6: a spirit form for 1 minute, once per Long Rest.",
    text: "Unlocks at level 6. As a Bonus Action, once per Long Rest, for 1 minute, you take on a spirit form. At level 6 you choose 2 of the 3 forms each time you use it; at level 12 you gain all 3 at once. Spirit Wings: a flying speed equal to your Speed. Inner Radiance: you shed bright light in a 10-foot radius, and at the end of each of your turns, creatures of your choice within 10 feet take radiant damage equal to your Proficiency Bonus. Gloom Shroud: creatures of your choice within 10 feet that can see you must succeed on a Charisma saving throw (DC 8 + PB + your Charisma modifier) or have the Frightened condition until the end of your next turn. Once on each of your turns while it lasts, you add damage equal to your Proficiency Bonus to one hit (a damage rider).",
  },
];

/** How size-based wording in the traits scales with the character's own size. */
export const SIZE_SCALING_TEXT =
  "Traits that work on larger or smaller creatures scale with your own size. 'Large or smaller' means up to one size larger than you: Medium or smaller if you are Small, Large or smaller if you are Medium, Huge or smaller if you are Large. 'Larger than you' means any creature bigger than your size. A creature 'two or more sizes smaller than you' is Tiny if you are Small or Medium, and Small or Tiny if you are Large. The DM applies these sizes to your actual size, which is shown on your sheet.";

/** Every Monster Hybrid has the Mutant Look drawback unless it takes Passable Looks. */
export const MUTANT_PENALTY = 2;
export const MUTANT_SKILLS: SkillKey[] = ["persuasion", "deception", "performance"];
export const MUTANT_LOOK_TEXT =
  "You are a kind of being no one has ever seen before, and people don't know what to make of you, which makes it harder to charm, trick or impress them. You take a -2 penalty to Charisma checks (already included in your Persuasion, Deception and Performance bonuses) with people who can see your mutations. It does not affect saving throws or spellcasting. The Passable Looks trait removes it.";
export function hasMutantLook(ids: string[]): boolean {
  return !ids.includes("passable-looks");
}

const BY_ID: Record<string, HybridTrait> = Object.fromEntries(HYBRID_TRAITS.map((t) => [t.id, t]));

export function hybridTrait(id: string): HybridTrait | undefined {
  return BY_ID[id];
}

export const HYBRID_CATEGORY_LABELS: Record<HybridCategory, string> = {
  move: "Senses and movement",
  offense: "Offense",
  defense: "Defense",
  utility: "Utility and social",
};

/* ------------------------------------------------------------------ */
/* Build rules                                                         */
/* ------------------------------------------------------------------ */

/** The shape of the wizard choices these rules need. */
export interface HybridBuild {
  hybridTraits: string[];
  hybridChoices: Record<string, string[]>;
  size: string | null;
  versatileFeat: string | null;
  skilledSkills: string[];
  skilledTools: string[];
}

export const has = (ids: string[], id: string) => ids.includes(id);

/** Total points spent: base traits plus 1 for each upgrade. */
export function hybridCost(ids: string[]): number {
  let total = 0;
  for (const id of ids) {
    if (id.endsWith("+")) total += 1;
    else total += BY_ID[id]?.cost ?? 0;
  }
  return total;
}

/** Cost of a trait you could still add (its base, or 1 for an upgrade). */
export function upgradeId(id: string): string {
  return `${id}+`;
}

/** Why this trait can't be added right now, or null if it can. */
export function hybridBlockReason(ids: string[], id: string, budget: number = HYBRID_BUDGET): string | null {
  const t = BY_ID[id];
  if (!t) return "Unknown trait.";
  if (has(ids, id)) return null;
  if (hybridCost(ids) + t.cost > budget) return "Not enough points left.";
  if (t.requires && !t.requires.some((r) => has(ids, r))) {
    return `Needs ${t.requires.map((r) => BY_ID[r]?.name ?? r).join(" or ")} first.`;
  }
  return null;
}

/** Why this upgrade can't be added right now, or null if it can. */
export function upgradeBlockReason(ids: string[], id: string, budget: number = HYBRID_BUDGET): string | null {
  const t = BY_ID[id];
  if (!t?.upgrade) return "No upgrade.";
  if (!has(ids, id)) return "Pick the trait first.";
  if (has(ids, upgradeId(id))) return null;
  if (hybridCost(ids) + 1 > budget) return "Not enough points left.";
  return null;
}

/** Removing a trait also removes its upgrade, and anything that needs it. */
export function removeHybridTrait(ids: string[], id: string): string[] {
  let next = ids.filter((x) => x !== id && x !== upgradeId(id));
  for (const t of HYBRID_TRAITS) {
    if (t.requires && next.includes(t.id) && !t.requires.some((r) => next.includes(r))) {
      next = removeHybridTrait(next, t.id);
    }
  }
  return next;
}

/** Choices (like the damage type) stored for a trait. */
export function choiceOf(b: Pick<HybridBuild, "hybridChoices">, traitId: string, key: string): string[] {
  return b.hybridChoices[`${traitId}:${key}`] ?? [];
}

/** Everything wrong with a build, in plain words. An empty list means it is ready. */
export function hybridProblems(b: HybridBuild): string[] {
  const out: string[] = [];
  if (!b.size) out.push("Choose Small or Medium.");
  const ids = b.hybridTraits;
  if (ids.filter((x) => !x.endsWith("+")).length === 0) out.push("Pick at least one trait.");
  if (hybridCost(ids) > HYBRID_BUDGET) out.push("You have spent more than 4 points.");
  for (const id of ids) {
    const base = id.endsWith("+") ? id.slice(0, -1) : id;
    if (!BY_ID[base]) out.push("Unknown trait.");
    if (id.endsWith("+") && !has(ids, base)) out.push(`${BY_ID[base]?.name ?? base} upgrade needs the trait.`);
  }
  for (const id of ids) {
    if (id.endsWith("+")) continue;
    const t = BY_ID[id];
    if (!t) continue;
    if (t.requires && !t.requires.some((r) => has(ids, r))) out.push(`${t.name} needs ${t.requires.map((r) => BY_ID[r]?.name ?? r).join(" or ")}.`);
    for (const c of t.choices ?? []) {
      const picked = choiceOf(b, id, c.key);
      if (picked.length !== (c.count ?? 1)) out.push(`${t.name}: choose ${c.label.toLowerCase()}.`);
    }
    if (id === "natural-weapon") {
      const type = choiceOf(b, id, "type")[0];
      const mastery = choiceOf(b, id, "mastery")[0];
      const opt2 = BY_ID[id].choices?.[1].options.find((o) => o.id === mastery);
      if (type && opt2?.only && !opt2.only.includes(type)) out.push("Natural Weapon: the mastery property doesn't match the weapon.");
    }
  }
  if (has(ids, "versatile")) {
    if (!b.versatileFeat) out.push("Versatile: choose an Origin feat.");
    if (b.versatileFeat === "Skilled" && b.skilledSkills.length + b.skilledTools.length !== 3) {
      out.push("Skilled: choose 3 skills or tools.");
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* What a build gives the character sheet                               */
/* ------------------------------------------------------------------ */

/** Skill proficiencies granted by the chosen traits. */
export function hybridSkills(b: Pick<HybridBuild, "hybridTraits" | "hybridChoices">): SkillKey[] {
  const ids = b.hybridTraits;
  const out: string[] = [];
  if (has(ids, "quiet-step")) out.push("stealth");
  if (has(ids, "trackers-instinct")) out.push(...choiceOf(b, "trackers-instinct", "skill"));
  if (has(ids, "silver-tongue")) out.push(...choiceOf(b, "silver-tongue", "skills"));
  if (has(ids, "merry-heart")) out.push("performance", "persuasion");
  return out as SkillKey[];
}

/** One look-fragment per trait: what the body shows, and the creature it comes from. */
const LOOK_BITS: Record<string, string> = {
  "night-eyes": "large, reflective eyes like an owl's or a cat's that catch the light",
  "wings": "a broad pair of wings folded at your back, like a hawk's or a bat's",
  "glide": "loose skin stretched between arm and flank, like a flying squirrel's",
  "wall-crawler": "fingers and toes that grip like a gecko's",
  "swimmer": "webbed fingers and toes, like an otter's",
  "gills": "thin gill slits along your neck, like a fish's",
  "spring-legs": "long, springy hind legs like a hare's",
  "long-stride": "long legs and a loping gait, like a wolf's",
  "hop": "powerful calves like a frog's",
  "squeeze": "a loose, boneless-looking body like an octopus's",
  "jaunt": "a faint haze that clings to you like cloud mist",
  "long-arms": "unusually long arms, like an ape's",
  "pack-hunter": "a wolfish, watchful stance",
  "toxic-skin": "bright, slick skin like a poison frog's",
  "breath-weapon": "a throat that glows faintly when you breathe deep, like a dragon's",
  "spore-burst": "patches of fungus that bloom on your shoulders and back",
  "natural-plating": "tough, overlapping plates over your skin, like an armadillo's",
  "shell-retreat": "a domed shell across your back, like a tortoise's",
  "venom-blood": "faintly green veins, like a viper's",
  "spell-ward": "eyes that shimmer with odd symbols",
  "toughness": "a thick, stocky frame, like a badger's",
  "storms-thunder": "hair that crackles with static, like a storm cloud",
  "celestial-ward": "a soft glow in your eyes, like a spirit's",
  "heavy-frame": "heavy shoulders and thick bones, like a bear's",
  "quiet-step": "soft, padded feet, like a cat's",
  "feed-to-heal": "a wide mouth full of sharp teeth, like a pike's",
  "fearsome-roar": "a deep chest and a voice that rumbles, like a lion's",
  "grasping-trunk": "a flexible trunk where a nose should be, like an elephant's",
  "extra-arms": "a second, smaller pair of arms below the first, like a mantis's",
  "flowing-limbs": "limbs that ripple and reshape like clay",
  "tireless-body": "stiff, still limbs and a body that never seems to tire, like a golem's",
  "self-repair": "seams and rivets where wounds should be, like a golem's",
  "face-shifting": "a face that seems to shift when you aren't looked at directly, like a mimic's",
  "towering-build": "a towering frame, taller than most doorways, like a giant's",
  "thought-speech": "a quiet, far-off look, as if you are listening to someone no one else can hear",
  "merry-heart": "a bright, easy grin like a satyr's",
  "giants-might": "a body that swells a little with every deep breath, like a giant's",
  "radiant-awakening": "faint light that gathers behind your shoulders, like a spirit's",
  "mending-touch": "warm, gentle hands",
};

const WEAPON_LOOK: Record<string, string> = {
  bite: "a muzzle of sharp fangs",
  claws: "hooked claws on your fingers, like a bear's",
  talons: "curved talons on your fingers and toes, like an eagle's",
  hooves: "hard hooves, like a stag's",
  horns: "a crown of horns, like a ram's",
};

/** A suggested physical description, built from the creatures the picked traits came from. */
export function hybridLookSuggestion(b: HybridBuild): string {
  const ids = b.hybridTraits;
  const bits: string[] = [];
  const nw = choiceOf(b, "natural-weapon", "type")[0];
  if (has(ids, "natural-weapon") && nw && WEAPON_LOOK[nw]) bits.push(WEAPON_LOOK[nw]);
  const bw = choiceOf(b, "breath-weapon", "type")[0];
  if (has(ids, "breath-weapon") && bw) bits.push(`a throat that glows with ${bw} when you breathe deep, like a dragon's`);
  const es = choiceOf(b, "elemental-skin", "type")[0];
  if (has(ids, "elemental-skin") && es) bits.push(`skin that carries a ${es} sheen, like an elemental's`);
  for (const t of HYBRID_TRAITS) {
    if (t.id === "breath-weapon") continue;
    if (has(ids, t.id) && LOOK_BITS[t.id]) bits.push(LOOK_BITS[t.id]);
  }
  if (bits.length === 0) return "";
  const head = hasMutantLook(ids)
    ? "You are a mix of creatures nobody has ever catalogued, and strangers look twice. "
    : "Your mutations are subtle, and you pass for ordinary at a glance, but a closer look shows them. ";
  let out = head + "Look closely and you see:";
  for (const bit of bits) {
    const next = out + (out.endsWith(":") ? " " : "; ") + bit;
    if (next.length > 930) break;
    out = next;
  }
  return out + ". Add your height, build, hair and clothing.";
}

export function weaponDamageType(type: string | undefined): string {
  return (type && WEAPON_DAMAGE[type]) || "Bludgeoning";
}

/** The Natural Weapon die by character level (the Monk's Martial Arts die, one step higher). */
export function naturalWeaponDie(level: number): string {
  if (level >= 17) return "2d8";
  if (level >= 11) return "1d12";
  if (level >= 5) return "1d10";
  return "1d8";
}

/** Full text for a chosen trait on the sheet: the wording, the picked choices and upgrade. */
export function hybridSheetEntry(b: Pick<HybridBuild, "hybridTraits" | "hybridChoices">, id: string): { name: string; description: string } | null {
  const t = BY_ID[id];
  if (!t) return null;
  const picks = (t.choices ?? [])
    .map((c) => {
      const labels = choiceOf(b, id, c.key).map((v) => c.options.find((o) => o.id === v)?.label ?? v);
      return labels.length ? `${c.label}: ${labels.join(", ")}` : "";
    })
    .filter(Boolean);
  const upgraded = t.upgrade && has(b.hybridTraits, upgradeId(id));
  const name = `${t.name}${upgraded ? ` + ${t.upgrade!.name}` : ""}${picks.length ? ` (${picks.join("; ")})` : ""}`;
  const description = `${t.text}${upgraded ? ` UPGRADE (${t.upgrade!.name}): ${t.upgrade!.text}` : ""}${t.rider ? " (Damage rider: only one rider can be added to each hit.)" : ""}${t.uses === "rest" ? " Uses: your Proficiency Bonus; 1 back on a Short Rest (2 from level 10); all on a Long Rest." : t.uses === "long" ? " Uses: once per Long Rest." : ""}`;
  return { name, description };
}
