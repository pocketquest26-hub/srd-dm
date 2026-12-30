import type { Metadata } from "next";
import ConfirmEmail from "@/components/ConfirmEmail";

export const metadata: Metadata = { title: "Confirm your email | PocketQuest", robots: { index: false } };

/** Where the links in our emails lead. */
export default function ConfirmPage() {
  return (
    <main className="mx-auto max-w-sm px-4 py-10 text-neutral-100">
      <ConfirmEmail />
    </main>
  );
}
