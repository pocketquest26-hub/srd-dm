import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { Campaign } from "@/lib/campaign";
import {
  MAX_LOOK_CHANGES_PER_DAY,
  isCurrentPortraitVersion,
  REQUEST_MAX_CHARS,
  portraitHash,
  portraitPrompt,
  utcDay,
  mentionsNudity,
} from "@/lib/portrait";

export const maxDuration = 60;

const ENDPOINT = "https://api.free.ai/v1/image/generate/";
const EDIT_ENDPOINT = "https://api.free.ai/v1/image/edit/";
const MODEL = "flux-schnell";
const MAX_BYTES = 3 * 1024 * 1024;

/** Campaigns being painted right now on this server, so a double tap cannot pay for two pictures. */
const inFlight = new Set<string>();

function imageType(b: Uint8Array): { type: string; ext: string } | null {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { type: "image/png", ext: "png" };
  if (b[0] === 0xff && b[1] === 0xd8) return { type: "image/jpeg", ext: "jpg" };
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46) return { type: "image/webp", ext: "webp" };
  return null;
}

/** Walks the reply and collects every string in it, so we find the picture wherever the service puts it. */
function collectStrings(v: unknown, out: string[] = [], depth = 0): string[] {
  if (depth > 6) return out;
  if (typeof v === "string") out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => collectStrings(x, out, depth + 1));
  else if (v && typeof v === "object") Object.values(v).forEach((x) => collectStrings(x, out, depth + 1));
  return out;
}

async function bytesFromReply(res: Response): Promise<Uint8Array | null> {
  const ctype = res.headers.get("content-type") ?? "";
  if (ctype.startsWith("image/")) return new Uint8Array(await res.arrayBuffer());
  const json = await res.json().catch(() => null);
  if (!json) return null;
  const direct = (json as { image_url?: unknown }).image_url;
  if (typeof direct === "string" && /^https?:\/\//i.test(direct)) {
    const r = await fetch(direct);
    if (r.ok) return new Uint8Array(await r.arrayBuffer());
  }
  const strings = collectStrings(json);
  for (const s of strings) {
    if (s.startsWith("data:image/")) return Uint8Array.from(Buffer.from(s.split(",")[1] ?? "", "base64"));
  }
  for (const s of strings) {
    if (/^https?:\/\//i.test(s) && /\.(png|jpe?g|webp)(\?|$)|image|img|cdn|media|output/i.test(s)) {
      const r = await fetch(s);
      if (r.ok) return new Uint8Array(await r.arrayBuffer());
    }
  }
  for (const s of strings) {
    if (s.length > 2000 && /^[A-Za-z0-9+/=\s]+$/.test(s)) return Uint8Array.from(Buffer.from(s, "base64"));
  }
  return null;
}

const POST_TIMEOUT_MS = 18000;

let lastStatus = 0;

