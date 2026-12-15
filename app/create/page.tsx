import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import CharacterWizard from "@/components/CharacterWizard";
import DragonWizard from "@/components/DragonWizard";
import { DRAGON_COOKIE, dragonCookieValue } from "@/lib/dragon-gate";

export default async function CreatePage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const { kind } = await searchParams;
  if (kind === "dragon") {
    const jar = await cookies();
    if (jar.get(DRAGON_COOKIE)?.value !== dragonCookieValue()) redirect("/dragon");
    return (
      <main className="min-h-screen bg-neutral-950 text-neutral-100">
        <DragonWizard />
      </main>
    );
  }
  return (
    <main className="min-h-screen bg-neutral-950 text-neutral-100">
      <CharacterWizard initialKind={kind === "monster" ? "monster" : "classic"} />
    </main>
  );
}
