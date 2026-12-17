import Link from "next/link";

export const metadata = { title: "About and Legal - PocketQuest" };

export default function About() {
  return (
    <main className="mx-auto min-h-screen max-w-2xl bg-neutral-950 px-5 py-8 text-neutral-200">
      <h1 className="mb-4 text-3xl font-bold text-amber-100">About and Legal</h1>

      <p className="mb-4 text-sm leading-relaxed text-neutral-300">
        PocketQuest is a text-only, solo Dungeons &amp; Dragons adventure. An AI Dungeon Master tells the story and
        follows the rules of the System Reference Document 5.2.1.
      </p>

      <h2 className="mb-1 mt-6 font-semibold text-amber-100">SRD 5.2.1 attribution</h2>
      <p className="mb-4 text-sm leading-relaxed text-neutral-300">
        This work includes material taken from the System Reference Document 5.2.1 (&quot;SRD 5.2.1&quot;) by Wizards
        of the Coast LLC and available at{" "}
        <a className="underline" href="https://www.dndbeyond.com/srd">
          https://www.dndbeyond.com/srd
        </a>
        . The SRD 5.2.1 is licensed under the Creative Commons Attribution 4.0 International License available at{" "}
        <a className="underline" href="https://creativecommons.org/licenses/by/4.0/legalcode">
          https://creativecommons.org/licenses/by/4.0/legalcode
        </a>
        .
      </p>

      <h2 className="mb-1 mt-6 font-semibold text-amber-100">Not affiliated</h2>
      <p className="mb-4 text-sm leading-relaxed text-neutral-300">
        PocketQuest is an independent fan-made game. It is not made, endorsed, or approved by Wizards of the Coast.
        Dungeons &amp; Dragons and D&amp;D are trademarks of Wizards of the Coast LLC.
      </p>

      <p className="mb-6 text-sm text-neutral-300">
        <Link href="/terms" className="underline">
          Read the User Agreement
        </Link>
        {" · "}
        <Link href="/privacy" className="underline">
          Privacy Policy
        </Link>
      </p>

      <Link href="/" className="text-sm text-amber-200 underline">
        Back to PocketQuest
      </Link>
    </main>
  );
}
