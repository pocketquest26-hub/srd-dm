import HomeScreen from "@/components/HomeScreen";
import { CLASSIC_SPECIES_IDS, SPECIES } from "@/lib/srd-data";

export default function Home() {
  return <HomeScreen speciesList={CLASSIC_SPECIES_IDS.map((id) => SPECIES[id].name).join(", ")} />;
}
