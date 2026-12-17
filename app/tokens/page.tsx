import Link from "next/link";
import { PLACEHOLDER_TOKENS } from "@/lib/tokens";

export const metadata = { title: "Tokens - PocketQuest" };

function Soon() {
  return <span className="shrink-0 rounded-full border border-neutral-600 px-2 py-0.5 text-xs text-neutral-400">Coming soon</span>;
}

export default function Tokens() {
  return (
    <main className="mx-auto min-h-screen max-w-xl bg-neutral-950 px-5 py-8 text-neutral-200">
      <Link href="/" className="text-xs text-neutral-500 underline">
        Back to PocketQuest
      </Link>
      <h1 className="mb-1 mt-4 text-3xl font-bold text-amber-100">Tokens</h1>
      <p className="mb-5 text-sm leading-relaxed text-neutral-300">
        Tokens pay for the Dungeon Master&apos;s turns. This page is a preview: none of the options below work yet, and the
        balance is a placeholder.
      </p>

      <section className="mb-5 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-amber-200">Your tokens</p>
        <p className="mt-1 text-3xl font-bold text-amber-100">{PLACEHOLDER_TOKENS}</p>
      </section>

      <section className="mb-5 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-amber-100">Watch an ad, get free tokens</h2>
          <Soon />
        </div>
        <p className="mt-2 text-sm text-neutral-400">Short ads you can watch for free tokens will appear here.</p>
        <p className="mt-2 text-xs text-neutral-500">
          Ad disclosure: watching is always optional. Ads come from third-party ad companies, which may collect device information such as
          your IP address and advertising ID. See the{" "}
          <Link href="/privacy" className="underline">
            Privacy Policy
          </Link>
          .
        </p>
        <button type="button" disabled className="mt-3 w-full rounded-xl border border-neutral-700 px-4 py-3 text-sm font-semibold text-neutral-500">
          Watch an ad
        </button>
      </section>

      <section className="mb-5 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-amber-100">Subscriptions</h2>
          <Soon />
        </div>
        <p className="mt-2 text-sm text-neutral-400">Monthly plans that give you tokens every month, starting from $2.99. Cancel before your renewal day to avoid the next charge.</p>
        <button type="button" disabled className="mt-3 w-full rounded-xl border border-neutral-700 px-4 py-3 text-sm font-semibold text-neutral-500">
          See plans
        </button>
      </section>

      <section className="mb-5 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-amber-100">Buy tokens</h2>
          <Soon />
        </div>
        <p className="mt-2 text-sm text-neutral-400">One-time token packs. No subscription needed. All token purchases are final.</p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {["$4.99", "$9.99", "$19.99"].map((price) => (
            <button key={price} type="button" disabled className="rounded-xl border border-neutral-700 px-2 py-3 text-sm font-semibold text-neutral-500">
              {price}
            </button>
          ))}
        </div>
      </section>
      <p className="text-xs text-neutral-500">
        See the{" "}
        <Link href="/terms" className="underline">
          User Agreement
        </Link>{" "}
        for token and subscription terms.
      </p>
    </main>
  );
}
