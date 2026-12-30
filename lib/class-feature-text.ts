/**
 * lib/class-feature-text.ts
 *
 * Plain-language summaries of the SRD 5.2.1 class features (CC-BY-4.0), written in our own words, keyed by feature
 * name. A few names are shared by several classes with different effects; those are keyed "classId:Name" and win
 * over the plain name. Used by level-up so the sheet shows what each new feature does.
 */

export const CLASS_FEATURE_TEXT: Record<string, string> = {
  /* ---------------------------- Shared ---------------------------- */
  "Spellcasting": "You cast spells with your class's magic using spell slots. Your spell save DC and spell attack bonus are on your sheet; you learn or prepare more and higher-level spells as you level.",
  "Extra Attack": "When you take the Attack action on your turn, you can attack twice instead of once.",
  "Expertise": "Choose skills you are already proficient in; your Proficiency Bonus is doubled for ability checks with them.",
  "Weapon Mastery": "You can use the mastery property of the weapon kinds you have mastered (such as Vex, Sap or Push). After a Long Rest you can change one of your choices.",
  "Evasion": "When a Dexterity saving throw would let you take half damage on a success, you take none on a success and only half on a failure. You cannot use it while Incapacitated.",

  /* ---------------------------- Barbarian ---------------------------- */
  "Rage": "As a bonus action, rage (not in Heavy armor). While raging you have advantage on Strength checks and saves, add Rage Damage to Strength attacks and have resistance to Bludgeoning, Piercing and Slashing damage. You cannot cast spells or concentrate. It lasts 10 minutes and ends early if you have not attacked or been hurt since your last turn. Uses and damage grow with level; you regain one use on a Short Rest and all on a Long Rest.",
  "Unarmored Defense": "While you wear no armor, your Armor Class is 10 + your Dexterity modifier + your Constitution modifier. You may use a Shield.",
  "Danger Sense": "You have advantage on Dexterity saving throws against effects you can see, as long as you are not Incapacitated.",
  "Reckless Attack": "When you make your first attack on your turn, you can attack recklessly: you have advantage on Strength attack rolls this turn, but attack rolls against you have advantage until your next turn.",
  "Primal Knowledge": "Gain proficiency in another Barbarian skill. While raging you can also use Strength for Acrobatics, Intimidation, Perception, Stealth and Survival checks.",
  "Fast Movement": "Your Speed increases by 10 feet while you are not wearing Heavy armor.",
  "Feral Instinct": "You have advantage on Initiative rolls.",
  "Instinctive Pounce": "When you activate Rage, you can move up to half your Speed as part of the same bonus action.",
  "Brutal Strike": "If you use Reckless Attack, you can forgo advantage on one Strength attack: if it hits, it deals 1d10 extra damage and you apply a Brutal Strike effect (Forceful Blow pushes the target 15 feet; Hamstring Blow lowers its Speed by 15 feet).",
  "Relentless Rage": "If you drop to 0 Hit Points while raging and do not die outright, you can make a DC 10 Constitution save to drop to a number of Hit Points equal to twice your Barbarian level instead. The DC rises by 5 each time you use it again until a Short or Long Rest.",
  "Improved Brutal Strike": "Your Brutal Strike gets stronger: more effects to choose from (Staggering Blow, Sundering Blow), and at level 17 the extra damage rises to 2d10 and you can apply two effects.",
  "Persistent Rage": "When you roll Initiative, you regain all expended Rage uses (once per Long Rest). Your Rage no longer ends early just because you did not attack or take damage.",
  "Indomitable Might": "If your total for a Strength check or Strength save is lower than your Strength score, you can use your Strength score instead.",
  "Primal Champion": "Your Strength and Constitution scores each increase by 4, to a maximum of 25.",

  /* ---------------------------- Bard ---------------------------- */
  "Bardic Inspiration": "As a bonus action, give a creature within 60 feet a Bardic Inspiration die (a d6 at first). Within an hour, it can add the die to a failed d20 Test. You have uses equal to your Charisma modifier (minimum 1) and regain them on a Long Rest. The die grows at higher levels.",
  "Jack of All Trades": "You add half your Proficiency Bonus (rounded down) to any ability check that does not already include your Proficiency Bonus.",
  "Font of Inspiration": "You regain all your Bardic Inspiration uses on a Short or Long Rest, and you can spend a spell slot to regain one use.",
  "Countercharm": "As a reaction, when you or a creature within 30 feet fails a save against being Charmed or Frightened, you can let it reroll the save with advantage.",
  "Magical Secrets": "You can prepare spells from the Bard, Cleric, Druid and Wizard spell lists. Each time you gain a Bard level you may swap one prepared spell for another.",
  "Superior Inspiration": "When you roll Initiative, you regain Bardic Inspiration uses until you have two.",
  "Words of Creation": "You always have Power Word Heal and Power Word Kill prepared. When you cast either one, you can target a second creature within 10 feet of the first.",

  /* ---------------------------- Cleric ---------------------------- */
  "Divine Order": "Choose a role. Protector: proficiency with Martial weapons and Heavy armor training. Thaumaturge: one extra cantrip, and a bonus to Arcana and Religion checks equal to your Wisdom modifier.",
  "Channel Divinity": "You channel divine energy, with 2 uses at first, regained on a Short Rest (one) or Long Rest (all). Divine Spark heals or harms a creature within 30 feet; Turn Undead forces undead within 30 feet to make a Wisdom save or be Frightened and Incapacitated. Your subclass adds more options.",
  "Sear Undead": "When you use Turn Undead, you can roll Wisdom-modifier d8s of Radiant damage (minimum 1) against each undead that fails the save.",
  "Blessed Strikes": "Once per turn, when you hit with a weapon or a cantrip, you can deal an extra 1d8 Divine Strike damage (Necrotic or Radiant).",
  "Divine Intervention": "As a Magic action, cast any Cleric spell of level 5 or lower without a slot or Material components. You cannot use it again until you finish a Long Rest.",
  "Improved Blessed Strikes": "Your Divine Strike damage from Blessed Strikes rises from 1d8 to 2d8.",
  "Greater Divine Intervention": "When you use Divine Intervention, you can choose Wish. After you cast Wish this way, you cannot use Divine Intervention again for 2d4 Long Rests.",

  /* ---------------------------- Druid ---------------------------- */
  "Druidic": "You know the secret Druidic language and always have Speak with Animals prepared. You can hide messages in it that only fellow speakers can read.",
  "Primal Order": "Choose a role. Magician: one extra Druid cantrip and a bonus to Arcana and Nature checks equal to your Wisdom modifier. Warden: Martial weapon proficiency and Medium armor training.",
  "Wild Shape": "As a Bonus Action, magically take the shape of a beast you have seen, for hours equal to half your Druid level. You gain its Hit Points as temporary Hit Points and use its game statistics, keeping your mind and your ability to talk. You have 2 uses, regained one per Short Rest and all on a Long Rest. Higher levels allow tougher forms.",
  "Wild Companion": "You can spend a Wild Shape use or a spell slot to cast Find Familiar without Material components. The familiar is a Fey and vanishes after a Long Rest.",
  "Wild Resurgence": "Once on each of your turns, if you have no Wild Shape uses left, you can give up a spell slot to regain one use. You can also spend a Wild Shape use to regain one level-1 spell slot (once per Long Rest).",
  "Elemental Fury": "Choose one: Potent Spellcasting adds your Wisdom modifier to Druid cantrip damage; Primal Strike lets you deal an extra 1d8 Cold, Fire, Lightning or Thunder damage once per turn with a weapon or Beast Shape attack.",
  "Improved Elemental Fury": "Your Elemental Fury grows: cantrips reach 300 feet, or Primal Strike's extra damage increases to 2d8.",
  "Beast Spells": "While in Wild Shape, you can cast spells (not ones with a Material component that costs gold or that is consumed), and you can use your Wild Shape's Beast attacks together with them.",
  "Archdruid": "When you roll Initiative and have no Wild Shape uses left, you regain one. You can also spend a Wild Shape use to regain a spell slot (of level up to half your Druid level, rounded up). You stop aging as fast and are protected from the effects of magical aging.",

  /* ---------------------------- Fighter ---------------------------- */
  "Second Wind": "As a Bonus Action, regain Hit Points equal to 1d10 plus your Fighter level. You have 2 uses at first, regain one on a Short Rest and all on a Long Rest.",
  "Action Surge": "On your turn, you can take one additional action (except the Magic action). You can use it once, regaining it on a Short or Long Rest.",
  "Tactical Mind": "When you fail an ability check, you can use Second Wind to roll 1d10 and add it to the check. If it still fails, the use of Second Wind is not spent.",
  "Indomitable": "When you fail a saving throw, you can reroll it with a bonus equal to your Fighter level, and you must use the new roll. Once per Long Rest.",
  "Tactical Master": "When you attack with a weapon whose mastery you have, you can replace its property with Push, Sap or Slow for that attack.",
  "Two Extra Attacks": "When you take the Attack action on your turn, you can attack three times instead of once.",
  "Studied Attacks": "If you miss a creature with an attack, you have advantage on your next attack roll against that creature before the end of your next turn.",
  "Three Extra Attacks": "When you take the Attack action on your turn, you can attack four times instead of once.",

  /* ---------------------------- Monk ---------------------------- */
  "Martial Arts": "While unarmored and without a Shield, you use a Martial Arts die (d6 at first, growing with level) for Unarmed Strikes and Monk weapons, can use Dexterity instead of Strength for them, and can make one Unarmed Strike as a Bonus Action after the Attack action.",
  "Monk:Unarmored Defense": "While you wear no armor and no Shield, your Armor Class is 10 + your Dexterity modifier + your Wisdom modifier.",
  "Monk's Focus": "You have Focus Points equal to your Monk level, regained on a Short or Long Rest. Spend 1 to use Flurry of Blows (two Unarmed Strikes as a Bonus Action), Patient Defense (Disengage plus Dodge) or Step of the Wind (Dash plus Disengage, with a longer jump).",
  "Unarmored Movement": "Your Speed increases by 10 feet while you are unarmored and without a Shield, and the bonus grows with level. At higher levels you can run along vertical surfaces and across liquids.",
  "Uncanny Metabolism": "When you roll Initiative, you can regain all your Focus Points and heal Hit Points equal to a Martial Arts die roll plus your Monk level. Once per Long Rest.",
  "Deflect Attacks": "As a reaction when you are hit by an attack, reduce the damage by 1d10 + your Dexterity modifier + your Monk level. If you reduce it to 0, you can spend 1 Focus Point to redirect the attack at a creature within range.",
  "Slow Fall": "As a reaction when you fall, reduce the fall damage by five times your Monk level.",
  "Stunning Strike": "Once per turn when you hit with a Monk weapon or Unarmed Strike, you can spend 1 Focus Point. The target makes a Constitution save; on a failure it is Stunned until the start of your next turn, and on a success its Speed is halved and the next attack against it has advantage.",
  "Empowered Strikes": "Your Unarmed Strikes can deal Force damage instead of their normal type.",
  "Acrobatic Movement": "While you are unarmored and without a Shield, you can move along vertical surfaces and across liquids on your turn without falling.",
  "Heightened Focus": "Flurry of Blows gives you three strikes, Patient Defense also gives temporary Hit Points, and Step of the Wind lets you bring a willing creature along.",
  "Self-Restoration": "At the end of each of your turns, you can end one of these on yourself: Charmed, Frightened or Poisoned. You also no longer go hungry or thirsty from lack of food and drink.",
  "Deflect Energy": "Deflect Attacks now works against attacks that deal any damage type, not just Bludgeoning, Piercing and Slashing.",
  "Disciplined Survivor": "You gain proficiency in all saving throws. When you fail a save, you can spend 1 Focus Point to reroll it and take the new roll.",
  "Perfect Focus": "When you roll Initiative and have 3 or fewer Focus Points, you regain Focus Points until you have 4.",
  "Superior Defense": "At the start of your turn you can spend 3 Focus Points to gain resistance to all damage except Force for 1 minute.",
  "Body and Mind": "Your Dexterity and Wisdom scores each increase by 4, to a maximum of 25.",

  /* ---------------------------- Paladin ---------------------------- */
  "Lay On Hands": "You have a pool of healing equal to five times your Paladin level, regained on a Long Rest. As a Bonus Action, touch a creature and spend points to restore that many Hit Points, or 5 points to remove the Poisoned condition.",
  "Paladin's Smite": "You always have Divine Smite prepared. You can also cast it once per Long Rest without expending a spell slot.",
  "Faithful Steed": "You can cast Find Steed once per Long Rest without a spell slot, and you always have it prepared.",
  "Aura of Protection": "You emit an aura of 10 feet. You and allies in it add your Charisma modifier (minimum +1) to saving throws while you are not Incapacitated.",
  "Abjure Foes": "As a Magic action, spend a Channel Divinity use to target a number of creatures equal to your Charisma modifier within 60 feet. Each must succeed on a Wisdom save or be Frightened for 1 minute, and while frightened it can take only one action or move on its turn.",
  "Aura of Courage": "You and allies in your Aura of Protection cannot be Frightened while you are in it and not Incapacitated.",
  "Radiant Strikes": "Your weapon and Unarmed Strike hits deal an extra 1d8 Radiant damage.",
  "Restoring Touch": "When you use Lay On Hands, you can remove one of these conditions from the target as well, spending 5 points each: Blinded, Charmed, Deafened, Frightened, Paralyzed or Stunned.",
  "Aura Expansion": "Your Aura of Protection and Aura of Courage radius increases to 30 feet.",

  /* ---------------------------- Ranger ---------------------------- */
  "Favored Enemy": "You always have Hunter's Mark prepared and can cast it without a spell slot a number of times equal to your Wisdom modifier (minimum 1), regained on a Long Rest.",
  "Deft Explorer": "Gain Expertise in one skill you are proficient with, and learn two languages of your choice.",
  "Roving": "Your Speed increases by 10 feet while you are not wearing Heavy armor, and you gain a Climb Speed and a Swim Speed equal to your Speed.",
  "Tireless": "As a Magic action, you can give yourself temporary Hit Points (1d8 + your Wisdom modifier) a number of times equal to your Wisdom modifier. You can also reduce your Exhaustion level by one on a Short Rest.",
  "Relentless Hunter": "Taking damage cannot break your Concentration on Hunter's Mark.",
  "Nature's Veil": "As a Bonus Action, you can become Invisible until the end of your next turn. You can do this a number of times equal to your Wisdom modifier, regained on a Long Rest.",
  "Precise Hunter": "You have advantage on attack rolls against the creature currently marked by your Hunter's Mark.",
  "Feral Senses": "You gain Blindsight with a range of 30 feet, and are not hindered by being unable to see when attacking creatures within it.",
  "Foe Slayer": "The damage die of your Hunter's Mark is a d10 instead of a d6.",

  /* ---------------------------- Rogue ---------------------------- */
  "Sneak Attack": "Once per turn, when you hit with a Finesse or ranged weapon and have advantage on the attack (or an enemy of the target is within 5 feet of it and you do not have disadvantage), you deal extra damage: 1d6 at first, increasing every two Rogue levels.",
  "Cunning Action": "On your turn, you can take the Dash, Disengage or Hide action as a Bonus Action.",
  "Steady Aim": "As a Bonus Action, you give yourself advantage on your next attack roll this turn. You can do this only if you have not moved this turn, and your Speed becomes 0 until the end of the turn.",
  "Cunning Strike": "When you deal Sneak Attack damage, you can give up Sneak Attack dice to add an effect: Poison (Constitution save or Poisoned), Trip (Dexterity save or Prone) or Withdraw (move away without provoking attacks). The save DC is 8 + your Dexterity modifier + Proficiency Bonus.",
  "Uncanny Dodge": "As a reaction when an attacker you can see hits you with an attack, you halve the damage.",
  "Reliable Talent": "Whenever you make an ability check with a skill or tool you are proficient in, a d20 roll of 9 or lower counts as a 10.",
  "Improved Cunning Strike": "You can apply up to two Cunning Strike effects when you deal Sneak Attack damage, paying the cost of both.",
  "Devious Strikes": "Your Cunning Strike gains stronger options: Daze, Knock Out and Obscure, each with its own cost in Sneak Attack dice.",
  "Slippery Mind": "You gain proficiency in Wisdom and Charisma saving throws.",
  "Elusive": "Attack rolls against you cannot have advantage as long as you are not Incapacitated.",
  "Stroke of Luck": "If you miss with an attack, you can turn the miss into a hit. Or if you fail an ability check, you can treat the d20 as a 20. Once per Short or Long Rest.",

  /* ---------------------------- Sorcerer ---------------------------- */
  "Innate Sorcery": "As a Bonus Action, unleash your inner magic for 1 minute: your spell save DC increases by 1 and you have advantage on the attack rolls of Sorcerer spells. You have 2 uses, regained on a Long Rest.",
  "Font of Magic": "You have Sorcery Points equal to your Sorcerer level, regained on a Long Rest. You can spend a Bonus Action to turn a spell slot into Sorcery Points, or spend Sorcery Points to create a spell slot (Flexible Casting).",
  "Metamagic": "You gain options that change how your spells work, such as Careful Spell, Quickened Spell, Twinned Spell and Subtle Spell. Spend Sorcery Points to apply them, usually one per spell. At higher levels you learn more options.",
  "Sorcerous Restoration": "When you finish a Short Rest, you can regain Sorcery Points up to half your Sorcerer level (rounded down). Once per Long Rest.",
  "Sorcery Incarnate": "While Innate Sorcery is active, you can use two Metamagic options on the same spell, and you can spend 2 Sorcery Points to activate Innate Sorcery without using a daily use.",
  "Arcane Apotheosis": "While Innate Sorcery is active, you can use one Metamagic option on each of your turns without spending Sorcery Points.",

  /* ---------------------------- Warlock ---------------------------- */
  "Eldritch Invocations": "You gain customizable gifts from your patron. You know a number of them that grows with level, and can swap one each time you gain a Warlock level.",
  "Pact Magic": "You cast spells with a few spell slots that are all the same level and return on a Short or Long Rest. Your slots and spell level increase with Warlock level.",
  "Magical Cunning": "If you have no Pact Magic slots left, you can spend a minute to regain half your maximum slots (rounded up). Once per Long Rest.",
  "Contact Patron": "You always have Contact Other Plane prepared and can cast it once per Long Rest without a slot, automatically succeeding on its save.",
  "Mystic Arcanum": "You gain a spell of a higher level from the Warlock list that you can cast once per Long Rest without using a slot. You gain one of these spells at Warlock levels 11 (6th-level), 13 (7th), 15 (8th) and 17 (9th).",
  "Eldritch Master": "When you spend a minute pleading with your patron, you regain all expended Pact Magic spell slots. Once per Long Rest.",

  /* ---------------------------- Wizard ---------------------------- */
  "Ritual Adept": "You can cast Wizard spells with the Ritual tag from your spellbook as rituals, without preparing them.",
  "Arcane Recovery": "When you finish a Short Rest, you can recover spell slots with a combined level up to half your Wizard level (rounded up), none higher than level 5. Once per Long Rest.",
  "Scholar": "Gain Expertise in one of these skills you are proficient in: Arcana, History, Investigation, Medicine, Nature or Religion.",
  "Memorize Spell": "When you finish a Short Rest, you can study your spellbook and swap one prepared Wizard spell for another from your spellbook.",
  "Spell Mastery": "Choose one level-1 and one level-2 Wizard spell in your spellbook. You can cast them at their lowest level without expending a spell slot.",
  "Signature Spells": "Choose two level-3 Wizard spells in your spellbook. You always have them prepared, and you can cast each once at level 3 without a spell slot per Short or Long Rest.",
};

