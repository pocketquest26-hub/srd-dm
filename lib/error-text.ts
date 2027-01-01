/** What to tell a player when their connection dropped, instead of the browser's "Failed to fetch". */
export const CONNECTION_DROPPED = "Your connection dropped. Wait a few seconds, then refresh the page.";

const NETWORK = /failed to fetch|load failed|networkerror|network request failed|network error|fetch failed|the internet connection appears to be offline/i;

/** True for the errors a browser throws when the connection drops. */
export function isNetworkError(e: unknown): boolean {
  if (e instanceof Error) return NETWORK.test(e.message) || (e.name === "TypeError" && NETWORK.test(e.message));
  return typeof e === "string" && NETWORK.test(e);
}

/** A message fit to show a player: a dropped connection gets the plain wording, anything else keeps its own message. */
export function errText(e: unknown, fallback = "Something went wrong."): string {
  if (isNetworkError(e)) return CONNECTION_DROPPED;
  return e instanceof Error ? e.message : fallback;
}
