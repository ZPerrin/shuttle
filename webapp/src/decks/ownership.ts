import { isRecord } from "../lib/record";

export const SHIPPED_DEMO_DECK_IDS = [
  "clockwork",
  "drawn-overview",
  "spectra",
  "the-lab",
  "facet",
  "freight",
  "websites",
] as const;

export type DeckOwnership =
  | { author: "shuttle"; deletion: "protected" }
  | { author: "user"; deletion: "allowed" };

export function isDeckOwnership(value: unknown): value is DeckOwnership {
  if (!isRecord(value)) {
    return false;
  }

  return (
    (value.author === "shuttle" && value.deletion === "protected") ||
    (value.author === "user" && value.deletion === "allowed")
  );
}

export function isUserDeletableOwnership(value: unknown): boolean {
  return isRecord(value) && value.author === "user" && value.deletion === "allowed";
}

export function protectedDeckReason(deckId: string, title?: string): string {
  const label = title ? `"${title}"` : `Deck "${deckId}"`;

  return `${label} is a protected Shuttle demo deck and cannot be deleted from the UI. It is part of the shipped demo/Pages suite.`;
}

export function missingOwnershipReason(deckId: string): string {
  return `Deck "${deckId}" has no ownership stamp, so Shuttle treats it as protected.`;
}

export function malformedOwnershipReason(deckId: string): string {
  return `Deck "${deckId}" has malformed ownership metadata, so Shuttle treats it as protected.`;
}

export function userDeletionAllowed(meta: { ownership?: unknown }): boolean {
  return isUserDeletableOwnership(meta.ownership);
}

export function protectedRefusalReason(meta: {
  id: string;
  title?: string;
  ownership?: unknown;
}): string | null {
  if (userDeletionAllowed(meta)) {
    return null;
  }

  if (meta.ownership === undefined) {
    return missingOwnershipReason(meta.id);
  }

  if (!isDeckOwnership(meta.ownership)) {
    return malformedOwnershipReason(meta.id);
  }

  return protectedDeckReason(meta.id, meta.title);
}
