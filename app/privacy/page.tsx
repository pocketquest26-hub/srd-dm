import Link from "next/link";

export const metadata = { title: "Privacy Policy - PocketQuest" };

const UPDATED = "2026-12-17";

const sections: { title: string; body: string[] }[] = [
  {
    title: "1. Who we are",
    body: [
      "PocketQuest is a text-only solo adventure game run by an AI Dungeon Master. It is operated by the Owner of PocketQuest in North Carolina, USA. This policy explains what information we collect, why, who handles it, and the choices you have. It goes with the User Agreement.",
    ],
  },
  {
    title: "2. What we collect",
    body: [
      "Account information: your email address and a password. Your password is handled by our login provider and stored in a scrambled (hashed) form. We cannot read it. If you play as a guest, we create an account without an email, tied to the browser you are using.",
      "Game information: your characters, campaigns, the messages you type, the stories the Dungeon Master writes, and portraits made for your characters.",
      "Purchase information (when payments launch): what you bought and when. Card details are entered with our payment provider and are never seen or stored by PocketQuest.",
      "Technical information: your IP address, device and browser type, and basic logs of requests and errors, collected by our hosting provider so the service works and stays secure. We also use privacy-friendly visit counting (page views and visitor totals, without cookies or tracking you across other sites) to see how the site is used.",
      "Cookies and similar storage: we use your browser's storage to keep you signed in and to remember small settings. We do not use cookies for tracking you across other sites. Ads, when they launch, may add their own (see section 5).",
    ],
  },
  {
    title: "3. How we use it",
    body: [
      "To run the game, save your characters and stories, and let you play on any device. To write the story with an AI. To keep the service secure, fix problems, and prevent abuse. To handle payments and token balances. To answer your questions. To understand how much the service costs and how it is used, in a general way.",
      "We do not sell your personal information for money.",
    ],
  },
  {
    title: "4. Who handles your information",
    body: [
      "Supabase: our database and login provider. It stores your account, characters, campaigns, messages, and portrait images.",
      "Vercel: our website host. It receives your IP address and technical request information.",
      "Anthropic: the AI service that writes the story. The text of your game (your character, your messages, and recent story) is sent to it for each turn. We do not intentionally send your email address or password.",
      "Resend: sends our account emails, such as confirming your email address or resetting your password. It receives your email address and the message.",
      "An image service: when you ask for a character portrait, a text description of your character is sent to an image generation service, and the picture comes back and is stored for you.",
      "A payment provider (when payments launch): handles cards and billing under its own policy.",
      "We may also share information if the law requires it, to protect people or the service, or if PocketQuest is sold or transferred to someone else. Each provider handles information under its own terms and privacy policy.",
    ],
  },
  {
    title: "5. Ads",
    body: [
      "PocketQuest may show ads or offer optional ads in exchange for free tokens. Ads come from third-party advertising companies. They may collect or receive your device or advertising ID, IP address, general location, and which ads you view or tap, and may use cookies or similar technology to show ads and measure results. They handle that information under their own policies. Where the law requires it, we will ask for your choice before ads that use tracking, and we will update this policy when ads launch.",
    ],
  },
  {
    title: "6. How long we keep it",
    body: [
      "We keep your account, characters, and game history until you delete your account. Technical logs are kept for a short time. Records of payments are kept as long as the law or our accounting needs them. Deleted data may remain in backups for a short period before it is erased.",
    ],
  },
  {
    title: "7. Your choices and deleting your account",
    body: [
      "You can delete your account yourself at any time: sign in, then use the \"Delete your account\" link on the home page. This permanently removes your login, characters, campaigns, and game history. It cannot be undone.",
      "To stop people from collecting free sign-up or share rewards over and over, we keep a scrambled (hashed) record of email addresses that have ever signed up. It cannot be turned back into your email address, and it stays after an account is deleted. It is used only to check for repeat sign-ups.",
      "You can also ask us about the information we hold about you, or ask for a correction or deletion, by emailing support.pocketquestrpg@gmail.com. Depending on where you live, you may have extra rights over your personal information, and we will respect them where the law applies.",
      "You can clear your browser's storage at any time, but you will be signed out.",
    ],
  },
  {
    title: "8. Children",
    body: [
      "PocketQuest is not for children under 13, and we do not knowingly collect information from them. If you believe a child under 13 has an account, contact us and we will delete it. Only adults may buy tokens or subscriptions.",
    ],
  },
  {
    title: "9. Security",
    body: [
      "We use reputable providers and sensible safeguards to protect your information, such as encrypted connections. No system is perfectly secure, and we cannot promise it will never be breached. Please do not type passwords, payment details, or other sensitive information into the game.",
    ],
  },
  {
    title: "10. Where it is processed",
    body: [
      "PocketQuest is operated from the United States, and our providers may process information in the United States and other countries.",
    ],
  },
  {
    title: "11. Changes and contact",
    body: [
      "We may update this policy. The date at the top shows when it last changed. For questions and requests, email support.pocketquestrpg@gmail.com.",
    ],
  },
];

export default function Privacy() {
  return (
    <main className="mx-auto min-h-screen max-w-2xl bg-neutral-950 px-5 py-8 text-neutral-200">
      <h1 className="mb-1 text-3xl font-bold text-amber-100">Privacy Policy</h1>
      <p className="mb-6 text-xs text-neutral-500">Last updated {UPDATED}</p>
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
        <Link href="/terms" className="underline">
          Read the User Agreement
        </Link>
      </p>
      <Link href="/" className="text-sm text-amber-200 underline">
        Back to PocketQuest
      </Link>
    </main>
  );
}
