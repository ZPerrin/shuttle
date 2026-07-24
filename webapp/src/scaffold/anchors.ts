// The three stamp anchors. A deck opts into scaffolded appends by carrying
// them; the kit refuses (returns null) rather than guessing at unanchored
// files, so a hand-shaped deck like drawn-overview is never rewritten.
export const IMPORT_ANCHOR = "// shuttle:scaffold-imports";
export const SLIDES_ANCHOR = "// shuttle:scaffold-slides";
export const IDS_ANCHOR = "// shuttle:scaffold-ids";

/**
 * Insert `text` as its own line directly above the line carrying `anchor`.
 * Returns null when the anchor is absent — the caller turns that into a
 * "deck does not accept scaffolded slides" error.
 */
export function insertAbove(source: string, anchor: string, text: string): string | null {
  const lines = source.split("\n");
  const index = lines.findIndex((line) => line.trim() === anchor.trim());

  if (index === -1) {
    return null;
  }

  lines.splice(index, 0, text);
  return lines.join("\n");
}
