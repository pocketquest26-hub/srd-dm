import { NextResponse } from "next/server";
import { DRAGON_COOKIE, dragonCookieValue, dragonPasswordOk } from "@/lib/dragon-gate";

export const runtime = "nodejs";

export async function POST(req: Request) {
  let body: unknown = null;
  try {
    body = await req.json();
  } catch {
    body = null;
  }
  const password = typeof body === "object" && body !== null ? (body as { password?: unknown }).password : undefined;
  if (!dragonPasswordOk(password)) {
    return NextResponse.json({ ok: false, error: "That is not the password." }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(DRAGON_COOKIE, dragonCookieValue(), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return res;
}
