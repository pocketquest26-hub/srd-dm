"use client";

import Link from "next/link";
import { Cinzel } from "next/font/google";
import { useEffect, useState, type CSSProperties } from "react";
import ContinueQuest from "@/components/ContinueQuest";
import AccountPanel from "@/components/AccountPanel";

/** One picture, placed inside a box. Sizes are for the 390px-wide column. */
interface Tile {
  img: string;
  /** Picture width as a percent of the tile (100 = fits the width). */
  zoom: number;
  /** Picture height in px. Leave out to keep the picture's own shape. */
  height?: number;
  x: number;
  y: number;
}

interface Variant {
  id: string;
  top: { img: string; width: number; x: number; y: number };
  /** Space between the title and the buttons, so the top picture shows. */
  gap: number;
  /** Height and fade of the shade over the top picture, so its bottom edge never shows. */
  fade: { height: number; css: string };
  species: Tile;
  hybrid: Tile;
  dragon: Tile;
}

const VARIANTS: Variant[] = [
  {
    id: "ridge",
    top: { img: "bg-cliff", width: 728, x: 22, y: 90 },
    gap: 220,
    fade: { height: 500, css: "linear-gradient(180deg,#06141a 0,#06141a 90px,rgba(6,20,26,0) 180px,rgba(6,20,26,0) 400px,#06141a 490px)" },
    species: { img: "species-a", zoom: 100, x: 50, y: 62 },
    hybrid: { img: "hybrid-a", zoom: 100, x: 50, y: 62 },
    dragon: { img: "dragon-c", zoom: 100, x: 50, y: 40 },
  },
  {
    id: "tavern",
    top: { img: "bg-tavern", width: 390, x: 50, y: -5 },
    gap: 150,
    fade: { height: 400, css: "linear-gradient(180deg,rgba(4,14,18,0.35) 0,rgba(4,14,18,0) 150px,rgba(6,20,26,0) 352px,#06141a 395px)" },
    species: { img: "species-b", zoom: 100, x: 50, y: 62 },
    hybrid: { img: "hybrid-b", zoom: 100, x: 50, y: 62 },
    dragon: { img: "dragon-b2", zoom: 100, height: 160, x: 50, y: 100 },
  },
  {
    id: "dragon-sky",
    top: { img: "bg-dragonsky", width: 928, x: 78, y: 0 },
    gap: 150,
    fade: { height: 560, css: "linear-gradient(180deg,rgba(4,14,18,0.35) 0%,rgba(4,14,18,0.1) 40%,#06141a 100%)" },
    species: { img: "species-a", zoom: 100, x: 50, y: 62 },
    hybrid: { img: "hybrid-b", zoom: 100, x: 50, y: 62 },
    dragon: { img: "dragon-b2", zoom: 100, height: 160, x: 50, y: 100 },
  },
];

const cinzel = Cinzel({ subsets: ["latin"], weight: ["600", "700"] });

const LAST_KEY = "pq-landing-last";

function tileStyle(t: Tile): CSSProperties {
  return {
    backgroundColor: "#0a181c",
    backgroundImage: `url(/landing/${t.img}.jpg)`,
    backgroundRepeat: "no-repeat",
    backgroundPosition: `${t.x}% ${t.y}%`,
    backgroundSize: `${t.zoom}% ${t.height ? `${t.height}px` : "auto"}`,
  };
}

const TILE_BASE =
  "relative flex min-h-[150px] flex-col justify-end overflow-hidden rounded-2xl border text-[#f4e6c8] hover:border-amber-400";
const TILE_SHADE: CSSProperties = {
  background: "linear-gradient(180deg, rgba(5,14,17,0.1) 20%, rgba(5,14,17,0.92) 100%)",
};

/**
 * The home screen. Each visit shows one of three looks, picked at random and
 * never the same one twice in a row on the same device.
 */
