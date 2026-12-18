"use client";

import { narrationParts } from "@/components/party/partyClient";

/** Story text with rolls shown as small highlighted chips. */
export default function Narration({ text, className = "" }: { text: string; className?: string }) {
  return (
    <p className={`whitespace-pre-wrap leading-relaxed ${className}`}>
      {narrationParts(text).map((p, i) =>
        p.roll ? (
          <span key={i} className="mx-0.5 inline-block rounded-md bg-amber-400/15 px-1.5 py-0.5 font-mono text-[0.85em] text-amber-200">
            {p.text}
          </span>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </p>
  );
}
