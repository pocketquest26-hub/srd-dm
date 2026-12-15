import { createHash } from "node:crypto";

/** The password for the Dragon Character button. Only used on the server. */
const PASSWORD = "PQ26";

export const DRAGON_COOKIE = "pq_dragon";

export function dragonPasswordOk(input: unknown): boolean {
  return typeof input === "string" && input.trim() === PASSWORD;
}

/** The cookie value that proves the password was entered (a hash, not the password). */
export function dragonCookieValue(): string {
  return createHash("sha256").update(`pocketquest-dragon:${PASSWORD}`).digest("hex");
}
