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
    title: "8. Donations",
    body: [
      "Donations to PocketQuest are a voluntary gift to help cover its costs. A donation is a gift, not a purchase. It does not give you any ownership of or rights in the game, its characters, or its stories, and it is not tax-deductible. Payments are handled by a third-party service under its own terms.",
    ],
  },
  {
    title: "9. Tokens and purchases",
    body: [
      "Some features of PocketQuest use tokens. You may get tokens for free (for example when you sign up or by watching an ad) or buy them. Tokens are very inexpensive, so token purchases are generally final. Tokens do not expire. Except as described in this section, tokens and token packs cannot be refunded, returned, exchanged, or turned into cash.",
      "Share rewards: you may get free tokens when a new player joins PocketQuest through your personal link, and the new player may get tokens too. A reward is given only once per person, and only to a new account with a real email address. We keep a scrambled record of email addresses that have signed up, even after an account is deleted, so a person cannot collect sign-up or share rewards more than once. We may limit, refuse, or take back rewards that come from fake accounts or other abuse.",
      "Tokens have no cash value, belong to your account only, and cannot be sold, traded, or transferred to anyone else. If your account is closed for breaking these rules, any tokens on it are lost. If you delete your own account, any tokens on it are deleted with it.",
      "Prices, pack sizes, and how many tokens a feature costs can change. A change does not affect tokens you already have. Payments are handled by Stripe under its own terms, and PocketQuest does not see or store your card number. For purchases made through checkout, Stripe (through its Link service) is the seller of record. It collects and pays any sales tax, answers payment questions and disputes, and may issue a refund in some cases, for example within a set time after purchase or where consumer-protection law requires it, such as a cooling-off period. If Stripe or the law gives you a refund right, that right applies. If a purchase is refunded, the tokens from it may be removed from your account.",
      "Token purchases and subscriptions may not be available yet. These terms apply once they are. Nothing in this agreement takes away any right you have under the law that cannot be waived.",
    ],
  },
  {
    title: "10. Subscriptions, billing, and cancellation",
    body: [
      "A subscription renews every month on the same day of the month that you first subscribed. If your renewal day does not exist in a month (for example, you subscribed on the 31st and the month has 30 days, or you subscribed on the 29th, 30th, or 31st and the month is February), it renews on the last day of that month.",
      "Your subscription tokens are added to your account on each renewal day, when the month's charge is made.",
      "You can cancel at any time before your next renewal day, and you will not be charged again. If you cancel on or after your renewal day, or you miss it, you will still be billed for that month, and your subscription simply ends and does not renew the next month. A month that has already been billed is generally not refunded, except as described in section 9.",
      "If a payment fails, we may pause or end your subscription. We may change subscription prices and token amounts with notice before your next renewal. Payments are handled by Stripe under its own terms (see section 9).",
      "Dragon Access is a monthly subscription that lets you create and play dragon characters. It can be bought on its own or added to a monthly token plan. New players may be offered one free 7-day trial of Dragon Access, which needs an account with a confirmed email but no payment card. The trial ends by itself and never turns into a paid subscription. Turns still use tokens during the trial. If your Dragon Access or trial ends, you cannot open or play your dragon characters, but they stay saved on your account and become available again if you subscribe again. Deleting your account removes them for good.",
    ],
  },
  {
    title: "11. Ads",
    body: [
      "PocketQuest may show ads, or offer ads you can choose to watch in exchange for free tokens. Watching an ad is always optional. Ads are provided by third-party advertising companies, which may collect information from your device (such as your device or advertising ID, IP address, and which ads you view) under their own policies. PocketQuest does not control the ads and does not endorse the products they promote. See the Privacy Policy for more.",
    ],
  },
  {
    title: "12. Age",
    body: [
      "You must be at least 13 years old to use PocketQuest. If you are under 18, you need a parent or guardian's permission, and you may buy tokens or a subscription only with a parent or guardian's permission.",
    ],
  },
  {
    title: "13. Deleting your account",
    body: [
      "You can delete your account at any time from the account area on the home page, using the \"Delete your account\" link while signed in. Deleting your account permanently removes your login, characters, campaigns, and game history, and it cannot be undone. It also cancels any subscription right away, so you are not billed again. Anything you have already given us a license to use under section 3 (such as stories already created) does not have to be removed from material the Owner has already published or used.",
    ],
  },
  {
    title: "14. Governing law",
    body: [
      "This agreement is governed by the laws of the State of North Carolina, USA, without regard to its conflict-of-law rules. Any dispute about it or about PocketQuest will be brought in the state or federal courts located in North Carolina, and you agree to those courts.",
    ],
  },
  {
    title: "15. Contact",
    body: [
      "Email support.pocketquestrpg@gmail.com with questions, account help, and copyright or other takedown requests.",
    ],
  },
  {
    title: "16. Changes",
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
      <p className="mb-4 text-sm text-neutral-300">
        <Link href="/privacy" className="underline">
          Read the Privacy Policy
        </Link>
      </p>
      <Link href="/" className="text-sm text-amber-200 underline">
        Back to PocketQuest
      </Link>
    </main>
  );
}
