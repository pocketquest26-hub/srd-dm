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
          "As a Bonus Action, spend 4 Focus Points. For 1 minute, a 10-foot area around you is heavily obscured, attack rolls against you have Disadvantage while you are inside it (attackers cannot see you in the darkness), and Flurry of Blows and Nightwalker cost no Focus Points. Once you use this feature, you can't use it again until you finish a Long Rest.",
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
          "You gain Darkvision 60 feet, or an extra 30 feet if you already have it. As a Bonus Action, spend 1 Focus Point to wrap yourself in shimmering glare for 10 minutes. For that time you have Advantage on Dexterity (Stealth) checks in bright light or dim light, you can create, grow, shrink, or move patches of light within 30 feet of you, and you and any creatures you choose within 20 feet that you can see gain a +10 bonus to Dexterity (Stealth) checks.",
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
          "As a Bonus Action, spend 4 Focus Points. For 1 minute, a 10-foot area around you is heavily obscured by dazzling light, attack rolls against you have Disadvantage while you are inside it (attackers cannot make you out in the glare), and Flurry of Blows and Dawnstep cost no Focus Points. Once you use this feature, you can't use it again until you finish a Long Rest.",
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
];

export interface SubclassOption {
  name: string;
  description: string;
  custom: boolean;
}

export function customSubclassesFor(classId: ClassId): CustomSubclass[] {
  return CUSTOM_SUBCLASSES.filter((s) => s.classId === classId);
}
