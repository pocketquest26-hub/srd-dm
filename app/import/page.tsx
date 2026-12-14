import HeroImport from "@/components/HeroImport";

export const metadata = { title: "Import A Hero | PocketQuest" };

export default function ImportPage() {
  return (
    <main className="min-h-screen bg-neutral-950 text-neutral-100">
      <HeroImport />
    </main>
  );
}
