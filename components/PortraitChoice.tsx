"use client";

interface Props {
  oldUrl: string | null;
  newUrl: string;
  busy: boolean;
  message: string | null;
  note: string;
  onKeepNew: () => void;
  onKeepOld: () => void;
}

/** Shows the old and the new portrait side by side and lets the player keep either one. */
export default function PortraitChoice({ oldUrl, newUrl, busy, message, note, onKeepNew, onKeepOld }: Props) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-neutral-700 bg-neutral-900 p-5 text-neutral-100">
        <p className="text-base font-semibold">Which portrait do you want to keep?</p>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className="text-center">
            <p className="mb-1 text-xs font-semibold text-neutral-300">Old</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {oldUrl && <img src={oldUrl} alt="Old portrait" className="max-h-64 w-full rounded-xl border border-neutral-700 object-cover" />}
          </div>
          <div className="text-center">
            <p className="mb-1 text-xs font-semibold text-amber-200">New</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={newUrl} alt="New portrait" className="max-h-64 w-full rounded-xl border border-amber-700 object-cover" />
          </div>
        </div>
        <p className="mt-3 text-xs text-neutral-400">{note}</p>
        {message && <p className="mt-2 text-xs text-red-300">{message}</p>}
        <div className="mt-4 flex gap-2">
          <button type="button" disabled={busy} onClick={onKeepOld} className="flex-1 rounded-xl border border-neutral-600 px-4 py-2 font-semibold disabled:opacity-50">
            Keep old
          </button>
          <button type="button" disabled={busy} onClick={onKeepNew} className="flex-1 rounded-xl bg-amber-400 px-4 py-2 font-bold text-neutral-950 disabled:opacity-50">
            {busy ? "Saving..." : "Keep new"}
          </button>
        </div>
      </div>
    </div>
  );
}
