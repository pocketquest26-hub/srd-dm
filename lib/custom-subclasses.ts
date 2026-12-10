import type { ClassId } from "@/lib/srd-data";
import type { SubclassFeature } from "@/lib/srd-subclasses";

/**
 * Original PocketQuest subclasses (not from any D&D book). They are offered at level 3 next to the
 * class's SRD subclass. Resource counts (Focus Points, tormented souls) are tracked by the Dungeon Master.
 */
export interface CustomSubclass {
  classId: ClassId;
  name: string;
  description: string;
  features: SubclassFeature[];
}

export const CUSTOM_SUBCLASSES: CustomSubclass[] = [
  {
    classId: "monk",
    name: "Way of the Night Fist",
    description:
      "A monk who fights from the dark: shadow-cloaked stealth, necrotic strikes, and teleporting between patches of gloom.",
    features: [
      {
        name: "Dimming Veil",
        level: 3,
        description:
          "You gain Darkvision 60 feet, or an extra 30 feet if you already have it. As a Bonus Action, spend 1 Focus Point to cloak yourself for 10 minutes. For that time you have Advantage on Dexterity (Stealth) checks in dim light or darkness, you can create, grow, shrink, or move shadows within 30 feet of you, and you and any creatures you choose within 20 feet that you can see gain a +10 bonus to Dexterity (Stealth) checks.",
      },
      {
        name: "Nightmare Strike",
        level: 3,
        description:
          "When you hit with an Unarmed Strike while you or the target is in dim light or darkness, you can spend 1 Focus Point to deal extra Necrotic damage equal to one roll of your Martial Arts die.",
      },
      {
        name: "Nightwalker",
        level: 6,
        description:
          "As a Bonus Action, spend 1 Focus Point to teleport up to 60 feet to an unoccupied space you can see that is in dim light or darkness. You have Advantage on the first attack roll you make before the end of your turn.",
      },
      {
        name: "Cover of Darkness",
        level: 11,
        description:
          "When a creature you can see hits you with an attack while you are in dim light or darkness, you can spend 1 Focus Point as a Reaction. You gain Resistance to that attack's damage, and you can move up to 10 feet without provoking Opportunity Attacks.",
      },
      {
        name: "Night Terror",
        level: 17,
        description:
          "As a Bonus Action, spend 4 Focus Points. For 1 minute, a 10-foot area that moves with you is heavily obscured, attack rolls against you have Disadvantage while you are inside it (attackers cannot see you in the darkness), and Flurry of Blows and Nightwalker cost no Focus Points. Once you use this feature, you can't use it again until you finish a Long Rest.",
      },
    ],
  },
  {
    classId: "monk",
    name: "Way of the Dawn Fist",
    description:
      "A monk who fights with light: dazzling glare that hides you, radiant strikes, and stepping between patches of brightness.",
    features: [
      {
        name: "Dawn Veil",
        level: 3,
        description:
          "You gain Darkvision 60 feet, or an extra 30 feet if you already have it. As a Bonus Action, spend 1 Focus Point to wrap yourself in shimmering glare for 10 minutes. For that time you can create, grow, shrink, or move patches of light within 30 feet of you, and you and any creatures you choose within 20 feet that you can see gain a +10 bonus to Wisdom (Perception) and Intelligence (Investigation) checks while in bright light.",
      },
      {
        name: "Dawn Strike",
        level: 3,
        description:
          "When you hit with an Unarmed Strike while you or the target is in bright light or dim light, you can spend 1 Focus Point to deal extra Radiant damage equal to one roll of your Martial Arts die.",
      },
      {
        name: "Dawnstep",
        level: 6,
        description:
          "As a Bonus Action, spend 1 Focus Point to teleport up to 60 feet to an unoccupied space you can see that is in bright light or dim light. You have Advantage on the first attack roll you make before the end of your turn.",
      },
      {
        name: "Cover of Daylight",
        level: 11,
        description:
          "When a creature you can see hits you with an attack while you are in bright light or dim light, you can spend 1 Focus Point as a Reaction. You gain Resistance to that attack's damage, and you can move up to 10 feet without provoking Opportunity Attacks.",
      },
      {
        name: "Blinding Dawn",
        level: 17,
        description:
          "As a Bonus Action, spend 4 Focus Points. For 1 minute, a 10-foot area that moves with you is heavily obscured by dazzling light, attack rolls against you have Disadvantage while you are inside it (attackers cannot make you out in the glare), and Flurry of Blows and Dawnstep cost no Focus Points. Once you use this feature, you can't use it again until you finish a Long Rest.",
      },
    ],
  },
  {
    classId: "rogue",
    name: "Ghostblade",
    description:
      "A rogue who commands tormented souls: they strike from afar, harden you against death, and rise as a spectral chorus.",
    features: [
      {
        name: "Tormented Souls",
        level: 3,
        description:
          "You command 3 tormented souls, and you gain 1 more every 2 Rogue levels after 3 (4 at level 5, 5 at level 7, and so on, to 10 at level 17). When you hit with an attack, you can expend one soul to deal Necrotic damage equal to half your Rogue level (rounded up) to a creature you can see within 50 feet. You can expend only one soul per turn, whether for this feature, Haunting Torment, or Chorus of the Dead. You regain all expended souls after a Long Rest and 1 expended soul after a Short Rest.",
      },
      {
        name: "Lingering Voice",
        level: 3,
        description:
          "After you finish a Short or Long Rest, choose one skill or tool proficiency. You have that proficiency until you finish your next rest.",
      },
      {
        name: "Soul Harvest",
        level: 9,
        description:
          "When you deal the killing blow to a creature, you can use your Reaction to harvest its soul and regain 1 expended tormented soul. While you have at least 1 tormented soul, you have Advantage on Death Saving Throws and Constitution saving throws.",
      },
      {
        name: "Haunting Torment",
        level: 9,
        description:
          "As a Bonus Action, expend 1 tormented soul to torment a creature you can see within 50 feet. It makes a Wisdom saving throw (DC 8 plus your Dexterity modifier and Proficiency Bonus). On a failed save, it has Disadvantage on attack rolls for 5 minutes. The soul is spent and does not return to you until you regain souls normally. The effect ends early if you are Incapacitated.",
      },
      {
        name: "Veilwalker",
        level: 13,
        description:
          "As a Bonus Action, become half-spirit for 10 minutes. You have Resistance to Bludgeoning, Piercing, and Slashing damage, a Fly Speed equal to your Speed, and you can move through creatures and objects. If you end your turn inside an object, you are pushed to the nearest open space and take 1d10 Force damage. The effect ends if you are Incapacitated. Once you use this feature, you can't use it again until you finish a Long Rest.",
      },
      {
        name: "Chorus of the Dead",
        level: 17,
        description:
          "When you hit with an attack, you can expend 1 tormented soul to deal Necrotic damage equal to your Rogue level, divided however you like among any number of creatures you can see within 50 feet. When a battle ends, you regain 1 expended tormented soul.",
      },
    ],
  },
  {
    classId: "barbarian",
    name: "Path of the Pack-Spirit",
    description:
      "A raging hunter who borrows the body of a prowling beast: claws, speed, keen senses, and a pack of allies who run with you.",
    features: [
      {
        name: "Beast Aspect",
        level: 3,
        description:
          "When you enter a Rage, choose one aspect that lasts until the Rage ends. Claws: your Unarmed Strikes deal 1d8 Slashing damage, and once per turn you can make one Unarmed Strike as a Bonus Action. Prowl: your Speed increases by 15 feet and you ignore Difficult Terrain. Tide: you gain a Swim Speed and a Climb Speed equal to your Speed.",
      },
      {
        name: "Beast Tongue",
        level: 3,
        description:
          "You can cast Speak with Animals as a Ritual (Wisdom is your spellcasting ability for it). Beasts that are not hostile to you start out friendly toward you.",
      },
      {
        name: "Trailing Senses",
        level: 6,
        description:
          "While raging, you have Advantage on Wisdom (Perception) and Wisdom (Survival) checks that rely on scent or hearing, and you have Blindsight out to 10 feet.",
      },
      {
        name: "Pack Rally",
        level: 10,
        description:
          "When you enter a Rage, up to a number of allies equal to your Proficiency Bonus within 30 feet that can see or hear you gain Temporary Hit Points equal to your Barbarian level and 10 extra feet of Speed until the end of your next turn.",
      },
      {
        name: "Apex Aspect",
        level: 14,
        description:
          "When you Rage, you can choose two Beast Aspects. Once per Rage, when you reduce a creature to 0 Hit Points, each enemy within 15 feet of you that can see you must succeed on a Wisdom saving throw (DC 8 plus your Strength modifier and Proficiency Bonus) or be Frightened until the end of your next turn.",
      },
    ],
  },
  {
    classId: "barbarian",
    name: "Path of the Chaos Tide",
    description:
      "A rage that spills raw, unpredictable power into the world: every Rage brings a different surge of magic.",
    features: [
      {
        name: "Chaos Surge",
        level: 3,
        description:
          "When you enter a Rage, roll a d8 and gain the matching effect until the Rage ends. 1 Bolt: when you hit with an attack, deal an extra 1d6 Lightning damage. 2 Chill: creatures that start their turn within 5 feet of you take 1d6 Cold damage. 3 Leap: your jump distances triple. 4 Skin of Stone: +2 bonus to AC. 5 Glow: you shed bright light in a 10-foot radius, and enemies in it have Disadvantage on attack rolls against your allies. 6 Thorns: a creature that hits you with a melee attack takes 1d6 Piercing damage. 7 Gale: you have a Fly Speed of 10 feet and fall when the Rage ends. 8 Mend: at the start of each of your turns you regain 1d6 Hit Points.",
      },
      {
        name: "Choose Your Tide",
        level: 6,
        description:
          "Once per Long Rest, when you enter a Rage, you can choose your Chaos Surge result instead of rolling. Also once per Long Rest, you can reroll your Chaos Surge and must take the new result.",
      },
      {
        name: "Two Currents",
        level: 10,
        description:
          "When you enter a Rage, you roll twice on the Chaos Surge table and gain both results. If you roll the same number twice, reroll the second.",
      },
      {
        name: "Storm Shell",
        level: 14,
        description:
          "While raging, you have Resistance to Cold, Fire, Lightning, and Thunder damage. When you take damage of one of those types, your next weapon hit before the end of your next turn deals an extra 1d10 damage of that type.",
      },
    ],
  },
  {
    classId: "barbarian",
    name: "Path of the Ancestral Wall",
    description:
      "You rage alongside the spirits of those who held the line before you, guarding your allies and punishing anyone who slips past.",
    features: [
      {
        name: "Spirit Elders",
        level: 3,
        description:
          "While raging, as a Bonus Action you can mark a creature you can see within 30 feet with a spectral sigil until the start of your next turn. If the marked creature attacks anyone other than you, it takes 1d8 Force damage (2d8 at level 10).",
      },
      {
        name: "Shield of the Dead",
        level: 3,
        description:
          "While raging and wearing no armor, you gain a +1 bonus to AC from a spectral shield, and you can use your Reaction to impose Disadvantage on an attack roll against an ally within 5 feet of you.",
      },
      {
        name: "Wall of Elders",
        level: 6,
        description:
          "While you are raging, allies within 10 feet of you gain a +1 bonus to saving throws. Once per Rage, when an ally within 30 feet fails a saving throw, you can use your Reaction to let them reroll it and take the new result.",
      },
      {
        name: "Unbroken Line",
        level: 10,
        description:
          "While raging, the area within 5 feet of you is Difficult Terrain for your enemies, and your Opportunity Attacks deal an extra 1d8 Force damage.",
      },
      {
        name: "Last Stand of the Ancestors",
        level: 14,
        description:
          "Once per Long Rest, when you or an ally within 30 feet would drop to 0 Hit Points, spectral ancestors catch them: the target instead drops to 1 Hit Point and gains Temporary Hit Points equal to your Barbarian level plus your Constitution modifier.",
      },
    ],
  },
  {
    classId: "barbarian",
    name: "Path of the Storm",
    description:
      "Your rage is a thunderhead given a body: crackling lightning, driving hail, or howling wind surrounds you.",
    features: [
      {
        name: "Storm Aura",
        level: 3,
        description:
          "When you Rage, choose a type of storm for a 10-foot aura around you. Lightning: creatures of your choice in the aura take 2 Lightning damage at the start of your turn (3 at level 6, 4 at level 10, 5 at level 14). Hail: enemies in the aura have their Speed reduced by 10 feet. Wind: you and allies in the aura ignore Difficult Terrain from weather and have Advantage on saving throws against being pushed or knocked Prone.",
      },
      {
        name: "Tempest Soul",
        level: 6,
        description:
          "You gain Resistance to Lightning and Thunder damage. Once per Long Rest, you can breathe underwater and walk across the surface of water as if it were solid ground for 1 minute (no action required).",
      },
      {
        name: "Thunder Step",
        level: 10,
        description:
          "While raging, as a Bonus Action you can teleport up to 30 feet to an unoccupied space you can see. Each creature within 5 feet of the space you left must succeed on a Constitution saving throw (DC 8 plus your Strength modifier and Proficiency Bonus) or take 2d6 Thunder damage.",
      },
      {
        name: "Eye of the Storm",
        level: 14,
        description:
          "While raging, your Storm Aura has a 20-foot radius. Once per Rage, you can unleash it as an action: each creature of your choice in the aura makes a Dexterity saving throw (DC 8 plus your Strength modifier and Proficiency Bonus), taking 4d10 Lightning damage on a failed save, or half as much on a success.",
      },
    ],
  },
  {
    classId: "barbarian",
    name: "Path of the Divine",
    description:
      "A rage that feels like a god standing behind you: radiant or necrotic fury, blessings, and a refusal to fall.",
    features: [
      {
        name: "Divine Fury",
        level: 3,
        description:
          "While raging, the first creature you hit on each of your turns takes extra damage equal to 1d6 plus half your Barbarian level (rounded down). Choose Radiant or Necrotic damage each time you Rage.",
      },
      {
        name: "Warding Prayer",
        level: 3,
        description:
          "You can cast Detect Evil and Good and Bless, each once per Long Rest without expending a spell slot. Wisdom is your spellcasting ability for these spells.",
      },
      {
        name: "Zealot's Resolve",
        level: 6,
        description:
          "The first time in each Rage that you would drop to 0 Hit Points, you instead drop to 1 Hit Point. Your Rage also does not end early from a lack of attacking or taking damage on the turn this happens.",
      },
      {
        name: "Radiant Presence",
        level: 10,
        description:
          "While you are raging, allies within 30 feet have Advantage on saving throws against being Frightened or Charmed. When you hit a creature with Divine Fury, one ally of your choice within 30 feet regains Hit Points equal to your Barbarian level.",
      },
      {
        name: "Chosen of the Gods",
        level: 14,
        description:
          "Once per Long Rest, as a Bonus Action while raging, you call down a blazing halo for 1 minute. You gain a Fly Speed equal to your Speed (you can hover), the dice of your Divine Fury become d10s, and you have Resistance to Radiant and Necrotic damage.",
      },
    ],
  },
];

export interface SubclassOption {
  name: string;
  description: string;
  custom: boolean;
}

export function customSubclassesFor(classId: ClassId): CustomSubclass[] {
  return CUSTOM_SUBCLASSES.filter((s) => s.classId === classId);
}
