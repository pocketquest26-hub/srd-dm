import Link from "next/link";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-neutral-950 p-8">
      <h1 className="text-center text-5xl font-bold text-amber-100">PocketQuest</h1>
      <Link
        href="/create"
        className="rounded-xl bg-amber-400 px-6 py-3 font-bold text-neutral-950"
      >
        Create a character
      </Link>
    </main>
  );
}