const SKIP = /^(Subclass feature|Ability Score Improvement|Epic Boon|Fighting Style|.* Subclass)$/i;

/** Names that the level-up flow already handles with its own choices, so no extra entry is added. */
export function isHandledElsewhere(name: string): boolean {
  return SKIP.test(name.trim());
}

/** The summary for a feature name from a class, or null when we have none. Uses like "(second use)" are noted. */
export function classFeatureText(classId: string, name: string): string | null {
  const base = name.replace(/\s*\(.*\)\s*$/, "").trim();
  const hit = CLASS_FEATURE_TEXT[`${classId}:${base}`] ?? CLASS_FEATURE_TEXT[base];
  if (!hit) return null;
  const note = /\((.*)\)\s*$/.exec(name)?.[1];
  return note ? `${hit} (${note}.)` : hit;
}

/** The full Rage text for a Barbarian sheet, with the numbers for their level worked in. Shown on the character sheet. */
export function rageSheetText(barbarianLevel: number): string {
  const lv = Math.max(1, Math.trunc(barbarianLevel));
  const uses = lv >= 17 ? 6 : lv >= 12 ? 5 : lv >= 6 ? 4 : lv >= 3 ? 3 : 2;
  const dmg = lv >= 16 ? 4 : lv >= 9 ? 3 : 2;
  return (
    `Use a Bonus Action to enter a Rage. You cannot do this while wearing Heavy armor. You have ${uses} Rage uses; ` +
    `you regain one on a Short Rest and all of them on a Long Rest. ` +
    `While raging: (1) you have resistance to Bludgeoning, Piercing and Slashing damage; ` +
    `(2) you add +${dmg} (your Rage Damage) to the damage of Strength-based attacks, weapon or unarmed; ` +
    `(3) you have Advantage on Strength checks and Strength saving throws; ` +
    `(4) you cannot cast spells or keep Concentration on one (a spell already running ends when you Rage). ` +
    `The Rage lasts until the end of your next turn. It keeps going each turn that you make an attack roll against an enemy, force an enemy to make a saving throw, or spend a Bonus Action to extend it. It lasts at most 10 minutes. ` +
    `It ends early if you are Incapacitated or put on Heavy armor. You can end it yourself for free.`
  );
}
