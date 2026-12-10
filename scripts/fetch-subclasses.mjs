// Downloads the SRD 5.2.1 subclass features from the Open5e API into lib/srd-subclasses.json.
// Runs before every build (with --if-empty it does nothing once downloaded; never fails the build).
import { readFileSync, writeFileSync } from "node:fs";

const IF_EMPTY = process.argv.includes("--if-empty");
if (IF_EMPTY) {
  try {
    if (Object.keys(JSON.parse(readFileSync("lib/srd-subclasses.json", "utf8"))).length > 0) {
      console.log("SRD subclass features already downloaded.");
      process.exit(0);
    }
  } catch {}
}

const WANTED = [
  "Path of the Berserker", "College of Lore", "Life Domain", "Circle of the Land",
  "Champion", "Warrior of the Open Hand", "Oath of Devotion", "Hunter", "Thief",
  "Draconic Sorcery", "Fiend Patron", "Evoker",
];
const slug = (n) => n.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const docKey = (d) => String(d?.key ?? d?.slug ?? d ?? "");
const isSrd2024 = (r) => /srd[-_ ]?(5[-_.]?2|2024)/i.test(docKey(r.document) + " " + String(r.key ?? ""));

const out = {};
function take(r, name) {
  const feats = (r.features ?? [])
    .map((f) => ({
      name: String(f.name ?? ""),
      level: Number((f.gained_at ?? [])[0]?.level ?? 0),
      description: String(f.desc ?? "").trim(),
    }))
    .filter((f) => f.name && f.level > 0 && f.description)
    .sort((a, b) => a.level - b.level);
  if (feats.length) out[name] = feats;
}

// 1) one request per wanted subclass by its key
for (const name of WANTED) {
  try {
    const res = await fetch(`https://api.open5e.com/v2/classes/srd-2024_${slug(name)}/?format=json`);
    if (res.ok) take(await res.json(), name);
    else console.log(`HTTP ${res.status} for ${name}`);
  } catch (e) {
    console.log(`Failed ${name}: ${e.message}`);
  }
}
// 2) fall back to scanning the class list for any that are missing
const missing = WANTED.filter((n) => !out[n]);
if (missing.length) {
  try {
    let url = "https://api.open5e.com/v2/classes/?limit=100&format=json";
    while (url) {
      const data = await (await fetch(url)).json();
      for (const r of data.results ?? []) {
        if (isSrd2024(r) && r.subclass_of && missing.includes(r.name) && !out[r.name]) take(r, r.name);
      }
      url = data.next ?? null;
    }
  } catch (e) {
    console.log("Fallback scan failed:", e.message);
  }
}

console.log(`SUBCLASS COUNT: ${Object.keys(out).length}`);
for (const [n, f] of Object.entries(out)) console.log(`${n}: ${f.map((x) => `${x.name}@${x.level}`).join(", ")}`);
const stillMissing = WANTED.filter((n) => !out[n]);
if (stillMissing.length) console.log("MISSING:", stillMissing.join(", "));
if (Object.keys(out).length > 0) writeFileSync("lib/srd-subclasses.json", JSON.stringify(out, null, 1));
else process.exit(IF_EMPTY ? 0 : 1);
