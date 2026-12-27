/** Says which version of the site is live right now, so an old open page can offer to refresh. */
export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(
    { id: process.env.VERCEL_GIT_COMMIT_SHA ?? "dev" },
    { headers: { "Cache-Control": "no-store" } },
  );
}
