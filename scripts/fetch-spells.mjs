// Downloads the SRD 5.2.1 spell list from the Open5e API into lib/srd-spells.json.
// Run once from the project folder:  node scripts/fetch-spells.mjs
import { readFileSync, writeFileSync } from "node:fs";

// With --if-empty (used automatically before every build), do nothing if the spells are already
// downloaded, and never fail the build if the download does not work.
const IF_EMPTY = process.argv.includes("--if-empty");
if (IF_EMPTY) {
  try {
    if (JSON.parse(readFileSync("lib/srd-spells.json", "utf8")).length > 0) {
      console.log("SRD spells already downloaded.");
      process.exit(0);
    }
  } catch {
    // fall through and download
  }
}

const BASE = "https://api.open5e.com/v2/spells/";
const FILTERS = ["document__key=srd-2024", "document__key__iexact=srd-2024"];

const text = (v) => {
  if (v == null) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number") return String(v);
  if (typeof v === "object") return String(v.name ?? v.title ?? v.key ?? "");
  return String(v);
};

const classId = (c) => {
  const n = text(c).toLowerCase().replace(/^srd[\w-]*_/, "");
  return n.split(/[\s_]/).pop();
};

const prettyTime = (t) => {
  const s = text(t).replace(/_/g, " ");
  const m = s.match(/^(\d+)\s*(minute|hour|day|round)s?$/);
  if (m) return `${m[1]} ${m[2]}${m[1] === "1" ? "" : "s"}`;
  const m2 = s.match(/^(\d+)(minute|hour|day|round)s?$/);
  if (m2) return `${m2[1]} ${m2[2]}${m2[1] === "1" ? "" : "s"}`;
  return s.charAt(0).toUpperCase() + s.slice(1);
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
  console.error("No spells downloaded. Please send me the messages above.");
  process.exit(IF_EMPTY ? 0 : 1);
}

const spells = rows.map((r) => {
  const parts = [];
  if (r.verbal) parts.push("V");
  if (r.somatic) parts.push("S");
  if (r.material) parts.push("M");
  let components = parts.join(", ");
  if (r.material && r.material_specified) components += ` (${r.material_specified})`;
  const classesRaw = Array.isArray(r.classes) ? r.classes : [];
  return {
    name: text(r.name),
    level: Number(r.level ?? 0),
    school: text(r.school),
    classes: [...new Set(classesRaw.map(classId).filter(Boolean))],
    castingTime: prettyTime(r.casting_time),
    range: text(r.range_text ?? r.range),
    components,
    duration: prettyTime(r.duration),
    concentration: Boolean(r.concentration),
    ritual: Boolean(r.ritual),
    description: text(r.desc),
    higherLevel: text(r.higher_level),
  };
});

writeFileSync("lib/srd-spells.json", JSON.stringify(spells, null, 1));

const perLevel = {};
for (const s of spells) perLevel[s.level] = (perLevel[s.level] ?? 0) + 1;
const perClass = {};
for (const s of spells) for (const c of s.classes) perClass[c] = (perClass[c] ?? 0) + 1;
console.log(`Saved ${spells.length} spells to lib/srd-spells.json`);
console.log("By spell level:", perLevel);
console.log("By class:", perClass);
console.log("Example:", spells[0]);
