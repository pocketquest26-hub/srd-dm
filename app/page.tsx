import Link from "next/link";
import ContinueQuest from "@/components/ContinueQuest";
import AccountPanel from "@/components/AccountPanel";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-neutral-950 p-8 pb-28">
      <h1 className="text-center text-5xl font-bold text-amber-100">PocketQuest</h1>
      <ContinueQuest />
      <Link
        href="/create"
        className="rounded-xl border border-amber-400/60 px-6 py-3 font-semibold text-amber-100"
      >
        New Character
      </Link>
      <AccountPanel />
      <Link href="/support" className="text-sm font-medium text-amber-200 underline">
        Support PocketQuest
      </Link>
      <Link href="/about" className="text-xs text-neutral-500 underline">
        About and Legal (SRD 5.2.1 attribution)
      </Link>
    </main>
  );
}
