import Link from "next/link";
import { TERMS_VERSION } from "@/lib/terms";

export const metadata = { title: "User Agreement - PocketQuest" };

const sections: { title: string; body: string[] }[] = [
  {
    title: "1. This is a work of fiction",
    body: [
      "PocketQuest is a game. Every character, place, creature, event, and story in it is fictional. Any likeness to any real person, living or dead, or to any fictional character, setting, or story from any book, book series, game, film, or other work, is purely coincidental and unintended.",
    ],
  },
  {
    title: "2. Stories are written by an AI",
    body: [
      "The Dungeon Master in PocketQuest is an artificial intelligence. It can make mistakes, say unexpected things, or misapply a rule. Nothing it writes is advice of any kind, and nothing in the game is a statement of fact about the real world.",
    ],
  },
  {
    title: "3. Who owns what is created in the app",
    body: [
      "All characters, stories, scenes, non-player characters, places, plots, and other material created or generated in PocketQuest, including the Dungeon Master's narration and the characters and stories that come out of your play, are the intellectual property of the owner of PocketQuest (the \"Owner\").",
      "The Owner may use, copy, change, publish, and sell this material, including in commercial works, at any time, without asking you, paying you, or giving you credit.",
      "For anything you type into the game yourself (character names, backstories, descriptions, and messages), you give the Owner a permanent, worldwide, royalty-free license to use it in the same ways. Do not enter anything you want to keep for yourself.",
      "The rules content of the System Reference Document 5.2.1 is not claimed by the Owner. It remains licensed under the Creative Commons Attribution 4.0 International License (see the About page).",
    ],
  },
  {
    title: "4. Not affiliated with Wizards of the Coast",
    body: [
      "PocketQuest is an independent fan-made game that uses the SRD 5.2.1. It is not made, endorsed, or approved by Wizards of the Coast. Dungeons & Dragons and D&D are trademarks of Wizards of the Coast LLC.",
    ],
  },
  {
    title: "5. Your account and how you use the app",
    body: [
      "Keep your password private. You are responsible for what happens under your account.",
      "Do not use the game to break the law, to harass or harm others, or to attack or overload the service. Do not enter private information about real people, and do not enter passwords, payment details, or other sensitive information of your own.",
      "The Owner may suspend or remove accounts and content that break these rules.",
    ],
  },
  {
    title: "6. What we store and who processes it",
    body: [
      "We store your email address, your characters, and your game history so you can play on any device. To write the story, the text of your game (including your character and your messages) is sent to an AI service provided by Anthropic. Your data is kept with our hosting and database providers.",
    ],
  },
  {
    title: "7. No promises",
    body: [
      "PocketQuest is provided \"as is\", without warranties of any kind. It may change, stop working, or be shut down at any time, and saved characters or stories may be lost. To the fullest extent allowed by law, the Owner is not liable for any loss or damage that comes from using the game.",
    ],
  },
  {
    title: "8. Supporting the project",
    body: [
      "Supporting PocketQuest with money is optional and is a voluntary gift to help cover its costs. It is not a purchase, it does not give you any ownership of or rights in the game, its characters, or its stories, and it is not tax-deductible. Payments are handled by a third-party service under its own terms.",
    ],
  },
  {
    title: "9. Changes",
    body: [
      "This agreement may be updated. Continuing to use PocketQuest after an update means you accept the new version.",
    ],
  },
];

export default function Terms() {
  return (
    <main className="mx-auto min-h-screen max-w-2xl bg-neutral-950 px-5 py-8 text-neutral-200">
      <h1 className="mb-1 text-3xl font-bold text-amber-100">User Agreement</h1>
      <p className="mb-6 text-xs text-neutral-500">Version {TERMS_VERSION}</p>
      <p className="mb-6 text-sm text-neutral-300">
        By creating a PocketQuest account you agree to the following.
      </p>
      {sections.map((s) => (
        <section key={s.title} className="mb-5">
          <h2 className="mb-1 font-semibold text-amber-100">{s.title}</h2>
          {s.body.map((p) => (
            <p key={p} className="mb-2 text-sm leading-relaxed text-neutral-300">
              {p}
            </p>
          ))}
        </section>
      ))}
      <Link href="/" className="text-sm text-amber-200 underline">
        Back to PocketQuest
      </Link>
    </main>
  );
}
