"use client";

import { createClient } from "@/lib/supabase/client";

/** Calls a party API route as the signed-in player. */
export async function partyFetch<T>(url: string, body?: unknown): Promise<{ ok: true; data: T } | { ok: false; error: string; code?: string }> {
  try {
    const { data } = await createClient().auth.getSession();
    const token = data.session?.access_token;
    if (!token) return { ok: false, error: "You are signed out. Open the home page first, then come back." };
    const res = await fetch(url, {
      method: body === undefined ? "GET" : "POST",
      headers: { Authorization: `Bearer ${token}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
    const json = (await res.json().catch(() => ({}))) as T & { error?: string; code?: string };
    if (!res.ok) return { ok: false, error: json.error ?? "Something went wrong. Please try again.", code: json.code };
    return { ok: true, data: json };
  } catch {
    return { ok: false, error: "Could not reach PocketQuest. Check your connection." };
  }
}

export interface HeroOption {
  id: string;
  title: string;
  lvl: string | null;
  cls: string | null;
}

/** The signed-in player's saved heroes, newest first. */
export async function loadHeroes(): Promise<HeroOption[]> {
  try {
    const supabase = createClient();
    const { data: s } = await supabase.auth.getSession();
    if (!s.session) return [];
    const { data } = await supabase
      .from("campaigns")
      .select("id, title, lvl:character_sheet->>level, cls:character_sheet->>classId")
      .order("updated_at", { ascending: false })
      .limit(50);
    return (data ?? []) as HeroOption[];
  } catch {
    return [];
  }
}

/** Splits narration into plain text and the rolls marked with ⟦ ⟧, so rolls can be styled. */
export function narrationParts(text: string): { roll: boolean; text: string }[] {
  const parts: { roll: boolean; text: string }[] = [];
  const re = /\u27E6([^\u27E7]*)\u27E7/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push({ roll: false, text: text.slice(last, m.index) });
    parts.push({ roll: true, text: m[1] });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ roll: false, text: text.slice(last) });
  return parts;
}

export function capitalize(s: string | null): string {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : "";
}

/** Sends one party request; true when it worked. */
export type PartyAction = (body: Record<string, unknown>) => Promise<boolean>;
