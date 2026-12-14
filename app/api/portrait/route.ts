import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { Campaign } from "@/lib/campaign";
import { portraitHash, portraitPrompt } from "@/lib/portrait";

export const maxDuration = 60;

const ENDPOINT = "https://api.free.ai/v1/image/generate/";
const MODEL = "flux-1-schnell";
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

async function paint(apiKey: string, prompt: string): Promise<Uint8Array | null> {
  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` };
  // First try with a tall picture size. If the service does not accept those fields, try again with just the prompt.
  const bodies = [
    { prompt, model: MODEL, width: 768, height: 1024 },
    { prompt, model: MODEL },
  ];
  for (const body of bodies) {
    const res = await fetch(ENDPOINT, { method: "POST", headers, body: JSON.stringify(body) });
    if (res.ok) {
      const bytes = await bytesFromReply(res);
      if (bytes) return bytes;
      return null;
    }
    if (res.status !== 400 && res.status !== 422) {
      console.error("portrait: image service said", res.status);
      return null;
    }
  }
  return null;
}

export async function POST(req: Request) {
  const apiKey = process.env.FREE_AI_API_KEY;
  if (!apiKey) return NextResponse.json({ url: null, reason: "not_configured" });

  let campaignId = "";
  try {
    const body = (await req.json()) as { campaignId?: string };
    campaignId = String(body.campaignId ?? "");
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  if (!campaignId) return NextResponse.json({ error: "Missing campaign" }, { status: 400 });

  const supabase = await createClient();
  const { data: userData } = await supabase.auth.getUser();
  const user = userData.user;
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  // Row level security means this only finds the player's own adventure.
  const { data, error } = await supabase
    .from("campaigns")
    .select("id, user_id, character_sheet, portrait_url, portrait_hash")
    .eq("id", campaignId)
    .single();
  if (error || !data) return NextResponse.json({ error: "Adventure not found" }, { status: 404 });
  const row = data as Pick<Campaign, "id" | "user_id" | "character_sheet"> & { portrait_url: string | null; portrait_hash: string | null };

  const hash = portraitHash(row.character_sheet);
  if (row.portrait_url && row.portrait_hash === hash) {
    return NextResponse.json({ url: row.portrait_url, hash });
  }
  if (inFlight.has(campaignId)) return NextResponse.json({ url: row.portrait_url, hash: row.portrait_hash, busy: true });

  inFlight.add(campaignId);
  try {
    const bytes = await paint(apiKey, portraitPrompt(row.character_sheet));
    const kind = bytes && bytes.length <= MAX_BYTES ? imageType(bytes) : null;
    if (!bytes || !kind) {
      return NextResponse.json({ url: row.portrait_url, hash: row.portrait_hash, failed: true });
    }
    const path = `${user.id}/${campaignId}-${hash}.${kind.ext}`;
    const { error: upErr } = await supabase.storage.from("portraits").upload(path, bytes, { contentType: kind.type, upsert: true });
    if (upErr) {
      console.error("portrait: upload failed", upErr.message);
      return NextResponse.json({ url: row.portrait_url, hash: row.portrait_hash, failed: true });
    }
    const { data: pub } = supabase.storage.from("portraits").getPublicUrl(path);
    const { error: saveErr } = await supabase
      .from("campaigns")
      .update({ portrait_url: pub.publicUrl, portrait_hash: hash })
      .eq("id", campaignId);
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
    return NextResponse.json({ url: pub.publicUrl, hash });
  } catch (e) {
    console.error("portrait: error", e instanceof Error ? e.message : e);
    return NextResponse.json({ url: row.portrait_url, hash: row.portrait_hash, failed: true });
  } finally {
    inFlight.delete(campaignId);
  }
}
