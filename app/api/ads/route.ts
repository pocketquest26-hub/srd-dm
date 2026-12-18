/**
 * app/api/ads/route.ts
 *
 * Watch an ad, get tokens. The ad itself is a standard VAST video tag served by the advertiser's
 * own ad server, so the advertiser counts every start and finish on their side. This route keeps
 * our matching log (ad_views) and grants tokens only for a finished view.
 *
 * POST { op: "start" }                         -> { viewId, tagUrl, test }
 * POST { op: "complete", viewId, duration }    -> { tokens, balance }
 * POST { op: "abandon", viewId }               -> {}
 * GET  ?month=YYYY-MM (owner only)             -> monthly report to compare with the advertiser's count
 */

import { NextResponse } from "next/server";
import { adminClient } from "@/lib/stripe";
import { readStatus, signedIn } from "@/lib/token-server";
import { AD_TOKENS } from "@/lib/tokens";

export const runtime = "nodejs";

/** Google's public sample ad (a test video). Used until the advertiser's tag is set in AD_VAST_TAG_URL. */
const SAMPLE_TAG =
  "https://pubads.g.doubleclick.net/gampad/ads?iu=/21775744923/external/single_ad_samples&sz=640x480&cust_params=sample_ct%3Dlinear&ciu_szs=300x250%2C728x90&gdfp_req=1&output=vast&unviewed_position_start=1&env=vp&impl=s&correlator=";

/** A view must last at least this long, and close to the ad's own length, to count. */
const MIN_SECONDS = 5;
const SLACK_SECONDS = 2;

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

function adSource(): { tagUrl: string; source: string; sample: boolean } {
  const tag = process.env.AD_VAST_TAG_URL?.trim();
  if (tag) return { tagUrl: tag, source: process.env.AD_SOURCE_NAME?.trim() || "direct", sample: false };
  return { tagUrl: SAMPLE_TAG, source: "google-sample", sample: true };
}

export async function POST(request: Request) {
  const who = await signedIn(request);
  if (!who) return fail("You are signed out. Reload the page.", 401);
  if (who.user.is_anonymous || !who.user.email) return fail("Make an account first (Save your account on the home page) to earn tokens from ads.", 403);
  const admin = adminClient();
  if (!admin) return fail("Ads are not set up on the server yet.", 500);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return fail("Bad request.", 400);
  }

  if (body.op === "start") {
    const { tagUrl, source, sample } = adSource();
    const status = await readStatus(who.supabase);
    // Owner and sample-ad views are tests: logged, but never billed to an advertiser.
    const isTest = sample || Boolean(status?.is_owner);
    // Only one ad at a time: any earlier unfinished view is closed.
    await admin.from("ad_views").update({ status: "abandoned" }).eq("user_id", who.user.id).eq("status", "started");
    const { data, error } = await admin.from("ad_views").insert({ user_id: who.user.id, ad_source: source, is_test: isTest }).select("id").single();
    if (error || !data) return fail("Could not start the ad. Please try again.", 500);
    // A fresh correlator stops browsers and ad servers from caching the ad response.
    const url = tagUrl.includes("correlator=") ? tagUrl.replace(/correlator=[^&]*/, `correlator=${Date.now()}`) : tagUrl;
    return NextResponse.json({ viewId: (data as { id: string }).id, tagUrl: url, test: isTest });
  }

  const viewId = typeof body.viewId === "string" ? body.viewId : "";
  const { data: view } = await admin.from("ad_views").select("*").eq("id", viewId).eq("user_id", who.user.id).maybeSingle();
  if (!view) return fail("That ad view was not found.", 404);
  const v = view as { id: string; status: string; started_at: string };

  if (body.op === "abandon") {
    if (v.status === "started") await admin.from("ad_views").update({ status: "abandoned" }).eq("id", v.id);
    return NextResponse.json({});
  }

  if (body.op === "complete") {
    if (v.status !== "started") return fail("This ad was already counted.", 409);
    const duration = typeof body.duration === "number" && Number.isFinite(body.duration) ? Math.max(0, Math.min(600, body.duration)) : 0;
    const elapsed = (Date.now() - Date.parse(v.started_at)) / 1000;
    if (duration < MIN_SECONDS || elapsed + SLACK_SECONDS < duration) {
      await admin.from("ad_views").update({ status: "abandoned" }).eq("id", v.id);
      return fail("The ad did not finish, so no tokens this time.", 400);
    }
    const { data: done } = await admin
      .from("ad_views")
      .update({ status: "completed", completed_at: new Date().toISOString(), duration_seconds: Math.round(duration * 10) / 10, tokens_granted: AD_TOKENS })
      .eq("id", v.id)
      .eq("status", "started")
      .select("id")
      .maybeSingle();
    if (!done) return fail("This ad was already counted.", 409);
    const { data: grant } = await admin.rpc("grant_tokens", { p_user: who.user.id, p_amount: AD_TOKENS, p_reason: "ad_view", p_ref: v.id });
    const balance = (grant as { balance?: number } | null)?.balance;
    return NextResponse.json({ tokens: AD_TOKENS, balance: typeof balance === "number" ? balance : null });
  }

  return fail("Unknown request.", 400);
}

/** Owner-only monthly report: completed views by ad source, to match against the advertiser's own count. */
export async function GET(request: Request) {
  const who = await signedIn(request);
  if (!who) return fail("You are signed out.", 401);
  const status = await readStatus(who.supabase);
  if (!status?.is_owner) return fail("Only the owner can see the ad report.", 403);
  const admin = adminClient();
  if (!admin) return fail("Ads are not set up on the server yet.", 500);
  const month = new URL(request.url).searchParams.get("month") ?? new Date().toISOString().slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(month)) return fail("Use month=YYYY-MM.", 400);
  const start = new Date(`${month}-01T00:00:00Z`);
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1));
  const { data } = await admin
    .from("ad_views")
    .select("ad_source, is_test, status")
    .gte("started_at", start.toISOString())
    .lt("started_at", end.toISOString())
    .limit(100000);
  const report: Record<string, { started: number; completed: number; testCompleted: number }> = {};
  for (const r of (data ?? []) as { ad_source: string; is_test: boolean; status: string }[]) {
    const row = (report[r.ad_source] ??= { started: 0, completed: 0, testCompleted: 0 });
    row.started += 1;
    if (r.status === "completed") {
      if (r.is_test) row.testCompleted += 1;
      else row.completed += 1;
    }
  }
  return NextResponse.json({ month, timezone: "UTC", bySource: report, note: "completed = billable finished views (owner and sample-ad views excluded)" });
}
