import Link from "next/link";
import { SUPPORT_URL } from "@/lib/support";

export const metadata = { title: "Support PocketQuest" };

export default function Support() {
  return (
    <main className="mx-auto min-h-screen max-w-xl bg-neutral-950 px-5 py-8 text-neutral-200">
      <Link href="/" className="text-xs text-neutral-500 underline">
        Back to PocketQuest
      </Link>
      <h1 className="mb-3 mt-4 text-3xl font-bold text-amber-100">Support PocketQuest</h1>
      <p className="mb-3 text-sm leading-relaxed text-neutral-300">
        PocketQuest is a solo, text-only adventure run by an AI Dungeon Master. Every story costs real money to
        run, for the AI that writes it and for the servers that keep your characters safe. If you enjoy the game
        and want to help keep it going and growing, you can chip in.
      </p>
      <p className="mb-5 text-sm leading-relaxed text-neutral-300">
        Support is completely optional. The game stays playable without it.
      </p>

      {SUPPORT_URL ? (
        <a
          href={SUPPORT_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="block rounded-xl bg-amber-400 px-6 py-4 text-center text-lg font-bold text-neutral-950"
        >
          Support the project
        </a>
      ) : (
        <p className="rounded-xl border border-neutral-700 bg-neutral-900 p-4 text-center text-sm text-neutral-400">
          The support link is coming soon. Thank you for the thought!
        </p>
      )}

      <p className="mt-5 text-xs leading-relaxed text-neutral-500">
        Support is a voluntary gift. It is not a purchase, it does not give you ownership of or rights in the game,
        its characters, or its stories, and it is not tax-deductible. Payments are handled by a third-party service
        under its own terms. See the{" "}
        <Link href="/terms" className="underline">
          User Agreement
        </Link>
        .
      </p>
    </main>
  );
}
