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

const BASE = "https://api.open5e.com/v2/items/";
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

console.log(`Downloaded ${rows.length} SRD items in total (magic and ordinary equipment).`);
console.log("Fields on the first item:", Object.keys(rows[0]).join(", "));

// Keep the magic items only. Open5e marks them with is_magic_item; fall back to having a rarity.
const hasFlag = rows.some((r) => "is_magic_item" in r);
const magic = rows.filter((r) => (hasFlag ? r.is_magic_item === true : text(r.rarity) !== ""));

const items = magic.map((r) => ({
  name: text(r.name),
  category: text(r.category),
  rarity: text(r.rarity).toLowerCase().replace(/_/g, " "),
  attunement: Boolean(r.requires_attunement),
  description: text(r.desc),
}));

writeFileSync("lib/srd-items.json", JSON.stringify(items, null, 1));

const perRarity = {};
for (const i of items) perRarity[i.rarity || "unknown"] = (perRarity[i.rarity || "unknown"] ?? 0) + 1;
console.log(`MAGIC ITEM COUNT: ${items.length}`);
console.log("By rarity:", perRarity);
