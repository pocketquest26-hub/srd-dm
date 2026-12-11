import CharacterWizard from "@/components/CharacterWizard";

export default async function CreatePage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const { kind } = await searchParams;
  return (
    <main className="min-h-screen bg-neutral-950 text-neutral-100">
      <CharacterWizard initialKind={kind === "monster" ? "monster" : "classic"} />
    </main>
  );
}
