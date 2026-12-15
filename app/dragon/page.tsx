import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import DragonGate from "@/components/DragonGate";
import { DRAGON_COOKIE, dragonCookieValue } from "@/lib/dragon-gate";

export default async function DragonPage() {
  const jar = await cookies();
  if (jar.get(DRAGON_COOKIE)?.value === dragonCookieValue()) redirect("/create?kind=dragon");
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-neutral-950 p-8">
      <DragonGate />
      <Link href="/" className="text-sm text-amber-200 underline">
        Back to the start
      </Link>
    </main>
  );
}