async function call(apiKey: string, url: string, body: Record<string, unknown>, timeoutMs = POST_TIMEOUT_MS): Promise<{ bytes: Uint8Array | null; status: number }> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(Math.max(3000, timeoutMs)),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.error("portrait: service refused", url, res.status, text.slice(0, 300));
      lastStatus = res.status;
      return { bytes: null, status: res.status };
    }
    const copy = res.clone();
    const bytes = await bytesFromReply(res);
    if (!bytes) {
      const text = await copy.text().catch(() => "");
      console.error("portrait: no picture in reply", url, res.status, res.headers.get("content-type"), text.slice(0, 400).replace(/data:image\/[^"]{50,}/g, "data:image..."));
    }
    return { bytes, status: res.status };
  } catch (e) {
    console.error("portrait: call failed", url, e instanceof Error ? e.message : e);
    return { bytes: null, status: 0 };
  }
}

/** Paints a new picture from words alone. */
async function paint(apiKey: string, prompt: string, deadline: number): Promise<Uint8Array | null> {
  const left = () => deadline - Date.now();
  // First try with a tall picture shape. If the service does not accept that field, or is slow, try again with just the prompt.
  const first = await call(apiKey, ENDPOINT, { prompt, model: MODEL, aspect_ratio: "3:4" }, Math.min(25000, left()));
  if (first.bytes) return first.bytes;
  if (left() < 6000) return null;
  return (await call(apiKey, ENDPOINT, { prompt, model: MODEL }, Math.min(25000, left()))).bytes;
}

/**
 * Changes the existing portrait so it stays the same person. The service lists an edit tool but does not say
 * what it expects, so this is a best guess. If it does not work, the caller paints from words instead.
 */
async function editPicture(apiKey: string, imageUrl: string, prompt: string, timeoutMs: number): Promise<Uint8Array | null> {
  const instruction = `Keep the same person, face, pose, framing, background, setting, lighting and art style exactly as they are. Do not change the layout or the background. Change only what differs from this description: ${prompt}`.slice(0, 1800);
  return (await call(apiKey, EDIT_ENDPOINT, { image_url: imageUrl, prompt: instruction, model: MODEL }, timeoutMs)).bytes;
}

type Row = Pick<Campaign, "id" | "user_id" | "character_sheet"> & {
  portrait_url: string | null;
  portrait_hash: string | null;
  portrait_recreated_on: string | null;
  portrait_changed_on: string | null;
  portrait_changes_today: number | null;
};

export async function POST(req: Request) {
  const apiKey = process.env.FREE_AI_API_KEY;
  if (!apiKey) console.error("portrait: FREE_AI_API_KEY is not set on this build");
  if (!apiKey) return NextResponse.json({ url: null, reason: "not_configured" });

  let campaignId = "";
  let mode: "auto" | "recreate" | "accept" | "discard" = "auto";
  let request = "";
  let newUrl = "";
  let auto = false;
  try {
    const body = (await req.json()) as { campaignId?: string; mode?: string; request?: string; newUrl?: string; auto?: boolean };
    campaignId = String(body.campaignId ?? "");
    mode = body.mode === "recreate" || body.mode === "accept" || body.mode === "discard" ? body.mode : "auto";
    newUrl = String(body.newUrl ?? "").slice(0, 600);
    auto = body.auto === true;
    request = String(body.request ?? "").slice(0, REQUEST_MAX_CHARS);
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  if (!campaignId) return NextResponse.json({ error: "Missing campaign" }, { status: 400 });
  // Portraits are family-friendly: a request that asks for nudity is refused before anything is painted or used up.
  if (mentionsNudity(request)) return NextResponse.json({ url: null, blocked: true });

  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  // Row level security means this only finds the player's own adventure.
  const { data, error } = await supabase
    .from("campaigns")
    .select("id, user_id, character_sheet, portrait_url, portrait_hash, portrait_recreated_on, portrait_changed_on, portrait_changes_today")
    .eq("id", campaignId)
    .single();
  if (error || !data) return NextResponse.json({ error: "Adventure not found" }, { status: 404 });
  const row = data as Row;

  // The player chose between the new and the old picture after a recreate.
  if (mode === "accept" || mode === "discard") {
    const marker = "/portraits/";
    const at = newUrl.indexOf(marker);
    const newPath = at >= 0 ? decodeURIComponent(newUrl.slice(at + marker.length).split("?")[0]) : "";
    if (!newPath.startsWith(`${user.id}/${campaignId}-`) || newPath.includes("..")) return NextResponse.json({ error: "Bad picture" }, { status: 400 });
    if (mode === "discard") {
      await supabase.storage.from("portraits").remove([newPath]);
      if (auto) {
        // The player kept the old picture for the new look: count it as up to date so it is not offered again until the look changes again.
        const keptHash = portraitHash(row.character_sheet);
        await supabase.from("campaigns").update({ portrait_hash: keptHash }).eq("id", campaignId);
        return NextResponse.json({ url: row.portrait_url, hash: keptHash, discarded: true });
      }
      return NextResponse.json({ url: row.portrait_url, hash: row.portrait_hash, discarded: true });
    }
    let accepted = row.character_sheet;
    if (request.trim().length > 0) accepted = { ...row.character_sheet, appearance: request.trim().replace(/\s+/g, " "), appearanceNotes: [] };
    const acceptedHash = portraitHash(accepted);
    const upd: Record<string, unknown> = { portrait_url: newUrl, portrait_hash: acceptedHash };
    if (accepted !== row.character_sheet) upd.character_sheet = accepted;
    const { error: accErr } = await supabase.from("campaigns").update(upd).eq("id", campaignId);
    if (accErr) {
      console.error("portrait: accept failed", accErr.message);
      return NextResponse.json({ url: row.portrait_url, hash: row.portrait_hash, failed: true });
    }
    if (row.portrait_url) {
      const oi = row.portrait_url.indexOf(marker);
      const oldPath = oi >= 0 ? decodeURIComponent(row.portrait_url.slice(oi + marker.length).split("?")[0]) : "";
      if (oldPath && oldPath !== newPath && oldPath.startsWith(`${user.id}/`)) await supabase.storage.from("portraits").remove([oldPath]);
    }
    return NextResponse.json({ url: newUrl, hash: acceptedHash, ...(upd.character_sheet ? { character_sheet: upd.character_sheet } : {}) });
  }

  const today = utcDay();
  // A recreate carries the player's edited description. It becomes the character's look, so the picture, the sheet and
  // the fingerprint all agree. The nudity check above has already refused any request that asks for it.
  let sheetNow = row.character_sheet;
  if (mode === "recreate" && request.trim().length > 0) {
    sheetNow = { ...row.character_sheet, appearance: request.trim().replace(/\s+/g, " "), appearanceNotes: [] };
  }
  const hash = portraitHash(sheetNow);
  const unchanged = { url: row.portrait_url, hash: row.portrait_hash };

  // Work out what kind of painting this is, and whether today's limits allow it.
  let kind: "first" | "change" | "recreate";
  if (mode === "recreate") {
    if (row.portrait_recreated_on === today) return NextResponse.json({ ...unchanged, limited: "recreate" });
    kind = "recreate";
  } else {
    if (row.portrait_url && row.portrait_hash === hash) return NextResponse.json({ url: row.portrait_url, hash });
    if (!row.portrait_url || !isCurrentPortraitVersion(row.portrait_hash)) {
      // No picture yet, or one painted under the older framing: paint it fresh. This does not use up a daily change.
      kind = "first";
    } else {
      const usedToday = row.portrait_changed_on === today ? (row.portrait_changes_today ?? 0) : 0;
      if (usedToday >= MAX_LOOK_CHANGES_PER_DAY) return NextResponse.json({ ...unchanged, limited: "changes" });
      kind = "change";
    }
  }
  if (inFlight.has(campaignId)) return NextResponse.json({ ...unchanged, busy: true });

  inFlight.add(campaignId);
  const startedAt = Date.now();
  lastStatus = 0;
  try {
    let bytes: Uint8Array | null = null;
    if ((kind === "change" || kind === "recreate") && row.portrait_url) {
      // A look change keeps the same person, pose and background: edit the current picture, and only paint anew if that fails.
      bytes = await editPicture(apiKey, row.portrait_url, portraitPrompt(sheetNow), 10000);
    }
    if (!bytes) {
      bytes = await paint(apiKey, portraitPrompt(sheetNow), startedAt + 50000);
    }
    const type = bytes && bytes.length <= MAX_BYTES ? imageType(bytes) : null;
    if (!bytes || !type) {
      console.error("portrait: gave up", kind, bytes ? `unreadable picture (${bytes.length} bytes)` : "no picture", "last status", lastStatus);
      return NextResponse.json({ ...unchanged, failed: true, status: lastStatus });
    }

    const path = `${user.id}/${campaignId}-${hash}-${Date.now().toString(36)}.${type.ext}`;
    const { error: upErr } = await supabase.storage.from("portraits").upload(path, bytes, { contentType: type.type, upsert: true });
    if (upErr) {
      console.error("portrait: upload failed", upErr.message);
      return NextResponse.json({ ...unchanged, failed: true });
    }
    const { data: pub } = supabase.storage.from("portraits").getPublicUrl(path);

    // Only a paint that worked is counted against the day's limits.
    if (kind === "recreate") {
      // A recreate is only a proposal: the old picture stays until the player picks. The paint still counts for today.
      const { error: usedErr } = await supabase.from("campaigns").update({ portrait_recreated_on: today }).eq("id", campaignId);
      if (usedErr) console.error("portrait: save failed", usedErr.message);
      return NextResponse.json({ pending: true, url: pub.publicUrl, hash, portrait_recreated_on: today });
    }
    if (kind === "change") {
      // A repaint for a new look is also only a proposal. It counts against the day's look changes.
      const usedToday = row.portrait_changed_on === today ? (row.portrait_changes_today ?? 0) : 0;
      const { error: usedErr } = await supabase.from("campaigns").update({ portrait_changed_on: today, portrait_changes_today: usedToday + 1 }).eq("id", campaignId);
      if (usedErr) console.error("portrait: save failed", usedErr.message);
      return NextResponse.json({ pending: true, url: pub.publicUrl, hash, portrait_changed_on: today, portrait_changes_today: usedToday + 1 });
    }
    const update: Record<string, unknown> = { portrait_url: pub.publicUrl, portrait_hash: hash };
    if (kind === "change") {
      const usedToday = row.portrait_changed_on === today ? (row.portrait_changes_today ?? 0) : 0;
      update.portrait_changed_on = today;
      update.portrait_changes_today = usedToday + 1;
    }
    const { error: saveErr } = await supabase.from("campaigns").update(update).eq("id", campaignId);
    if (saveErr) console.error("portrait: save failed", saveErr.message);

    // Tidy up the old picture so storage does not pile up.
    if (row.portrait_url) {
      const marker = "/portraits/";
      const i = row.portrait_url.indexOf(marker);
      const oldPath = i >= 0 ? decodeURIComponent(row.portrait_url.slice(i + marker.length).split("?")[0]) : "";
      if (oldPath && oldPath !== path && oldPath.startsWith(`${user.id}/`)) {
        await supabase.storage.from("portraits").remove([oldPath]);
      }
    }
    return NextResponse.json({
      url: pub.publicUrl,
      hash,
      portrait_recreated_on: update.portrait_recreated_on,
      portrait_changed_on: update.portrait_changed_on,
      portrait_changes_today: update.portrait_changes_today,
      ...(update.character_sheet ? { character_sheet: update.character_sheet } : {}),
    });
  } catch (e) {
    console.error("portrait: error", e instanceof Error ? e.message : e);
    return NextResponse.json({ ...unchanged, failed: true });
  } finally {
    inFlight.delete(campaignId);
  }
}
