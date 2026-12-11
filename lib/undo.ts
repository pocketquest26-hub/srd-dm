/**
 * lib/undo.ts
 *
 * Lets the player redo the latest Dungeon Master turn. Before each turn the game keeps a copy of the
 * character sheet and notes; redoing puts that copy back and asks the DM to write the turn again.
 * A fingerprint of the state right after the turn keeps a redo from wiping out anything the player
 * changed afterwards (a level-up, a spell swap, selling an item).
 */

import type { CampaignNotes, PlaySheet, UndoSnapshot } from "@/lib/campaign";

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (typeof value === "object" && value !== null) {
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) {
      const v = (value as Record<string, unknown>)[key];
      if (v !== undefined) out[key] = canonical(v);
    }
    return out;
  }
  return value;
}

/** A short fingerprint of the sheet and notes (not counting the undo copy itself). */
export function fingerprint(sheet: PlaySheet, notes: CampaignNotes): string {
  const { undo: _undo, ...rest } = notes;
  void _undo;
  const text = JSON.stringify(canonical({ sheet, notes: rest }));
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return `${text.length}-${(h >>> 0).toString(36)}`;
}

/** The copy to save with a finished turn. */
export function makeSnapshot(
  before: { sheet: PlaySheet; notes: CampaignNotes; scene: string; lastNarration: string },
  playerText: string,
  afterSheet: PlaySheet,
  afterNotes: CampaignNotes,
): UndoSnapshot {
  const { undo: _undo, ...notes } = before.notes;
  void _undo;
  return {
    sheet: before.sheet,
    notes,
    scene: before.scene,
    lastNarration: before.lastNarration,
    playerText,
    after: fingerprint(afterSheet, afterNotes),
  };
}
