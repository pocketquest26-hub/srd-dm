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
  {
    classId: "fighter",
    name: "Warrior of the Mind",
    description: "A fighter who shapes raw will into force and shields.",
    features: [
      { name: "Mind Dice", level: 3, description: "You have a pool of Mind Dice (d6s, count = 2 × Proficiency Bonus) that recharge on a Long Rest, and you regain one die on a Short Rest. You can spend one die to: Mind Shove (when you hit with a weapon, deal extra Force damage equal to the die and push the target up to 10 feet), Mind Shield (Reaction: reduce damage taken by an ally within 30 feet by the die plus your Intelligence modifier), or Mind Guard (add the die to a saving throw as a Reaction)." },
      { name: "Thought Sprint", level: 3, description: "As a Bonus Action once per Short Rest, you can leap by thought: you gain a Fly Speed equal to your Speed until the end of your turn." },
      { name: "Mind Link", level: 7, description: "As a Bonus Action once per Long Rest, link minds with up to Proficiency Bonus creatures within 30 feet for 1 hour. Linked creatures can talk telepathically and each gains a +1 bonus to initiative while linked." },
      { name: "Surge of Thought", level: 10, description: "Your Mind Dice become d8s. You can spend one Mind Die to cast Telekinesis (Intelligence, concentration) as a Bonus Action; it ends if you take damage." },
      { name: "Bulwark of Will", level: 15, description: "Once per Long Rest as a Reaction, when you or an ally within 30 feet takes damage, the damage becomes Force damage you absorb: reduce it to 0 and spend a number of Mind Dice up to your Proficiency Bonus, adding their total to your next damage roll within 1 minute." },
      { name: "Master of Thought", level: 18, description: "Your Mind Dice become d10s. You regain a Mind Die when you roll Initiative and have none." },
    ],
  },
  {
    classId: "fighter",
    name: "Giantkin",
    description: "Carve the runes of giants into your gear and grow to match them.",
    features: [
      { name: "Rune Carver", level: 3, description: "You learn Giant (language) and gain proficiency with Smith's Tools. You learn 2 runes from this list and can carve each into a worn or held item over a Short Rest: Frost (+2 on Strength checks and saves against cold), Stone (Darkvision 120 feet), Fire (when you hit with the item, extra 1d6 Fire damage once per turn), Cloud (Advantage on Deception and Persuasion checks and +1 AC against ranged attacks), Hill (Advantage on saves against being knocked Prone). You learn one more rune at levels 7, 10, and 15." },
      { name: "Giant's Might", level: 3, description: "As a Bonus Action, you can grow for 1 minute. You become Large (if there is room), gain Advantage on Strength checks and saves, and once per turn one weapon hit deals extra 1d6 damage (1d8 at 10, 1d10 at 18). You can do this a number of times equal to your Proficiency Bonus per Long Rest." },
      { name: "Runed Guard", level: 7, description: "Once per Short Rest, when you take damage from an attack, you can use your Reaction to channel the rune's ward: reduce the damage by your Fighter level plus your Constitution modifier." },
      { name: "Greater Rune Power", level: 10, description: "Each rune gives a second effect when you use Giant's Might: Frost (creatures hit take -10 Speed until the start of your next turn), Stone (the first attack against you each turn has Disadvantage), Fire (extra damage becomes 1d8), Cloud (when an attack hits an ally within 30 feet, you can switch places with them as a Reaction), Hill (you ignore Difficult Terrain)." },
      { name: "Titanic Form", level: 15, description: "When you use Giant's Might you become Huge if there is room, and your melee reach increases by 5 feet. You can use Giant's Might at the start of each combat for free once per Long Rest." },
      { name: "Rune Master", level: 18, description: "Each rune you have carved works on two items. You gain one extra use of Giant's Might on each Short Rest." },
    ],
  },
  {
    classId: "fighter",
    name: "Wyrdbow",
    description: "Arrows that carry spells of the archer's own choosing.",
    features: [
      { name: "Wyrd Quiver", level: 3, description: "You gain proficiency with Arcana or Nature. You learn 2 Wyrd Arrows; at the end of a Short or Long Rest, you can prepare a number of arrows equal to your Proficiency Bonus with a chosen Wyrd effect. When you shoot a prepared arrow, the hit deals an extra 2d6 damage of the effect's type and the effect triggers. Wyrd Arrows: Snare (Strength save or Restrained until the end of its next turn), Rime (Cold damage and Speed halved), Cinder (Fire damage and the target ignites for 1d4 Fire damage at the start of its turns until it uses its action to put it out), Sting (Piercing damage, and the target has Disadvantage on its next attack), Blind (Constitution save or Blinded until the end of your next turn)." },
      { name: "Curving Shot", level: 3, description: "When you miss with a ranged weapon attack, you can use your Reaction to reroll the attack against a different target within 30 feet of the first target (once per turn)." },
      { name: "Wyrd Mastery", level: 7, description: "You learn 2 more Wyrd Arrows and prepare Proficiency Bonus + 1 arrows. New arrows: Seeker (the attack ignores half and three-quarters cover, and you can see the target as part of the shot even if it is not visible, for 1 round), Tether (the target cannot move farther from you than 20 feet until the end of its next turn)." },
      { name: "Twin Arrow", level: 10, description: "Once per turn when you hit with a Wyrd Arrow, you can immediately fire a second Wyrd Arrow at another creature within 30 feet of the first." },
      { name: "Wyrd Ricochet", level: 15, description: "When you hit with a Wyrd Arrow, the arrow's effect also strikes a second creature of your choice within 10 feet of the target (no extra damage dice)." },
      { name: "Wyrd Fusillade", level: 18, description: "Once per Long Rest, you can fire a Wyrd Arrow at each creature in a 30-foot-radius sphere you can see within 120 feet. Roll one attack per target; each Wyrd Arrow that hits uses a prepared arrow of your choice." },
    ],
  },
  {
    classId: "fighter",
    name: "Outrider",
    description: "A fighter in the saddle, shield on arm, lance in hand.",
    features: [
      { name: "Bonded Mount", level: 3, description: "You gain proficiency in Animal Handling or Survival (your choice). You gain a trained Riding Horse or Warhorse bonded to you (use the SRD stat block). It acts on your initiative; while you are mounted, you can use your Reaction to make it Dodge or Dash." },
      { name: "Mark of the Charger", level: 3, description: "When you move at least 20 feet straight toward a creature and hit it with a melee attack on the same turn, the creature takes extra damage equal to half your Fighter level (round up) and cannot make Opportunity Attacks against you until the start of your next turn." },
      { name: "Hold the Line", level: 3, description: "While mounted, enemies within 5 feet of you that try to move away provoke an Opportunity Attack from you even if they take the Disengage action." },
      { name: "Saddle Reflexes", level: 7, description: "While mounted, you have Advantage on Dexterity saves, and if your mount is subject to an effect that lets it make a Dexterity save for half damage, it takes none on a success and half on a failure." },
      { name: "Standard Bearer", level: 10, description: "As a Bonus Action once per Short Rest, you raise a banner for 1 minute. Allies that can see you gain +1 to attack rolls and to saving throws against being Frightened." },
      { name: "Unhorseable", level: 15, description: "If a creature attacks you while you are mounted, you can use your Reaction to cause your mount to take the hit instead." },
      { name: "Champion's Charge", level: 18, description: "Once per Long Rest, you and your mount can make a Charge: move up to twice your Speed in a straight line, passing through creatures; each creature you pass through makes a Strength save or takes 4d8 Bludgeoning damage and is knocked Prone, and you can make one weapon attack at the end of the movement with Advantage." },
    ],
  },
  {
    classId: "fighter",
    name: "Stillblade",
    description: "A calm warrior who turns patience into a perfect, sudden strike.",
    features: [
      { name: "Still Mind", level: 3, description: "You gain proficiency with Insight or Persuasion. When you take the Dodge action, you also gain Advantage on Wisdom saving throws until the start of your next turn." },
      { name: "Resolve", level: 3, description: "You have a pool of Resolve Points equal to your Proficiency Bonus, which recharge on a Short or Long Rest. As a Bonus Action you can spend 1 Resolve to gain Advantage on all weapon attacks you make this turn." },
      { name: "Unflinching Edge", level: 7, description: "When you take damage from a weapon attack, you can spend 1 Resolve as a Reaction to halve it and make the attacker's next attack against you at Disadvantage." },
      { name: "The Waiting Cut", level: 10, description: "If you take the Ready action to attack, you can make that attack as part of the Ready's Reaction with Advantage, adding your Fighter level to the damage roll." },
      { name: "Flowing Combat", level: 15, description: "At the start of your turn you can spend 1 Resolve to gain an extra Bonus Action this turn that can only be used to Dash, Disengage, or make a weapon attack with a Light weapon." },
      { name: "One Perfect Strike", level: 18, description: "Once per Long Rest, when you hit with a weapon, you can declare a Perfect Strike: the attack is treated as a critical hit. If the target has fewer than 40 Hit Points after the damage, it must make a Constitution save or fall Unconscious for 1 minute." },
    ],
  },
  {
    classId: "monk",
    name: "Way of Mending Hands",
    description: "A healer and a killer who knows exactly where the body breaks.",
    features: [
      { name: "Hands of Mercy", level: 3, description: "When you hit a creature with an Unarmed Strike, you can spend 1 Focus Point to heal a creature within 5 feet of you instead of dealing damage, restoring Hit Points equal to one roll of your Martial Arts die plus your Wisdom modifier. You can also heal when you use the Help action." },
      { name: "Hands of Harm", level: 3, description: "Once per turn when you hit with an Unarmed Strike, you can spend 1 Focus Point to deal extra Necrotic damage equal to your Martial Arts die plus your Wisdom modifier. You can also spend 1 Focus Point to impose the Poisoned condition on the target until the end of your next turn (Constitution save)." },
      { name: "Physician's Touch", level: 6, description: "When you use Hands of Mercy, you can also end one of: Blinded, Deafened, Paralyzed, Poisoned, or Stunned on the target. The first time each Long Rest you do so for a creature at 0 Hit Points, they regain Hit Points as normal and gain Temporary Hit Points equal to your Monk level." },
      { name: "Mask of the Healer", level: 11, description: "You can use Hands of Mercy as a Reaction when a creature you can see within 30 feet takes damage, moving up to your Speed (without provoking Opportunity Attacks) to reach them." },
      { name: "Final Mercy", level: 17, description: "Once per Long Rest, as an action, you can touch a creature that died within the last minute. Spend 5 Focus Points: the creature returns to life with 1 Hit Point and 1 level of Exhaustion. Or, once per Long Rest, you can choose a creature you have damaged this turn to be Paralyzed until the end of your next turn (Constitution save, no effect on creatures with Legendary Resistance)." },
    ],
  },
  {
    classId: "monk",
    name: "Way of the Spirit Double",
    description: "A spectral twin of your own discipline fights through you.",
    features: [
      { name: "Summon Spirit", level: 3, description: "As a Bonus Action, spend 1 Focus Point to manifest a Spirit Double for 10 minutes, a spectral figure in your image in a space within 10 feet of you. It has your Armor Class, shares your Hit Points (damage to it is damage to you), can be commanded as part of your movement to move 30 feet, and attacks with the same attack bonus as your Unarmed Strike (no Extra Attack)." },
      { name: "Double Strike", level: 3, description: "Once per turn when you take the Attack action, your Double can attack one creature within 5 feet of it; the attack uses your Martial Arts die." },
      { name: "Slipped Step", level: 6, description: "As a Bonus Action, you can swap places with your Double (teleport up to 60 feet) at no cost, or spend 1 Focus Point to do so as a Reaction when you are targeted by an attack (the attack then targets the Double with Disadvantage)." },
      { name: "Watcher Double", level: 11, description: "Your Double shares its senses with you (you can see through it as a Bonus Action), and it has Darkvision 60 feet and Blindsight 10 feet." },
      { name: "Twin Fists", level: 17, description: "While your Double exists, you can spend 3 Focus Points to have it make an attack each time you make a Flurry of Blows attack (using your Martial Arts die), and your Double's attacks deal Force damage." },
    ],
  },
  {
    classId: "monk",
    name: "Way of the Swaying Reed",
    description: "A drunkard's stumble that is actually a perfect dodge.",
    features: [
      { name: "Sway", level: 3, description: "You gain proficiency in Performance and Brewer's Supplies (or one other artisan tool). When you take the Disengage action, your Speed increases by 10 feet until the end of the turn and you gain Advantage on the next attack roll you make this turn." },
      { name: "Drunken Stumble", level: 3, description: "Spend 1 Focus Point as a Bonus Action. Until the end of your turn, you move erratically and your movement ignores Opportunity Attacks. Your first missed attack of the turn still counts as a hit for the purposes of Flurry of Blows, which then deals half damage." },
      { name: "Redirect Blow", level: 6, description: "When a creature misses you with a melee attack, you can use your Reaction and spend 1 Focus Point to let the attacker hit another creature within 5 feet of you or within the attacker's reach (the attacker rerolls the attack against the new target)." },
      { name: "Intoxicated Mastery", level: 11, description: "Once per Short Rest, as a Bonus Action, you can drink in a controlled sip to gain Temporary Hit Points equal to your Monk level + Wisdom modifier and Advantage on Constitution saves for 10 minutes." },
      { name: "Unfalling Reed", level: 17, description: "When you would be knocked Prone or moved against your will, you can use your Reaction and spend 1 Focus Point to remain standing and, if you wish, move up to 10 feet. When a creature misses you with a melee attack, you gain Advantage on your next attack against it." },
    ],
  },
  {
    classId: "monk",
    name: "Way of the Single Edge",
    description: "Devotion to one weapon until it is part of your body.",
    features: [
      { name: "Bonded Weapon", level: 3, description: "Choose one Simple or Martial melee weapon without the Heavy property (or a Monk weapon). Over a Short Rest, you bond with it. It counts as a Monk weapon, and you can summon it to your hand as a Bonus Action if it is within 60 feet." },
      { name: "Edge Technique", level: 3, description: "When you take the Attack action with your Bonded Weapon, you can spend 1 Focus Point to gain +1d6 to the damage roll of one attack, or +2 to AC until the start of your next turn." },
      { name: "One With the Blade", level: 6, description: "Your Bonded Weapon counts as magical for overcoming resistances. When you roll damage with it, you can reroll 1s and 2s once." },
      { name: "Cutting Wind", level: 11, description: "As an action, spend 2 Focus Points: you slash the air in a 15-foot cone, and each creature in it makes a Dexterity save (your Monk save DC) or takes 3d8 Slashing damage (half on a save)." },
      { name: "Perfect Edge", level: 17, description: "When you roll a 20 with your Bonded Weapon, it deals triple damage dice instead of double. Once per Short Rest, you can use a Reaction to attack a creature that hits you with a melee attack." },
    ],
  },
  {
    classId: "paladin",
    name: "Oath of Valor",
    description: "Heroes who inspire by striking first and standing in the open.",
    features: [
      { name: "Tenets of Valor", level: 3, description: "Face danger first. Give credit to your companions. Never take the easy way when the hard one is honorable. Protect the weak without bragging." },
      { name: "Oath Spells", level: 3, description: "Always prepared: level 3: Heroism, Shield of Faith; level 5: Enhance Ability, Zone of Truth; level 9: Haste, Protection from Energy; level 13: Freedom of Movement, Stoneskin; level 17: Greater Restoration, Mass Cure Wounds." },
      { name: "Channel Divinity: Hero's Leap", level: 3, description: "As a Bonus Action, you can jump up to 30 feet in any direction (no check) and land without taking falling damage; creatures within 5 feet of where you land take Force damage equal to your Paladin level and must succeed on a Strength save or fall Prone." },
      { name: "Channel Divinity: Rallying Presence", level: 3, description: "As an action, you can end Frightened on up to your Charisma modifier creatures within 30 feet and give them Temporary Hit Points equal to your Paladin level." },
      { name: "Aura of Valor", level: 7, description: "While you are conscious, you and allies within 10 feet add +2 to Strength checks and Strength saving throws, and they cannot be Frightened. The range becomes 30 feet at level 18." },
      { name: "Deeds of Glory", level: 15, description: "When you or an ally within 30 feet scores a critical hit or reduces a creature to 0 Hit Points, you can use your Reaction to give an ally within 30 feet another attack or action (Dash, Dodge, or Disengage)." },
      { name: "Mantle of the Hero", level: 20, description: "For 1 minute once per Long Rest, you glow like a beacon: you cannot be Charmed or Frightened, your weapon attacks deal an extra 1d8 Radiant damage, and when you hit with an attack, an ally within 30 feet regains 1d6 Hit Points." },
    ],
  },
  {
    classId: "paladin",
    name: "Oath of the Vigil",
    description: "A watchman against what lurks beyond the world.",
    features: [
      { name: "Tenets of the Vigil", level: 3, description: "Stand guard. Remember what the world has forgotten. Be ready for the worst. Trust nothing that comes from beyond without checking it." },
      { name: "Oath Spells", level: 3, description: "Always prepared: level 3: Alarm, Detect Evil and Good; level 5: Augury, See Invisibility; level 9: Dispel Magic, Magic Circle; level 13: Banishment, Locate Creature; level 17: Hold Monster, Scrying." },
      { name: "Channel Divinity: Seeing Through", level: 3, description: "As a Bonus Action for 10 minutes, you and allies within 10 feet can see through illusions and see invisible creatures within 30 feet; you have Advantage on saves against being Charmed." },
      { name: "Channel Divinity: Seal of the Watch", level: 3, description: "As an action, a creature within 30 feet that is a Celestial, Elemental, Fey, Fiend, or Aberration must succeed on a Wisdom save or be Turned for 1 minute. A Turned creature can't move closer to you and must use its action to Dash away." },
      { name: "Watchman's Aura", level: 7, description: "While you are conscious, you and allies within 10 feet have Advantage on saves against being Charmed or Frightened, and a +2 bonus to initiative. The range becomes 30 feet at level 18." },
      { name: "Warded Ground", level: 15, description: "You can take a Short Rest to ward a 30-foot-radius area. For 8 hours, creatures in the area have Advantage on saves against spells from Aberrations, Celestials, Elementals, Fey, and Fiends, and you are alerted if any creature of those types enters." },
      { name: "Eye of the Wardens", level: 20, description: "For 1 minute once per Long Rest, you gain Truesight 60 feet, you can't be surprised, and your weapon attacks against Aberrations, Celestials, Elementals, Fey, and Fiends deal an extra 2d6 Radiant damage." },
    ],
  },
  {
    classId: "paladin",
    name: "Oath of Penance",
    description: "Not mercy, but accountability: you bring judgment to those who wronged others.",
    features: [
      { name: "Tenets of Penance", level: 3, description: "Dread is a tool, not a toy. Take the burden of your own failures. Force the wicked to face what they did. Never strike a surrendered foe." },
      { name: "Oath Spells", level: 3, description: "Always prepared: level 3: Command, Compelled Duel; level 5: Hold Person, Spiritual Weapon; level 9: Fear, Slow; level 13: Dominate Beast, Wall of Fire; level 17: Hold Monster, Wall of Force." },
      { name: "Channel Divinity: Terrifying Presence", level: 3, description: "As an action, each creature of your choice within 30 feet makes a Wisdom save or is Frightened for 1 minute. While Frightened this way, its Speed is 0 and it takes 1d6 Psychic damage at the start of each of your turns." },
      { name: "Channel Divinity: Weight of Guilt", level: 3, description: "As a Bonus Action when you hit a creature, you can curse it: until the end of your next turn, it takes extra Necrotic damage equal to your Paladin level from the first attack by any ally on it." },
      { name: "Aura of Dread", level: 7, description: "While you are conscious, Frightened creatures within 10 feet have Disadvantage on attack rolls and take extra damage equal to your Charisma modifier from your attacks. The range becomes 30 feet at level 18." },
      { name: "Rebuke", level: 15, description: "When a creature within 30 feet of you makes an attack or casts a spell targeting you or an ally, you can use your Reaction to impose a Wisdom save (your Spell Save DC). On a failure, the attack or spell is wasted." },
      { name: "Mantle of Judgment", level: 20, description: "For 1 minute once per Long Rest, any creature within 30 feet that starts its turn Frightened by you is Paralyzed until the end of that turn, and you regain a use of Channel Divinity at the start of each of your turns." },
    ],
  },
  {
    classId: "paladin",
    name: "Oath of Mercy",
    description: "You win by protecting and redeeming, not just by hurting.",
    features: [
      { name: "Tenets of Mercy", level: 3, description: "Give foes a chance to surrender. Heal before you harm. Protect those who cannot protect themselves. Forgive what is repentant." },
      { name: "Oath Spells", level: 3, description: "Always prepared: level 3: Healing Word, Sanctuary; level 5: Calm Emotions, Lesser Restoration; level 9: Beacon of Hope, Revivify; level 13: Death Ward, Guardian of Faith; level 17: Greater Restoration, Raise Dead." },
      { name: "Channel Divinity: Turn Aside", level: 3, description: "As a Reaction when an ally within 30 feet is hit by an attack, you can reduce the damage by 1d8 + your Charisma modifier + your Paladin level." },
      { name: "Channel Divinity: Offer Peace", level: 3, description: "As an action, a creature within 30 feet makes a Wisdom save. On a failure, it can't attack you or your allies for 1 minute unless it's attacked, and you choose whether to heal it for your Paladin level." },
      { name: "Aura of Compassion", level: 7, description: "While you are conscious, you and allies within 10 feet have Resistance to Psychic damage and add your Charisma modifier to saves against being Frightened. The range becomes 30 feet at level 18." },
      { name: "Merciful Strike", level: 15, description: "When you hit with a melee attack, you can choose to knock the target unconscious instead of dealing damage (it can be woken by damage or a Medicine check, and it stays unconscious for 1 minute)." },
      { name: "Saint's Reprieve", level: 20, description: "For 1 minute once per Long Rest, when you drop to 0 Hit Points, you instead regain Hit Points equal to your Paladin level × 5. Once per turn you can end one condition on yourself or an ally within 30 feet." },
    ],
  },
  {
    classId: "ranger",
    name: "Wayfarer of the Fey",
    description: "A traveler whose eyes carry a charm from the otherworld.",
    features: [
      { name: "Fey Gaze", level: 3, description: "When you hit a creature with a weapon attack, you can deal an extra 1d6 Psychic damage once per turn (1d8 at level 11)." },
      { name: "Glamour of the Road", level: 3, description: "You learn Charm Person, Disguise Self, and Faerie Fire; each is a Ranger spell for you that you always have prepared." },
      { name: "Beguiling Twist", level: 7, description: "When you or an ally within 30 feet is Charmed or Frightened, you can use your Reaction to end it and cause the source to make a Wisdom save or be Charmed by you until the end of your next turn." },
      { name: "Step of the Twilight", level: 11, description: "As a Bonus Action, you can teleport up to 30 feet to a space you can see. You can do this a number of times equal to your Proficiency Bonus per Long Rest." },
      { name: "Fey Emissary", level: 15, description: "Once per Long Rest, you can cast Mislead, Hypnotic Pattern, or Seeming without a slot; Wisdom is your spellcasting ability. When you hit with Fey Gaze, you can also force the target to make a Wisdom save or be Charmed for 1 minute." },
    ],
  },
  {
    classId: "ranger",
    name: "Mote Caller",
    description: "A swirling cloud of tiny spirits fights, fetches, and hovers at your side.",
    features: [
      { name: "Gathered Motes", level: 3, description: "You learn Mage Hand (it appears as a mote of light). You gain a swarm of spirit motes that surrounds you. Once per turn when you hit a creature, you can send the motes to deal 1d6 Piercing damage and push it 15 feet or teleport yourself 5 feet to an unoccupied space (your choice)." },
      { name: "Mote Lift", level: 3, description: "As a Bonus Action, you can lift yourself on the motes: you gain a Fly Speed of 10 feet for 1 minute (once per Short Rest, or spend a spell slot to use again)." },
      { name: "Mote Veil", level: 7, description: "The motes also form a shroud: attack rolls against you have Disadvantage if you did not make an attack this turn." },
      { name: "Mote Surge", level: 11, description: "The extra damage of your motes becomes 2d6. When you hit with the motes, creatures within 5 feet of the target take 1d6 Piercing damage." },
      { name: "Mote Storm", level: 15, description: "Once per Long Rest, the swarm becomes a storm: as an action, each creature in a 20-foot-radius sphere centered on a point within 60 feet takes 6d6 Piercing damage (Dexterity save for half) and is pushed 10 feet." },
    ],
  },
  {
    classId: "ranger",
    name: "Dragon Wrangler",
    description: "A young drake hatches at your side and grows into a fighter.",
    features: [
      { name: "Drake Hatchling", level: 3, description: "You gain a young drake (a Small Beast with Hit Points = 4 + Ranger level × 3, AC = 12 + your Proficiency Bonus, one bite attack with +Proficiency Bonus to hit dealing 1d6 + Proficiency Bonus Piercing). It obeys you as a Bonus Action. At level 7 it grows to Medium, and at 15 to Large." },
      { name: "Breath", level: 3, description: "As a Bonus Action, your drake can exhale a 15-foot cone (Dexterity save, DC 8 + Proficiency Bonus + Wisdom modifier) dealing 2d6 damage of a type tied to its bloodline (Fire, Cold, Acid, Lightning, or Poison, chosen when it hatches). Proficiency Bonus uses per Long Rest." },
      { name: "Rider's Bond", level: 7, description: "You and your drake share your senses at range 1 mile. When your drake reaches Medium, you can ride it, and while riding it you have your Speed and a Fly Speed of 30 feet." },
      { name: "Scale and Fang", level: 11, description: "Your drake has Resistance to its Breath's damage type, and its bite deals an extra 1d6 damage of that type. It can use your Bonus Action to Dash when carrying you." },
      { name: "Dragon Reborn", level: 15, description: "Your drake becomes a full dragon of Large size for 1 minute once per Long Rest: its Breath becomes a 30-foot cone dealing 6d6 damage, its bite damage doubles, and you can both attack in the same turn." },
    ],
  },
  {
    classId: "ranger",
    name: "Ambusher",
    description: "You hunt in the dark and strike first.",
    features: [
      { name: "Ambush Sense", level: 3, description: "You gain Darkvision 60 feet (or 120 feet if you already have it), and in darkness you become invisible to creatures that rely on Darkvision to see you." },
      { name: "Opening Burst", level: 3, description: "On the first turn of any combat, your Speed increases by 10 feet, you can make an extra attack as part of your Attack action, and if you hit with it, you deal an extra 1d8 damage." },
      { name: "Umbral Stealth", level: 7, description: "You have Advantage on Dexterity (Stealth) checks, and you can try to Hide when only lightly obscured by dim light or foliage." },
      { name: "Hunter's Veil", level: 11, description: "Once per Short Rest, when a creature hits you with a melee attack, you can become Invisible until the end of your next turn, and the attack misses instead if it was a first attack against you in the combat." },
      { name: "Deadly Surprise", level: 15, description: "When you hit a creature that has not acted yet this combat, you can force it to make a Constitution save (DC 8 + Proficiency Bonus + Dexterity modifier) or be Stunned until the end of its next turn. Once per Long Rest, when you hit with a ranged attack from hiding, you can double the damage dice." },
    ],
  },
  {
    classId: "ranger",
    name: "Strider",
    description: "A traveler between worlds who can step across a gap that is not a gap.",
    features: [
      { name: "Planar Eye", level: 3, description: "You learn Detect Magic, Detect Evil and Good, and Misty Step (Ranger spells that are always prepared). You also know when you are within 120 feet of a creature from another plane or a gateway (portal)." },
      { name: "Gate Step", level: 3, description: "As a Bonus Action, you can step through a short, quiet rift. You teleport up to 30 feet to a space you can see. Proficiency Bonus uses per Long Rest." },
      { name: "Ward of the Gaps", level: 7, description: "You gain Resistance to Force damage and cannot be moved against your will unless you choose it." },
      { name: "Planar Blow", level: 11, description: "When you hit with a weapon attack, you can add extra Force damage equal to 1d8 once per turn, and the target cannot Teleport until the end of your next turn." },
      { name: "Gate Master", level: 15, description: "Once per Long Rest, you can cast Gate (a portal to a plane you have visited) or Plane Shift (self only), using Wisdom as your spellcasting ability. You also gain proficiency in Wisdom saving throws." },
    ],
  },
  {
    classId: "ranger",
    name: "Monster Hunter",
    description: "Learn one monster until its best tricks stop working.",
    features: [
      { name: "Study the Prey", level: 3, description: "As a Bonus Action, you can study a creature you can see within 60 feet for 1 hour. You learn its resistances, immunities, and vulnerabilities, and you deal extra 1d6 Psychic damage with your first weapon hit on it each turn." },
      { name: "Hunter's Guard", level: 3, description: "You have Advantage on saving throws against the studied creature's spells and abilities." },
      { name: "Strip Away", level: 7, description: "When you hit the studied creature, it makes a Wisdom save (DC 8 + Proficiency Bonus + Wisdom modifier) or loses one of: a Resistance for 1 minute, or the ability to use its Legendary Resistance until the end of your next turn." },
      { name: "Hunter's Verdict", level: 11, description: "Once per Short Rest, when the studied creature uses a feature that would harm you or an ally, you can use your Reaction to counter it, making the feature fail." },
      { name: "Slayer", level: 15, description: "Once per Long Rest, when you hit the studied creature, you can declare Slaying Strike: it takes an extra 6d10 damage and cannot regain Hit Points for 1 minute." },
    ],
  },
  {
    classId: "rogue",
    name: "Mindblade",
    description: "Your thoughts make daggers: sharp, silent, and never in your pack.",
    features: [
      { name: "Psychic Blades", level: 3, description: "You can manifest a Psychic Blade as a free action in one hand (Simple melee weapon, 1d6, Finesse, Thrown 60 feet, deals Psychic damage). It vanishes when thrown or dropped, and it counts as a Rogue weapon for Sneak Attack. When you take the Attack action, you can make one extra attack with a second blade in your other hand." },
      { name: "Mind Dice", level: 3, description: "You have a pool of Mind Dice (d6, count = Proficiency Bonus + 1) that you regain on a Long Rest (1 on a Short Rest). When you hit with a Psychic Blade, you can spend a die to add it to the damage and make the target Charmed until the end of your next turn (Wisdom save)." },
      { name: "Psychic Veil", level: 9, description: "As a Magic action, spend 1 Mind Die: you become Invisible and your Psychic Blades are undetectable by magic for 1 hour (ends if you attack or cast a spell)." },
      { name: "Rend Mind", level: 13, description: "When you hit with a Psychic Blade and use a Mind Die, the target makes an Intelligence save or is Stunned until the end of your next turn. Once per Long Rest you can do this without spending a die." },
      { name: "Perfect Edge of Thought", level: 17, description: "Your Psychic Blades deal 1d8 damage. When you roll Initiative, you regain a Mind Die if you have none, and you may turn one Sneak Attack die into a Mind Die once per Short Rest." },
    ],
  },
  {
    classId: "rogue",
    name: "Interrogator",
    description: "You read people like open books.",
    features: [
      { name: "Reading Tells", level: 3, description: "You gain proficiency in Insight and Persuasion (or Expertise in one if you already have it). As a Bonus Action, you can read a creature within 30 feet for 1 round: you learn if it lies (Advantage on Insight vs its Deception), and you have Advantage on Sneak Attack against it." },
      { name: "Pressure Point", level: 3, description: "When you deal Sneak Attack damage, you can force the target to make a Wisdom save (DC 8 + Proficiency Bonus + Dexterity modifier). On a failure, it reveals one fact or loses its Reaction until the end of its next turn." },
      { name: "Skilled Prober", level: 9, description: "You have Advantage on Wisdom (Insight) checks to see through lies and on Charisma (Intimidation) checks when questioning a creature." },
      { name: "Unerring Eye", level: 13, description: "Once per turn when a creature within 30 feet is Charmed, Frightened, or Deceived, you know it. You can use your Reaction to impose Disadvantage on one saving throw it makes this turn." },
      { name: "Soul Seeing", level: 17, description: "You can use your action to look into a creature's mind: it must make a Wisdom save (DC 8 + Proficiency Bonus + Dexterity modifier), and on a failure you learn its current goals, fears, and one secret, and gain Advantage on Charisma checks against it for 1 hour. Once per Long Rest." },
    ],
  },
  {
    classId: "rogue",
    name: "Strategist",
    description: "You win fights with timing, not just a blade.",
    features: [
      { name: "Plan of Attack", level: 3, description: "You gain proficiency in History and one of Insight or Investigation. As a Bonus Action, mark a creature for your allies: for 1 round, the first ally to hit it before the start of your next turn deals extra damage equal to half your Sneak Attack dice." },
      { name: "Eye on the Field", level: 3, description: "As a Reaction, when an ally within 30 feet makes an attack roll, you can add 1d6 to it (1d8 at level 9, 1d10 at level 17). Uses equal to your Dexterity modifier per Long Rest." },
      { name: "Readied Plan", level: 9, description: "You can use a Bonus Action to give an ally within 30 feet a Reaction, which they can use immediately or hold until the end of your next turn." },
      { name: "Shape the Battle", level: 13, description: "Once per Short Rest, you can use your action to reposition up to Proficiency Bonus allies within 30 feet, moving each up to 10 feet without provoking Opportunity Attacks." },
      { name: "Master Plan", level: 17, description: "When you roll Initiative, you and each ally within 30 feet can add your Intelligence modifier to Initiative. Once per Long Rest, you can declare a Master Plan: for 1 minute, allies you choose within 30 feet have Advantage on one attack roll or saving throw per turn." },
    ],
  },
  {
    classId: "rogue",
    name: "Pathfinder",
    description: "A skirmisher who is rarely where the enemy swings.",
    features: [
      { name: "Skirmisher's Step", level: 3, description: "When an enemy ends its turn within 5 feet of you, you can use your Reaction to move up to half your Speed without provoking Opportunity Attacks." },
      { name: "Trailblazing", level: 3, description: "You gain proficiency in Survival and Nature (or Expertise in one if you already have it). You and up to Proficiency Bonus allies are not slowed by Difficult Terrain while traveling, and no one is surprised when you scout ahead." },
      { name: "Marksman's Sense", level: 9, description: "When you make a ranged attack, creatures within 5 feet of you do not impose Disadvantage, and you can use Sneak Attack with a ranged weapon even if an enemy is adjacent to you." },
      { name: "Fleet Escape", level: 13, description: "As a Bonus Action once per Short Rest, you can Disengage and Dash. If you end your turn out of any enemy's line of sight, you can Hide as part of the same Bonus Action." },
      { name: "Pathfinder's Mastery", level: 17, description: "Your Speed increases by 10 feet. When you roll Initiative, you can immediately move up to your Speed. Once per Long Rest, you can make one extra attack as a Bonus Action." },
    ],
  },
  {
    classId: "rogue",
    name: "Duelist",
    description: "Style, speed, and the swagger of someone who knows the exit.",
    features: [
      { name: "Panache", level: 3, description: "You gain proficiency in Performance (or Expertise in one). Add your Charisma modifier to your Initiative. You can attempt to Hide in dim light with a quick feint." },
      { name: "Fancy Footwork", level: 3, description: "When you make a melee attack against a creature, that creature cannot make Opportunity Attacks against you for the rest of the turn." },
      { name: "Flourish", level: 3, description: "When you make a melee attack against a creature with a Finesse weapon, you can use your Bonus Action to Feint: the creature makes a Wisdom save (DC 8 + Proficiency Bonus + Charisma modifier) or you gain Advantage on your next attack against it." },
      { name: "Parry and Riposte", level: 9, description: "When a creature misses you with a melee attack, you can use your Reaction to make an attack against it; if you hit, you deal your Sneak Attack damage dice even if you have used it this turn." },
      { name: "Rakish Audacity", level: 13, description: "You can add your Charisma modifier to your Sneak Attack damage if no other creature is within 5 feet of you or the target. Once per Short Rest, you can Hide as a Reaction when a creature misses you." },
      { name: "Master Duelist", level: 17, description: "Once per Short Rest, when you miss with an attack, you can reroll it. When you roll Initiative, you can choose a creature and gain Advantage on attack rolls against it until the end of your first turn." },
    ],
  },
  {
    classId: "bard",
    name: "College of Making",
    description: "Craft-bards who sing objects into being.",
    features: [
      { name: "Bonus Proficiencies and Maker's Tools", level: 3, description: "You gain proficiency with Smith's Tools and one other Artisan's Tool. You can use a Bardic Inspiration die as a Reaction to add it to a creature's Strength or Dexterity check made to craft, repair, or disarm something." },
      { name: "Sung Creation", level: 3, description: "As an action, you can spend a use of Bardic Inspiration to hum a simple nonmagical object into being (value up to 25 gp, weight up to 20 pounds, fits in a 5-foot cube). It lasts 1 hour; you can have a number of such objects equal to your Charisma modifier." },
      { name: "Chorus of Tools", level: 6, description: "You can use your action to animate up to Proficiency Bonus Tiny or Small objects you can see within 30 feet for 1 minute (Bonus Action to command). Each has AC 14, Hit Points equal to 3 × your Bard level, a bonus to hit equal to your Proficiency Bonus, and deals 1d6 + your Charisma modifier Bludgeoning damage." },
      { name: "Masterwork Refrain", level: 14, description: "When you finish a Short or Long Rest, you can choose a weapon or armor you can touch and bless it for 8 hours: weapon (+1 to attack and damage) or armor (+1 AC). You can do this for Proficiency Bonus items." },
    ],
  },
  {
    classId: "bard",
    name: "College of Silver Tongues",
    description: "Persuaders, diplomats, and demagogues.",
    features: [
      { name: "Honeyed Words", level: 3, description: "You gain proficiency in Persuasion and Deception (or Expertise in one). Add your Bardic Inspiration die to a Persuasion or Deception check a creature makes within 30 feet, and the check can't fail by more than the die." },
      { name: "Silver Edge", level: 3, description: "When you speak to a creature for at least 1 minute, you can use a Bardic Inspiration die: the target makes a Wisdom save or is Charmed by you for 1 hour (it knows it was charmed afterward). Once per Long Rest per creature." },
      { name: "Unraveling Argument", level: 6, description: "As a Reaction when a creature you can see makes an Insight check, you can roll your Bardic Inspiration die and subtract it from the result. As an action, you can speak to a hostile creature that understands you; it makes a Charisma save or can't attack until the end of its next turn." },
      { name: "Voice of Command", level: 14, description: "You can cast Suggestion or Dominate Person once per Long Rest without a slot. Creatures that fail the save against these cannot make further saves against the same effect from you for 24 hours." },
    ],
  },
  {
    classId: "bard",
    name: "College of the Glimmering Court",
    description: "Fey-touched revelers who glamour the world.",
    features: [
      { name: "Glamour", level: 3, description: "You learn Faerie Fire and Disguise Self (always prepared). As a Bonus Action, you can spend a use of Bardic Inspiration to put on a Glamour: for 10 minutes you shed dim light 10 feet, and creatures within 30 feet have Disadvantage on saves against being Charmed by you." },
      { name: "Court Cloak", level: 3, description: "You gain proficiency in Performance. You can cast Invisibility on yourself without a slot once per Long Rest." },
      { name: "Misleading Charm", level: 6, description: "As a Reaction when a creature targets you with an attack, you can force it to make a Wisdom save or target a different creature of your choice within 30 feet instead." },
      { name: "Majesty of the Court", level: 14, description: "As a Bonus Action, you can assume a regal glamour for 1 minute: you can cast Command as a Bonus Action once per turn, and creatures within 30 feet make Wisdom saves (your Spell DC) or must bow, becoming Charmed for 1 minute." },
    ],
  },
  {
    classId: "bard",
    name: "College of Blades and Banners",
    description: "Bards of the battlefield who carry standards.",
    features: [
      { name: "Martial Training", level: 3, description: "You gain proficiency with Medium armor, shields, and Martial weapons. You can use a weapon as a spellcasting focus." },
      { name: "Rallying Banner", level: 3, description: "You have a banner (any item). As a Bonus Action, plant or carry it: allies within 30 feet that can see it gain a +1 bonus to saving throws against being Frightened and can use your Bardic Inspiration as a Reaction without spending an action." },
      { name: "Battle Cry", level: 6, description: "You can attack twice when you take the Attack action. As part of your Bonus Action to give Bardic Inspiration, you can make one weapon attack." },
      { name: "Anthem of War", level: 14, description: "As an action, you launch a martial anthem for 1 minute (concentration). Allies within 30 feet that can hear it add your Charisma modifier to attack and damage rolls, and a hostile creature that starts its turn within 30 feet takes Psychic damage equal to your Proficiency Bonus." },
    ],
  },
  {
    classId: "bard",
    name: "College of Secrets",
    description: "Spies and archivists who hold what others would bury.",
    features: [
      { name: "Hidden Lore", level: 3, description: "You gain proficiency in Investigation and Insight. You learn two spells from any class's spell list (they count as Bard spells for you). Add your Bardic Inspiration die to an Intelligence check as a Reaction." },
      { name: "Whispered Dossier", level: 3, description: "When you succeed on an Intelligence (Investigation) check about a creature, you can spend a Bardic Inspiration die: you learn one thing from this list: an Ability Score, a Resistance, a Language, or one Saving Throw." },
      { name: "Secret Word", level: 6, description: "You can cast Detect Thoughts without a slot once per Long Rest. When a creature fails a Charisma or Wisdom save against your spell, you learn one thing the creature wants to hide." },
      { name: "Keeper of the Final Secret", level: 14, description: "You can use a Reaction to cast Counterspell or Dispel Magic, using Charisma. Once per Long Rest, you can force a creature that tries to lie to you within 30 feet to tell the truth in response to your next question for 1 minute (Charisma save)." },
    ],
  },
  {
    classId: "cleric",
    name: "Peace-keeper Domain",
    description: "Clerics who keep the peace with sword and sermon.",
    features: [
      { name: "Domain Spells", level: 3, description: "Always prepared: level 3: Sanctuary, Shield of Faith; level 5: Calm Emotions, Zone of Truth; level 7: Banishment, Freedom of Movement; level 9: Dominate Person, Hold Monster." },
      { name: "Bonus Proficiencies", level: 3, description: "Insight and Persuasion, plus Heavy armor." },
      { name: "Channel Divinity: Calming Light", level: 3, description: "As an action, each creature of your choice within 30 feet makes a Wisdom save or can't attack for 1 round unless attacked first." },
      { name: "Channel Divinity: Shared Burden", level: 3, description: "As a Reaction when a creature you can see takes damage, you can redirect half of the damage to yourself." },
      { name: "Peacemaker's Strike", level: 7, description: "When you hit with a weapon attack, you deal extra 1d8 Radiant damage; the target must succeed on a Wisdom save or have Disadvantage on attacks against your allies until the start of your next turn." },
      { name: "Aegis of Concord", level: 17, description: "Creatures of your choice within 30 feet have Resistance to damage from creatures that dealt damage this turn; once per Long Rest, you can end all violence in a 30-foot area for 1 minute (Wisdom save, hostile creatures are Charmed)." },
    ],
  },
  {
    classId: "cleric",
    name: "Gloaming Domain",
    description: "Twilight, dusk, and the cool dark.",
    features: [
      { name: "Domain Spells", level: 3, description: "Always prepared: level 3: Faerie Fire, Sleep; level 5: Darkness, Moonbeam; level 7: Greater Invisibility, Dimension Door; level 9: Dream, Modify Memory." },
      { name: "Eyes of Night", level: 3, description: "You gain Darkvision 60 feet (or +60 feet). You can share it with allies within 10 feet for 10 minutes per Long Rest." },
      { name: "Channel Divinity: Twilight Veil", level: 3, description: "As an action, you shed a 30-foot-radius veil of dim light for 10 minutes. You and allies within gain Resistance to Radiant damage and +2 to Dexterity (Stealth) checks." },
      { name: "Channel Divinity: Dusk's Hush", level: 3, description: "As an action, creatures of your choice within 30 feet make a Wisdom save or are Charmed (and Incapacitated while dazed) until the end of your next turn." },
      { name: "Gloaming Strike", level: 7, description: "Once per turn, when you hit with a weapon or cantrip, you deal an extra 1d8 Psychic damage and the target can't take Reactions until the start of its next turn." },
      { name: "Sunset's End", level: 17, description: "Once per Long Rest, you can plunge a 60-foot-radius area into twilight for 1 minute: hostile creatures have Disadvantage on attack rolls, and allies gain Temporary Hit Points equal to your Cleric level at the start of each of their turns." },
    ],
  },
  {
    classId: "cleric",
    name: "Creation Domain",
    description: "Builders, makers, and the mason's prayer.",
    features: [
      { name: "Domain Spells", level: 3, description: "Always prepared: level 3: Cure Wounds, Shield of Faith (you also learn the Mending cantrip); level 5: Aid, Lesser Restoration; level 7: Fabricate, Stone Shape; level 9: Creation, Wall of Stone." },
      { name: "Bonus Proficiencies", level: 3, description: "Smith's Tools, Mason's Tools, Heavy armor." },
      { name: "Channel Divinity: Hammer and Anvil", level: 3, description: "As an action, repair a construct or object within 30 feet (restores Hit Points equal to 3d8 + your Cleric level) and give it Resistance to nonmagical damage for 1 hour." },
      { name: "Channel Divinity: Divine Forge", level: 3, description: "As an action, create a nonmagical object up to 100 gp value and 20 pounds that lasts 1 hour (or until you use this again)." },
      { name: "Mason's Blessing", level: 7, description: "When you cast a spell that creates or reshapes an object, structure, or Wall, you can make it twice as large or last twice as long. Your weapons count as Bludgeoning or Slashing, your choice, and deal an extra 1d8 Force damage to constructs and objects." },
      { name: "Architect of Worlds", level: 17, description: "You can cast Fabricate and Creation once each per Long Rest without a slot. As an action, you can rebuild a structure of up to a 20-foot cube over 1 minute." },
    ],
  },
  {
    classId: "cleric",
    name: "Gravewatch Domain",
    description: "Guardians of the dead who keep rest sacred.",
    features: [
      { name: "Domain Spells", level: 3, description: "Always prepared: level 3: Detect Evil and Good, Protection from Evil and Good; level 5: Gentle Repose, Ray of Enfeeblement; level 7: Death Ward, Banishment; level 9: Raise Dead, Dispel Evil and Good." },
      { name: "Bonus Proficiencies", level: 3, description: "Religion, Medicine, and Heavy armor." },
      { name: "Channel Divinity: Hallow Rest", level: 3, description: "As an action, each undead within 30 feet makes a Wisdom save or is Turned for 1 minute. An undead with 1 Hit Point or fewer is destroyed." },
      { name: "Channel Divinity: Grave Aegis", level: 3, description: "As a Bonus Action, you and allies within 10 feet gain Temporary Hit Points equal to 1d8 + your Cleric level and Resistance to Necrotic damage for 1 minute." },
      { name: "Watchman's Strike", level: 7, description: "Once per turn, when you hit an undead or Fiend, it takes an extra 1d8 Radiant damage. When you hit any creature, that creature can't regain Hit Points until the start of your next turn." },
      { name: "Sentinel of the Grave", level: 17, description: "You and creatures of your choice within 30 feet have Immunity to Necrotic damage and the Frightened condition. If a creature within 30 feet drops to 0 Hit Points, you can use your Reaction to restore 1 Hit Point to them (once per Long Rest)." },
    ],
  },
  {
    classId: "cleric",
    name: "Law Domain",
    description: "Courts, oaths, and the weight of a verdict.",
    features: [
      { name: "Domain Spells", level: 3, description: "Always prepared: level 3: Command, Compelled Duel; level 5: Zone of Truth, Hold Person; level 7: Banishment, Guardian of Faith; level 9: Dominate Person, Geas." },
      { name: "Bonus Proficiencies", level: 3, description: "Insight, History, Heavy armor." },
      { name: "Channel Divinity: Declare Verdict", level: 3, description: "As a Bonus Action, choose a creature within 30 feet; it makes a Wisdom save or must truthfully answer one question you ask, then is bound to a Sentence: it cannot willingly use Reactions against you for 1 minute." },
      { name: "Channel Divinity: Sanction", level: 3, description: "As a Reaction when a creature you can see within 60 feet breaks an oath or promise sworn to you or an ally, you can force it to take Psychic damage equal to 2d10 + your Cleric level (Wisdom save for half)." },
      { name: "Gavel's Strike", level: 7, description: "Once per turn, when you hit with a weapon, you deal an extra 1d8 Radiant damage, and the creature can't move more than 10 feet away from you until the end of its next turn if it fails a Strength save." },
      { name: "Judge of All", level: 17, description: "Once per Long Rest, as an action, you can pass final judgment on one creature you can see: it makes a Wisdom save; on a failure, it is Paralyzed for 1 minute (repeat save at the end of each of its turns). If it is evil, it takes 8d8 Radiant damage instead." },
    ],
  },
  {
    classId: "druid",
    name: "Circle of the Mold",
    description: "Fungal wisdom of rot, spores, and the quiet underfloor of the world.",
    features: [
      { name: "Circle Spells", level: 3, description: "Always prepared: level 3: Entangle, Ray of Sickness; level 5: Stinking Cloud, Lesser Restoration; level 7: Blight, Giant Insect; level 9: Cloudkill, Insect Plague." },
      { name: "Spore Cloud", level: 3, description: "As a Bonus Action when you use Wild Shape, you can spend a use to also exude a 10-foot spore cloud for 1 minute: creatures that start their turn within make a Constitution save or take Poison damage equal to your Wisdom modifier + Proficiency Bonus." },
      { name: "Mycelial Network", level: 3, description: "You can speak with plants and fungi. Once per Long Rest, you can transmit a message to a number of creatures equal to your Wisdom modifier through mycelium within 1 mile." },
      { name: "Rot Wisdom", level: 6, description: "You can use Wild Shape to take the form of fungal Beasts or Plants (CR as normal). Your spore cloud now also grants allies in it Temporary Hit Points equal to your Druid level at the start of your turn." },
      { name: "Rapid Rot", level: 10, description: "As an action, you can spend a Wild Shape use to infect a creature within 30 feet: it makes a Constitution save or takes 4d8 Necrotic damage and is Poisoned for 1 minute." },
      { name: "Grand Mycelium", level: 14, description: "You can cast Plant Growth and Awaken without a slot once each per Long Rest. Your Spore Cloud grows to 20 feet." },
    ],
  },
  {
    classId: "druid",
    name: "Circle of Constellations",
    description: "Star-priests who draw on the shape of the night sky.",
    features: [
      { name: "Circle Spells", level: 3, description: "Always prepared: level 3: Guiding Bolt, Moonbeam; level 5: Daylight, Clairvoyance; level 7: Divination, Freedom of Movement; level 9: Commune with Nature, Telekinesis." },
      { name: "Star Map", level: 3, description: "You gain a star map item that serves as a focus. You learn Guidance and Produce Flame. As a Bonus Action, you can cause a constellation to appear in an Archer, Chalice, or Dragon form, lasting 10 minutes (a use of Wild Shape): Archer (a ranged spell attack for 1d8 + Wisdom modifier Radiant damage as a Bonus Action), Chalice (when you cast a healing spell, you or a creature within 30 feet regains 1d8 + Wisdom modifier Hit Points), or Dragon (you treat d20 results of 9 or lower as 10 on Intelligence and Wisdom checks)." },
      { name: "Cosmic Omen", level: 6, description: "After a Long Rest, roll a die: odd (Weal) or even (Woe). A number of times equal to your Proficiency Bonus, as a Reaction you can add 1d6 to (Weal) or subtract 1d6 from (Woe) a creature's d20 roll within 30 feet." },
      { name: "Twinkling Constellations", level: 10, description: "The Archer's damage is 2d8; you can cast Guiding Bolt without a slot once per Short Rest. You can change your constellation at the start of each of your turns." },
      { name: "Full of Stars", level: 14, description: "While your constellation is active, you have Resistance to Bludgeoning, Piercing, and Slashing damage." },
    ],
  },
  {
    classId: "druid",
    name: "Circle of the Ember",
    description: "Hearth and wildfire, kindled in the same hand.",
    features: [
      { name: "Circle Spells", level: 3, description: "Always prepared: level 3: Burning Hands, Heat Metal; level 5: Flame Blade, Fireball; level 7: Wall of Fire, Fire Shield; level 9: Flame Strike, Commune with Nature." },
      { name: "Ember Soul", level: 3, description: "You learn Produce Flame and Control Flames. You gain Resistance to Fire damage. As a Bonus Action, spend a use of Wild Shape to ignite your hands for 1 minute: unarmed strikes and your weapons deal an extra 1d6 Fire damage." },
      { name: "Hearthkeeper", level: 3, description: "As an action, you can restore Hit Points to up to Proficiency Bonus creatures within 30 feet equal to 1d8 + your Wisdom modifier + your Druid level (this uses a Wild Shape)." },
      { name: "Cinder Form", level: 6, description: "Your Wild Shape can be an Elemental Fire form (with Fire immunity and a 5-foot Fire aura dealing 1d6 per turn to creatures that start their turn within)." },
      { name: "Flare Burst", level: 10, description: "When you reduce a creature to 0 Hit Points, you can unleash a flash: each creature within 10 feet takes Fire damage equal to your Druid level (Dexterity save for half)." },
      { name: "Phoenix Rebirth", level: 14, description: "Once per Long Rest, when you drop to 0 Hit Points, you burst into flame and rise with Hit Points equal to half your maximum. Creatures within 10 feet take 4d10 Fire damage (Dexterity save for half)." },
    ],
  },
  {
    classId: "druid",
    name: "Dreamwalker",
    description: "Druids who walk the border between sleep and waking.",
    features: [
      { name: "Circle Spells", level: 3, description: "Always prepared: level 3: Sleep, Silent Image; level 5: Hypnotic Pattern, Clairvoyance; level 7: Greater Invisibility, Hallucinatory Terrain; level 9: Dream, Mislead." },
      { name: "Dream Step", level: 3, description: "As a Bonus Action, you can spend a use of Wild Shape to step through a dream: you teleport up to 30 feet to a space you can see and are Invisible until the end of your next turn." },
      { name: "Lull", level: 3, description: "As an action, you can force a creature within 30 feet to make a Wisdom save or become Drowsy for 1 round (Disadvantage on attacks and ability checks)." },
      { name: "Shared Dream", level: 6, description: "During a Long Rest, you can share a dream with up to Proficiency Bonus creatures. They gain Advantage on their next Wisdom saving throw during the next day, and you can send them a message." },
      { name: "Dreamwalker's Veil", level: 10, description: "You can enter a creature's dreams to talk (as the Dream spell, without a slot) once per Long Rest. You ignore Difficult Terrain and can't be Charmed while you are Invisible." },
      { name: "Nightmare Bloom", level: 14, description: "Once per Long Rest, as an action, creatures of your choice in a 30-foot-radius sphere make a Wisdom save or take 8d8 Psychic damage, are Frightened, and fall asleep if reduced below half Hit Points. Your allies in the area regain 4d8 Hit Points." },
    ],
  },
  {
    classId: "druid",
    name: "Circle of the Herd",
    description: "Druids who move with the pack, flock, or stampede.",
    features: [
      { name: "Circle Spells", level: 3, description: "Always prepared: level 3: Animal Friendship, Speak with Animals; level 5: Conjure Animals, Haste; level 7: Giant Insect, Polymorph; level 9: Awaken, Insect Plague." },
      { name: "Herd Bond", level: 3, description: "You can speak with animals at will, and as a Bonus Action you can send a Beast within 60 feet its Reaction to move 10 feet toward you or away. You gain a herd of up to Proficiency Bonus Beasts (each CR 1/4 or less) that obey you as long as you travel with them." },
      { name: "Stampede", level: 3, description: "As an action, spend a Wild Shape use to command your herd: creatures in a 20-foot line make a Dexterity save or take 2d8 Bludgeoning damage and are knocked Prone." },
      { name: "Strength of Many", level: 6, description: "While at least 3 allied creatures are within 10 feet of you, you have Advantage on saving throws and add +1 to your AC." },
      { name: "Herd Mind", level: 10, description: "As a Bonus Action, you can see through the senses of one of your herd animals; you can use a Reaction to swap places with a herd animal within 30 feet." },
      { name: "The Great Migration", level: 14, description: "Once per Long Rest, you and your allies within 60 feet can move up to double their Speed as a Bonus Action without provoking Opportunity Attacks; you can also summon a stampede of 3d4 Beasts (CR 1/2 or less) that fight for 1 minute." },
    ],
  },
  {
    classId: "sorcerer",
    name: "Mind Warp",
    description: "Psionic sorcery that tilts a mind from the inside.",
    features: [
      { name: "Psionic Spells", level: 3, description: "Always prepared: level 3: Dissonant Whispers, Mind Sliver; level 5: Detect Thoughts, Hold Person; level 7: Confusion, Fear; level 9: Mislead, Modify Memory." },
      { name: "Psi Link", level: 3, description: "You can use a Sorcery Point to speak telepathically to a creature within 120 feet for 1 hour." },
      { name: "Mind Warp", level: 3, description: "When you cast an Enchantment spell, you can spend 1 Sorcery Point to force the target to make an Intelligence save in addition to its other saves; on a failure, it is Stunned until the end of your next turn." },
      { name: "Psionic Shield", level: 6, description: "As a Reaction, spend 2 Sorcery Points to gain Resistance to Psychic damage and Advantage on saves against being Charmed or Frightened for 1 minute." },
      { name: "Rewriting Thought", level: 14, description: "You can use a Reaction to cause a creature that fails a save against your Enchantment spell to forget the last 6 seconds." },
      { name: "Mindstorm", level: 18, description: "Once per Long Rest, as an action, each creature of your choice within 30 feet makes an Intelligence save or takes 12d6 Psychic damage and is Stunned for 1 round (half damage on success, not Stunned)." },
    ],
  },
  {
    classId: "sorcerer",
    name: "Gears of Time",
    description: "Order, entropy, and the ticking inside every spell.",
    features: [
      { name: "Gear Spells", level: 3, description: "Always prepared: level 3: Alarm, Shield; level 5: Haste, Slow; level 7: Banishment, Freedom of Movement; level 9: Hold Monster, Wall of Force." },
      { name: "Tick", level: 3, description: "When you cast a spell with a duration of 1 minute or longer, you can spend 1 Sorcery Point to extend it by 1 minute without requiring concentration for that extra minute." },
      { name: "Temporal Nudge", level: 3, description: "As a Reaction, spend 1 Sorcery Point to give a creature within 30 feet +1d4 on an attack roll, saving throw, or ability check, or -1d4 to a creature's roll." },
      { name: "Stretch Moment", level: 6, description: "As a Bonus Action, spend 2 Sorcery Points to give yourself an extra Bonus Action this turn." },
      { name: "Rewind", level: 14, description: "Once per Long Rest, as a Reaction after a creature within 30 feet takes damage or fails a save, you can rewind: the roll is cast again, taking the new result." },
      { name: "Time Stop", level: 18, description: "You can cast Time Stop once per Long Rest without a slot; after it ends, you gain one extra turn." },
    ],
  },
  {
    classId: "sorcerer",
    name: "Radiance",
    description: "Sunfire and clean light in a sorcerer's veins.",
    features: [
      { name: "Radiant Spells", level: 3, description: "Always prepared: level 3: Guiding Bolt, Burning Hands; level 5: Scorching Ray, Daylight; level 7: Fire Shield, Wall of Fire; level 9: Flame Strike, Dawn." },
      { name: "Sunblood", level: 3, description: "You have Resistance to Radiant damage. When you cast a spell that deals Fire or Radiant damage, you can spend 1 Sorcery Point to add your Charisma modifier to one damage roll against one creature." },
      { name: "Dawn's Gift", level: 3, description: "As an action, spend 1 Sorcery Point to cast Light or Sacred Flame, creating a flash that heals allies within 10 feet for 1d6 + Proficiency Bonus Hit Points." },
      { name: "Solar Flare", level: 6, description: "As a Reaction when a creature hits you, you can spend 2 Sorcery Points to blind it (Constitution save) and deal your sorcerer level in Radiant damage." },
      { name: "Corona", level: 14, description: "As a Bonus Action, you glow for 1 minute: you shed bright light 30 feet, and enemies within 30 feet make Constitution saves at the start of their turns or take Radiant damage equal to your Charisma modifier." },
      { name: "Sun Avatar", level: 18, description: "Once per Long Rest, you become a sun for 1 minute: you gain a Fly Speed of 30 feet, your spells deal an extra 2d8 Radiant damage, and you can cast Sunbeam as a Bonus Action without expending a slot." },
    ],
  },
  {
    classId: "sorcerer",
    name: "Dark Sorcerer",
    description: "Power from the places light doesn't reach.",
    features: [
      { name: "Shadow Spells", level: 3, description: "Always prepared: level 3: Bane, Inflict Wounds; level 5: Darkness, Blindness/Deafness; level 7: Blight, Greater Invisibility; level 9: Cone of Cold, Dominate Person." },
      { name: "Shadow Heart", level: 3, description: "You have Darkvision 120 feet. In dim light or darkness, you have Advantage on Dexterity (Stealth) checks and your spells deal an extra 1d6 Necrotic damage once per turn." },
      { name: "Umbral Step", level: 3, description: "As a Bonus Action, spend 1 Sorcery Point to teleport up to 30 feet between areas of dim light or darkness." },
      { name: "Dark Hunger", level: 6, description: "When you reduce a creature to 0 Hit Points with a spell, you gain Temporary Hit Points equal to your sorcerer level." },
      { name: "Pall", level: 14, description: "As an action, spend 3 Sorcery Points to create a 30-foot-radius sphere of magical darkness for 1 minute. You can see through it; creatures that start their turn in it take 3d6 Necrotic damage (Constitution save for half)." },
      { name: "Eclipse", level: 18, description: "Once per Long Rest, you can cast Darkness at the highest level, and all spells you cast while it lasts deal maximum damage." },
    ],
  },
  {
    classId: "sorcerer",
    name: "Sorcerer of the Gale",
    description: "Storm in the bloodline: wind, thunder, and the lightning's path.",
    features: [
      { name: "Gale Spells", level: 3, description: "Always prepared: level 3: Thunderwave, Fog Cloud; level 5: Gust of Wind, Lightning Bolt; level 7: Ice Storm, Fly; level 9: Cone of Cold, Wall of Force." },
      { name: "Skyborn", level: 3, description: "You can speak Primordial, and you gain Resistance to Lightning and Thunder damage. Your jump distance doubles. When you cast a spell that deals Lightning or Thunder damage, you can push creatures 5 feet back." },
      { name: "Windwalker", level: 3, description: "As a Bonus Action, spend 1 Sorcery Point to gain a Fly Speed of 30 feet until the end of your turn." },
      { name: "Gale Surge", level: 6, description: "As a Reaction when a creature hits you with a melee attack, you can spend 2 Sorcery Points to blast it back: Strength save or be pushed 15 feet and fall Prone." },
      { name: "Storm Heart", level: 14, description: "When you cast a Lightning or Thunder spell, you can spend 1 Sorcery Point to maximize one damage die. You can cast Call Lightning once per Long Rest without a slot." },
      { name: "Tempest Incarnate", level: 18, description: "Once per Long Rest, you become a storm for 1 minute: Fly Speed 60 feet, immune to Lightning and Thunder, and you can cast Lightning Bolt as a Bonus Action once per turn without a slot." },
    ],
  },
  {
    classId: "warlock",
    name: "The Drowned",
    description: "A patron of tides, wrecks, and the weight of deep water.",
    features: [
      { name: "Expanded Spells", level: 3, description: "Always prepared: level 3: Fog Cloud, Create or Destroy Water; level 5: Darkness, Water Breathing; level 7: Control Water, Freedom of Movement; level 9: Cone of Cold, Hold Monster." },
      { name: "Tidebound", level: 3, description: "You can breathe water, you have a Swim Speed equal to your Speed, and you have Resistance to Cold damage. Your Eldritch Blast can be a wave: creatures hit are also pushed 5 feet." },
      { name: "Salt in the Veins", level: 3, description: "As a Bonus Action, you can ooze brine: creatures within 5 feet of you at the start of your turn take Necrotic damage equal to your Charisma modifier; you can spend a Pact slot to double it for 1 minute." },
      { name: "Drown the Air", level: 6, description: "As an action, you can force a creature within 60 feet to make a Constitution save or begin to drown: it can't speak and takes 2d8 Necrotic damage at the start of each of its turns (Constitution save at the end of each turn to end it)." },
      { name: "Undertow", level: 10, description: "As a Reaction, when a creature moves within 30 feet, you can reduce its Speed to 0 until the start of your next turn (Strength save)." },
      { name: "Abyssal Return", level: 14, description: "Once per Long Rest, you can sink into the water for 1 minute: you can't be targeted by anything not in the water, and you teleport 60 feet between bodies of water within sight." },
    ],
  },
  {
    classId: "warlock",
    name: "The Djinn",
    description: "A patron of wind, flame, and wishes, bargain-bound.",
    features: [
      { name: "Expanded Spells", level: 3, description: "Always prepared: level 3: Thunderwave, Burning Hands; level 5: Gust of Wind, Scorching Ray; level 7: Fire Shield, Greater Invisibility; level 9: Cone of Cold, Wall of Force." },
      { name: "Elemental Bargain", level: 3, description: "Choose Air, Earth, Fire, or Water at the end of each Long Rest. You gain Resistance to the matching element's damage (Lightning/Thunder, Bludgeoning, Fire, Cold), and your Eldritch Blast deals that damage type instead of Force." },
      { name: "Genie's Vessel", level: 3, description: "You have a trinket (a lamp, bottle, or bangle) that holds your patron's essence. While you carry it, you can use a Bonus Action to be gripped by the patron, gaining Temporary Hit Points equal to your Warlock level + Charisma modifier (Proficiency Bonus uses per Long Rest)." },
      { name: "Limited Wish", level: 6, description: "Once per Long Rest, as an action, you can work a small miracle, choosing one of: a Fly Speed of 30 feet for 10 minutes, a 15-foot-cone blast dealing 4d8 elemental damage (Dexterity save), or a ward granting you and allies within 10 feet Resistance for 1 minute." },
      { name: "Elemental Gift", level: 10, description: "You gain Immunity to the damage of your chosen element and can swap your chosen element as a Bonus Action once per Short Rest." },
      { name: "Grant a Wish", level: 14, description: "Once per Long Rest, you can cast any one spell of 5th level or lower from the SRD spell list, without a slot, using Charisma. After casting it, you take Psychic damage equal to 1d10 per level of the spell (this damage can't be reduced)." },
    ],
  },
  {
    classId: "warlock",
    name: "The Starborn",
    description: "A patron that is a star or something wearing one.",
    features: [
      { name: "Expanded Spells", level: 3, description: "Always prepared: level 3: Guiding Bolt, Sleep; level 5: Moonbeam, Hold Person; level 7: Fire Shield, Greater Invisibility; level 9: Dream, Telekinesis." },
      { name: "Starlit Eye", level: 3, description: "You gain Darkvision 120 feet. As a Reaction, when a creature within 30 feet makes an attack roll, you can force it to roll with Disadvantage; you can do this once per Short Rest." },
      { name: "Stellar Brand", level: 3, description: "When you hit with Eldritch Blast, you can mark the target: allies deal extra Radiant damage equal to your Charisma modifier on their first hit against it each round." },
      { name: "Constellation Step", level: 6, description: "As a Bonus Action, you can teleport up to 30 feet to a space you can see. You can do this a number of times equal to your Proficiency Bonus per Long Rest." },
      { name: "Voidlight Armor", level: 10, description: "You gain Resistance to Cold, Radiant, and Necrotic damage, and your AC cannot be lower than 13 + your Dexterity modifier." },
      { name: "Supernova", level: 14, description: "Once per Long Rest, as an action, you detonate: each creature within 30 feet takes 8d8 Radiant damage (Constitution save for half) and is Blinded for 1 minute on a failed save. You drop to half Hit Points if you are above it." },
    ],
  },
  {
    classId: "warlock",
    name: "The Bladebound",
    description: "A patron who is a sentient weapon.",
    features: [
      { name: "Expanded Spells", level: 3, description: "Always prepared: level 3: Shield, Searing Smite; level 5: Branding Smite, Blur; level 7: Blink, Elemental Weapon; level 9: Banishing Smite, Cone of Cold." },
      { name: "Pact Edge", level: 3, description: "You can bind a weapon as your Pact Weapon (Bonus Action); you are proficient with it, can use Charisma for attack and damage, and it counts as a spellcasting focus. You can attack twice with it when you take the Attack action at level 5." },
      { name: "Whispering Blade", level: 3, description: "The blade speaks to you. As a Reaction, it grants you +2 AC against one attack (Proficiency Bonus uses per Long Rest), and once per turn when you hit with it you deal extra 1d6 Force damage." },
      { name: "Bladebound Warding", level: 6, description: "When you hit a creature with your Pact Weapon, you can spend a Pact slot to cast a Smite spell as a Bonus Action. You also have Resistance to damage from nonmagical weapons." },
      { name: "Duelist's Recall", level: 10, description: "Your Pact Weapon can return to your hand as a free action when within 60 feet; it deals extra 2d6 Force damage when thrown." },
      { name: "Blade Unchained", level: 14, description: "Once per Long Rest, you can unleash the blade's will: for 1 minute, your weapon attacks deal an extra 2d6 damage, you make three attacks with the Attack action, and you cannot be Frightened or Charmed." },
    ],
  },
  {
    classId: "wizard",
    name: "Order of the Living Book",
    description: "Wizards whose spellbooks are alive, hungry, and loyal.",
    features: [
      { name: "Living Spellbook", level: 3, description: "Your spellbook gains a mind. It can speak to you, store Hit Points equal to your Wizard level, and carry out one command per round (Bonus Action) from this list: Slam (1d8 Bludgeoning to a creature within 5 feet of the book), Fetch (retrieve a small object), or Open Page (cast a cantrip it holds, using your spell slot, as a free action)." },
      { name: "Learned Marginalia", level: 3, description: "After a Short Rest, you can copy up to Proficiency Bonus spell levels of spells onto a temporary page; you can cast them until your next Long Rest." },
      { name: "Angry Pages", level: 6, description: "As a Bonus Action, your book hurls a flurry of pages: a 15-foot cone, Dexterity save, 3d6 Slashing damage (half on success). Proficiency Bonus uses per Long Rest." },
      { name: "Binding Chapter", level: 10, description: "When you cast an Abjuration or Conjuration spell, you can have your book imbue it: choose one creature affected; it makes a Wisdom save or is Charmed by you for 1 minute." },
      { name: "Final Appendix", level: 14, description: "Once per Long Rest, you can open the Appendix, a hidden chapter: for 1 minute, you can cast any spell of 5th level or lower from your spellbook without a slot (maximum 3 spells), using a Bonus Action to cast." },
    ],
  },
  {
    classId: "wizard",
    name: "School of Battle",
    description: "A wizard trained in the art of warfare.",
    features: [
      { name: "Battle Training", level: 3, description: "You gain proficiency with Martial weapons and Medium armor. You can use a weapon as a spellcasting focus." },
      { name: "Arcane Edge", level: 3, description: "When you hit with a weapon attack, you can use a spell slot to deal extra Force damage equal to 2d6 + 1d6 per slot level above 1st (maximum 5d6)." },
      { name: "Battle Casting", level: 6, description: "When you cast a spell that targets only one creature, you can make one weapon attack as a Bonus Action. You can cast a spell with a Somatic component while wielding a weapon in both hands." },
      { name: "Spell Shield", level: 10, description: "As a Reaction when you or an ally within 5 feet is targeted by a spell or attack, you can use a spell slot to grant a bonus to AC or saving throws equal to the slot's level (minimum +2)." },
      { name: "Warcaster Mastery", level: 14, description: "You can attack twice when you take the Attack action, and when you cast a cantrip as part of your action, you can make one weapon attack as a Bonus Action." },
    ],
  },
  {
    classId: "wizard",
    name: "Steelcaster",
    description: "Magic forged into armor, shield, and blade.",
    features: [
      { name: "Smith-Mage's Craft", level: 3, description: "You gain proficiency with Smith's Tools and Light and Medium armor. You can infuse a weapon or armor over a Short Rest, making it magical for 8 hours: weapons deal +1 damage, armor gives +1 AC. You can have Proficiency Bonus infusions at once." },
      { name: "Steelform", level: 3, description: "As a Bonus Action, you can turn your skin to a layer of tempered steel for 1 minute: you gain +2 AC (no armor required) and Resistance to Slashing damage. Proficiency Bonus uses per Long Rest." },
      { name: "Spellforged", level: 6, description: "When you cast a spell that deals damage, you can channel the energy into a held weapon, giving it a damage bonus equal to your Intelligence modifier for the rest of the turn." },
      { name: "Living Steel", level: 10, description: "Once per Short Rest, you can spend your Bonus Action to regain Hit Points equal to 2d10 + your Wizard level." },
      { name: "Master Smith", level: 14, description: "You can cast Fabricate and Heat Metal without slots once per Long Rest. Your infused items are Rare; they have an additional +1 bonus." },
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
