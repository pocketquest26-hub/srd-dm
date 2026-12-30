import Link from "next/link";

export const metadata = { title: "Help - PocketQuest" };

const EMAIL = "support.pocketquestrpg@gmail.com";

export default function Help() {
  return (
    <main className="mx-auto min-h-screen max-w-xl bg-neutral-950 px-5 py-8 text-neutral-200">
      <Link href="/" className="text-xs text-neutral-500 underline">
        Back to PocketQuest
      </Link>
      <h1 className="mb-3 mt-4 text-3xl font-bold text-amber-100">Help</h1>
      <p className="mb-4 text-sm leading-relaxed text-neutral-300">
        Stuck, found a bug, have a question about your account, or want to tell us what you think? Send us an
        email and we will get back to you as soon as we can.
      </p>
      <a
        href={`mailto:${EMAIL}`}
        className="block rounded-xl bg-amber-400 px-6 py-4 text-center text-base font-bold text-neutral-950"
      >
        {EMAIL}
      </a>
      <p className="mt-4 text-xs leading-relaxed text-neutral-500">
        To help us fix a problem quickly, tell us the email you sign in with, the name of your character, and what
        happened. Never send your password.
      </p>
    </main>
  );
}
