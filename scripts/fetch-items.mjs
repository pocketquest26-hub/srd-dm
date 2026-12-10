// Downloads the SRD 5.2.1 magic items from the Open5e API into lib/srd-items.json.
// Runs automatically before every build (with --if-empty it does nothing once downloaded,
// and it never fails the build if the download does not work).
import { readFileSync, writeFileSync } from "node:fs";

const IF_EMPTY = process.argv.includes("--if-empty");
if (IF_EMPTY) {
  try {
    if (JSON.parse(readFileSync("lib/srd-items.json", "utf8")).length > 0) {
      console.log("SRD magic items already downloaded.");
      process.exit(0);
    }
  } catch {
    // fall through and download
  }
}

// Open5e keeps magic items on their own endpoint (/v2/items/ holds ordinary equipment).
const BASE = "https://api.open5e.com/v2/magicitems/";
const FILTERS = ["document__key=srd-2024", "document__key__iexact=srd-2024"];

const text = (v) => {
  if (v == null) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(v);
  if (typeof v === "object") return String(v.name ?? v.title ?? v.key ?? "");
  return String(v);
};

async function fetchAll(filter) {
  let url = `${BASE}?${filter}&limit=100&format=json`;
  const out = [];
  while (url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    const data = await res.json();
    out.push(...(data.results ?? []));
    url = data.next ?? null;
  }
  return out;
}

let rows = [];
for (const f of FILTERS) {
  try {
    rows = await fetchAll(f);
    if (rows.length > 0) break;
  } catch (e) {
    console.log("Attempt failed:", e.message);
  }
}
if (rows.length === 0) {
  console.error("No items downloaded.");
  process.exit(IF_EMPTY ? 0 : 1);
}

console.log(`Downloaded ${rows.length} magic items from all sources (before keeping only SRD 5.2.1).`);
console.log("Fields on the first item:", Object.keys(rows[0]).join(", "));

// The server may ignore the document filter, so check each item's own document here and keep only SRD 5.2.1.
const docKey = (r) => {
  const d = r.document;
  const k = typeof d === "string" ? d : (d?.key ?? d?.name ?? d?.url ?? "");
  return String(k).toLowerCase();
};
const perDoc = {};
for (const r of rows) perDoc[docKey(r) || "unknown"] = (perDoc[docKey(r) || "unknown"] ?? 0) + 1;
console.log("Items by document:", perDoc);
const magic = rows.filter((r) => /srd[-_ ]?(5[-_.]?2|2024)/.test(docKey(r)));

const WEAPONS = ["battleaxe", "blowgun", "club", "dagger", "dart", "flail", "glaive", "greataxe", "greatclub", "greatsword", "halberd", "hand crossbow", "handaxe", "heavy crossbow", "javelin", "lance", "light crossbow", "light hammer", "longbow", "longsword", "mace", "maul", "morningstar", "musket", "pike", "pistol", "quarterstaff", "rapier", "scimitar", "shortbow", "shortsword", "sickle", "sling", "spear", "trident", "war pick", "warhammer", "whip"];
const ARMORS = ["breastplate", "chain mail", "chain shirt", "half plate", "half plate armor", "hide armor", "leather armor", "padded", "padded armor", "plate", "plate armor", "ring mail", "scale mail", "splint", "splint armor", "studded leather", "studded leather armor"];
const byLength = (a, b) => b.length - a.length;
const W = [...WEAPONS].sort(byLength);
const A = [...ARMORS].sort(byLength);

// Open5e lists every weapon or armor type as its own entry (for example "Flame Tongue Longsword",
// "Flame Tongue Rapier"). Collapse those into one item each, so the count and the list are real items.
function groupKey(name) {
  let n = name.trim();
  const plus = n.match(/^(.*?) \(\+(\d)\)$/);
  if (plus) {
    const noun = plus[1].toLowerCase();
    if (WEAPONS.includes(noun)) return `Weapon (+${plus[2]})`;
    if (ARMORS.includes(noun)) return `Armor (+${plus[2]})`;
    return n;
  }
  n = n.replace(/ \+\d$/, "").replace(/ \([^)]*\)$/, "").trim();
  const low = n.toLowerCase();
  for (const noun of W) {
    if (low.endsWith(` ${noun}`)) return `${n.slice(0, n.length - noun.length - 1)} Weapon`;
    if (low.startsWith(`${noun} of `)) return `Weapon of ${n.slice(noun.length + 4)}`;
  }
  for (const noun of A) {
    if (low.endsWith(` ${noun}`)) return `${n.slice(0, n.length - noun.length - 1)} Armor`;
    if (low.startsWith(`${noun} of `)) return `Armor of ${n.slice(noun.length + 4)}`;
  }
  return n;
}

const keys = magic.map((r) => groupKey(text(r.name)));
const keyCount = {};
for (const k of keys) keyCount[k] = (keyCount[k] ?? 0) + 1;
const seen = new Set();
const items = [];
magic.forEach((r, idx) => {
  const key = keys[idx];
  const name = keyCount[key] > 1 ? key : text(r.name);
  if (seen.has(name)) return;
  seen.add(name);
  items.push({
    name,
    category: text(r.category),
    rarity: text(r.rarity).toLowerCase().replace(/_/g, " "),
    attunement: Boolean(r.requires_attunement),
    description: text(r.desc),
  });
});
console.log(`SRD entries before combining variants: ${magic.length}`);

if (items.length > 0) writeFileSync("lib/srd-items.json", JSON.stringify(items, null, 1));

const perRarity = {};
for (const i of items) perRarity[i.rarity || "unknown"] = (perRarity[i.rarity || "unknown"] ?? 0) + 1;
console.log(`MAGIC ITEM COUNT: ${items.length}`);
for (let i = 0; i < items.length; i += 60) console.log("NAMES:", items.slice(i, i + 60).map((x) => x.name).join(" | "));
console.log("By rarity:", perRarity);
