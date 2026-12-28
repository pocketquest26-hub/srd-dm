import CharacterWizard from "@/components/CharacterWizard";
import DragonWizard from "@/components/DragonWizard";

export default async function CreatePage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const { kind } = await searchParams;
  if (kind === "dragon") {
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
