/**
 * lib/encumbrance.ts
 *
 * Party weight: what everyone carries against what everyone can carry (SRD: Strength x 15 pounds each).
 * Counts coins (50 to the pound), bags of holding (contents do not count; the bag's own weight does),
 * strength-setting gear, the Goliath's Powerful Build, and pack animals.
 */

import type { PlaySheet } from "@/lib/campaign";
import { carryCapacityOf, extradimensionalInfo, strengthSetBy, unitWeight } from "@/lib/item-weights";
import { categoryOf, rarityOf } from "@/lib/item-info";
import { srdItemStats } from "./item-stats";

export interface ItemLine {
  name: string;
  quantity: number;
  /** Total weight of this line in pounds (zero while stored in a bag of holding). */
  total: number;
  /** Weight is not known, so it counts as zero. */
  unknown: boolean;
  storedIn?: string;
  /** Weight of one, in pounds. */
  each: number;
  equipped: boolean;
  category: string;
  rarity: string;
  /** Which party member holds it (index in the party list) and its place in that person's gear list. */
  owner: number;
  itemIndex: number;
  forSale: boolean;
  forHoard: boolean;
  forStore?: boolean;
  forTake?: boolean;
  markQty?: number;
  /** What a magic or special item does, written by the Dungeon Master. */
  details?: string;
  stats?: string;
}

export interface MemberLoad {
  name: string;
  strength: number;
  capacity: number;
  carried: number;
  coinsWeight: number;
  lines: ItemLine[];
  notes: string[];
}

export interface ContainerLoad {
  name: string;
  holder: string;
  stored: number;
  holds: number;
  weight: number;
  contents: ItemLine[];
}

export interface PartyLoad {
  members: MemberLoad[];
  containers: ContainerLoad[];
  /** Extra carrying capacity from pack animals and similar. */
  extras: { name: string; amount: number }[];
  carried: number;
  capacity: number;
  /** Weight kept out of the load by bags of holding. */
  hiddenInBags: number;
  over: boolean;
}

const round = (n: number) => Math.round(n * 100) / 100;

export function partyLoad(party: { name: string; sheet: PlaySheet }[]): PartyLoad {
  const members: MemberLoad[] = [];
  const containers: ContainerLoad[] = [];
  const extras: { name: string; amount: number }[] = [];

  // First pass: every item's weight, and which containers exist
  type Raw = { member: number; line: ItemLine; extradim: { holds: number; weight: number } | null };
  const raws: Raw[] = [];

  party.forEach(({ name, sheet }, mi) => {
    const notes: string[] = [];
    let strength = sheet.abilities.str.score;
    for (const item of sheet.equipment) {
      const set = strengthSetBy(item.name);
      const worn = item.equipped || sheet.attunedItems.some((a) => a.toLowerCase() === item.name.toLowerCase());
      if (set > strength && worn) {
        strength = set;
        notes.push(`${item.name} sets Strength to ${set}.`);
      }
    }
    let capacity = strength * 15;
    // Size multiplier for carrying: Large counts double. "One size larger" effects add a step (Medium to Large, Large to Huge).
    const largeBody = sheet.size === "Large";
    const biggerCarrier =
      sheet.speciesId === "goliath" || (sheet.hybridTraits ?? []).includes("heavy-frame");
    const steps = (largeBody ? 1 : 0) + (biggerCarrier ? 1 : 0);
    if (steps > 0) {
      capacity *= steps + 1;
      if (largeBody) notes.push("Large size: carrying capacity is doubled.");
      if (biggerCarrier) {
        notes.push(
          sheet.speciesId === "goliath"
            ? "Powerful Build: counts as one size larger for carrying capacity."
            : "Heavy Frame: counts as one size larger for carrying capacity.",
        );
      }
    }

    const coins = sheet.coins;
    const coinsWeight = (coins.cp + coins.sp + coins.ep + coins.gp + coins.pp) / 50;

    members.push({ name, strength, capacity, carried: 0, coinsWeight: round(coinsWeight), lines: [], notes });

    for (let ii = 0; ii < sheet.equipment.length; ii++) {
      const item = sheet.equipment[ii];
      const extraCap = carryCapacityOf(item.name) * item.quantity;
      const customCap = typeof item.capacity === "number" ? item.capacity * item.quantity : 0;
      const cap = item.tiedAt ? 0 : customCap || extraCap;
      if (cap > 0) extras.push({ name: item.quantity > 1 ? `${item.name} x${item.quantity}` : item.name, amount: cap });

      const extradim = extradimensionalInfo(item.name);
      const { weight, count } = unitWeight(item.name, item.weight);
      const unit = extradim ? extradim.weight : (weight ?? 0);
      const isAnimal = (cap > 0 || Boolean(item.tiedAt)) && weight === null && !extradim;
      const line: ItemLine = {
        name: item.tiedAt ? `${item.name} (${item.tiedAt})` : item.name,
        quantity: item.quantity,
        total: isAnimal ? 0 : round(unit * count * item.quantity),
        unknown: weight === null && !extradim && !isAnimal,
        each: isAnimal ? 0 : round(unit * count),
        equipped: Boolean(item.equipped),
        category: categoryOf(item),
        rarity: rarityOf(item),
        owner: mi,
        itemIndex: ii,
        forSale: Boolean(item.forSale),
        forHoard: Boolean(item.forHoard),
        ...(item.forStore ? { forStore: true } : {}),
        ...(item.forTake ? { forTake: true } : {}),
        ...(item.markQty && item.markQty < item.quantity ? { markQty: item.markQty } : {}),
        ...(item.details ? { details: item.details } : {}),
        ...(srdItemStats(item.name) ? { stats: srdItemStats(item.name) as string } : {}),
        ...(item.storedIn ? { storedIn: item.storedIn } : {}),
      };
      raws.push({ member: mi, line, extradim });
    }
  });

  // Second pass: containers take their stored items out of the carried weight
  for (const r of raws) {
    if (r.extradim) {
      containers.push({
        name: r.line.name,
        holder: members[r.member].name,
        stored: 0,
        holds: r.extradim.holds,
        weight: r.extradim.weight,
        contents: [],
      });
    }
  }
  let hiddenInBags = 0;
  for (const r of raws) {
    const m = members[r.member];
    const home = r.line.storedIn
      ? containers.find((c) => c.name.toLowerCase() === r.line.storedIn!.toLowerCase()) ??
        containers.find((c) => c.name.toLowerCase().includes(r.line.storedIn!.toLowerCase()))
      : undefined;
    if (home && !r.extradim) {
      home.stored = round(home.stored + r.line.total);
      home.contents.push({ ...r.line });
      hiddenInBags += r.line.total;
      m.lines.push({ ...r.line, total: 0 });
    } else {
      m.carried = round(m.carried + r.line.total);
      m.lines.push(r.line);
    }
  }
  for (const m of members) m.carried = round(m.carried + m.coinsWeight);

  const carried = round(members.reduce((t, m) => t + m.carried, 0));
  const capacity = round(members.reduce((t, m) => t + m.capacity, 0) + extras.reduce((t, e) => t + e.amount, 0));
  return { members, containers, extras, carried, capacity, hiddenInBags: round(hiddenInBags), over: carried > capacity };
}