export default function HomeScreen({ speciesList }: { speciesList: string }) {
  const [index, setIndex] = useState<number | null>(null);

  useEffect(() => {
    let last = -1;
    try {
      last = Number(localStorage.getItem(LAST_KEY) ?? -1);
    } catch {
      /* private browsing: just pick one */
    }
    const choices = VARIANTS.map((_, i) => i).filter((i) => i !== last);
    const pick = choices[Math.floor(Math.random() * choices.length)];
    try {
      localStorage.setItem(LAST_KEY, String(pick));
    } catch {
      /* ignore */
    }
    setIndex(pick);
  }, []);

  const v = VARIANTS[index ?? 0];

  return (
    <main className="min-h-screen bg-[#06141a] pb-28">
      {/* Hidden for a moment until the look is picked, so it never flashes the wrong one. */}
      <div
        className="relative mx-auto flex w-full max-w-[390px] flex-col items-center gap-[22px] px-5 pb-10 pt-14 transition-opacity duration-300"
        style={{
          opacity: index === null ? 0 : 1,
          backgroundColor: "#06141a",
          backgroundImage: `url(/landing/${v.top.img}.jpg)`,
          backgroundRepeat: "no-repeat",
          backgroundPosition: `${v.top.x}% ${v.top.y}px`,
          backgroundSize: `${v.top.width}px auto`,
        }}
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0"
          style={{
            height: v.fade.height,
            background: v.fade.css,
          }}
        />
        <h1
          className={`${cinzel.className} relative mt-10 text-center text-[42px] font-bold leading-[1.08] text-[#f8e7c0]`}
          style={{ textShadow: "0 3px 20px rgba(0,0,0,0.8)" }}
        >
          Pocket Quest RPG
        </h1>
        <div className="relative flex w-full flex-col items-center gap-2.5" style={{ marginTop: v.gap }}>
          <ContinueQuest />
          <Link
            href="/import"
            className="w-full max-w-[200px] rounded-xl border border-[#8a6a35] bg-[rgba(10,24,28,0.8)] px-4 py-2.5 text-center text-sm font-semibold text-[#f3d9a4] hover:border-amber-400"
          >
            Import A Hero
          </Link>
        </div>
        <section className="relative flex w-full flex-col gap-3" aria-label="Start a new hero">
          <h2 className="mt-1.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#e9c37a]">Start a new hero</h2>
          <Link href="/create?kind=classic" className={`${TILE_BASE} border-[#6b4f27]`} style={tileStyle(v.species)}>
            <div aria-hidden className="absolute inset-0" style={TILE_SHADE} />
            <div className="relative flex flex-col gap-1 px-4 pb-4 pt-3.5">
              <span className={`${cinzel.className} text-[21px] font-bold text-[#f8e7c0]`}>Classic Species</span>
              <span className="text-[13px] leading-snug text-[#d8c9a8]">{speciesList}</span>
            </div>
          </Link>
          <Link href="/create?kind=monster" className={`${TILE_BASE} border-[#6b4f27]`} style={tileStyle(v.hybrid)}>
            <div aria-hidden className="absolute inset-0" style={TILE_SHADE} />
            <div className="relative flex flex-col gap-1 px-4 pb-4 pt-3.5">
              <span className={`${cinzel.className} text-[21px] font-bold text-[#f8e7c0]`}>Monster Hybrid</span>
              <span className="text-[13px] leading-snug text-[#d8c9a8]">
                Mix and match monstrous traits to build a hero that is all your own.
              </span>
            </div>
          </Link>
          <Link href="/dragon" className={`${TILE_BASE} border-dashed border-[#6b4f27]`} style={tileStyle(v.dragon)}>
            <div aria-hidden className="absolute inset-0" style={TILE_SHADE} />
            <div className="relative flex flex-col gap-1 px-4 pb-4 pt-3.5">
              <span className="flex items-center justify-between gap-2">
                <span className={`${cinzel.className} text-[21px] font-bold text-[#f8e7c0]`}>Dragon Character</span>
                <span className="whitespace-nowrap rounded-full border border-[#b9a77f] bg-[rgba(5,14,17,0.6)] px-2 py-0.5 text-[10px] font-semibold tracking-wide text-[#e6d6b4]">
                  COMING SOON
                </span>
              </span>
              <span className="text-[13px] leading-snug text-[#d8c9a8]">
                Take to the sky as a dragon character, growing from a hatchling into an ancient dragon.
              </span>
            </div>
          </Link>
        </section>
        <AccountPanel />
        <div className="relative mt-2.5 flex flex-col items-center gap-2.5 text-[13px]">
          <Link href="/support" className="font-medium text-[#f3d9a4] underline">
            Support PocketQuest
          </Link>
          <Link href="/help" className="font-medium text-[#f3d9a4] underline">
            Help
          </Link>
          <Link href="/about" className="text-xs text-[#a99f87] underline">
            About and Legal (SRD 5.2.1 attribution)
          </Link>
          <div className="flex gap-4 text-xs text-[#a99f87]">
            <Link href="/terms" className="underline">
              User Agreement
            </Link>
            <Link href="/privacy" className="underline">
              Privacy Policy
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
