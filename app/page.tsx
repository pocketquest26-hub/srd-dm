import Link from "next/link";
import ContinueQuest from "@/components/ContinueQuest";
import AccountPanel from "@/components/AccountPanel";
import { CLASSIC_SPECIES_IDS, SPECIES } from "@/lib/srd-data";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-neutral-950 p-8 pb-28">
      <h1 className="text-center text-5xl font-bold text-amber-100">PocketQuest</h1>
      <ContinueQuest />
      <Link
        href="/import"
        className="-mt-3 w-full max-w-[200px] rounded-xl border border-amber-900 bg-stone-900 px-4 py-2 text-center text-sm font-semibold text-amber-100 hover:border-amber-400"
      >
        Import A Hero
      </Link>
      <section className="flex w-full max-w-sm flex-col gap-3" aria-label="Start a new hero">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-amber-200">Start a new hero</h2>
        <Link
          href="/create?kind=classic"
          className="flex min-h-[104px] flex-col gap-1.5 rounded-2xl border border-amber-900 bg-stone-900 px-5 py-4 hover:border-amber-400"
        >
          <span className="text-xl font-bold text-amber-100">Classic Species</span>
          <span className="text-sm leading-snug text-stone-300">
            {CLASSIC_SPECIES_IDS.map((id) => SPECIES[id].name).join(", ")}
          </span>
        </Link>
        <Link
          href="/create?kind=monster"
          className="flex min-h-[104px] flex-col gap-1.5 rounded-2xl border border-amber-900 bg-stone-900 px-5 py-4 hover:border-amber-400"
        >
          <span className="text-xl font-bold text-amber-100">Monster Hybrid</span>
          <span className="text-sm leading-snug text-stone-300">
            Mix and match monstrous traits to build a hero that is all your own.
          </span>
        </Link>
        <div className="relative">
          <Link
            href="/dragon"
            className="flex min-h-[104px] flex-col gap-1.5 rounded-2xl border border-amber-900 bg-stone-900 px-5 py-4 hover:border-amber-400"
          >
            <span className="text-xl font-bold text-amber-100">Dragon Character</span>
            <span className="text-sm leading-snug text-stone-300">Take to the sky as a dragon character, growing from a hatchling into an ancient dragon.</span>
          </Link>
          <Link
            href="/tokens"
            className="absolute right-4 top-4 rounded-full border border-amber-400 bg-amber-900/40 px-2.5 py-0.5 text-[11px] font-bold text-amber-100 hover:bg-amber-800/60"
          >
            $1.99 Subscription
          </Link>
        </div>
      </section>
      <AccountPanel />
      <Link href="/support" className="text-sm font-medium text-amber-200 underline">
        Support PocketQuest
      </Link>
      <Link href="/about" className="text-xs text-neutral-500 underline">
        About and Legal (SRD 5.2.1 attribution)
      </Link>
      <div className="flex gap-4 text-xs text-neutral-500">
        <Link href="/terms" className="underline">
          User Agreement
        </Link>
        <Link href="/privacy" className="underline">
          Privacy Policy
        </Link>
      </div>
    </main>
  );
}
