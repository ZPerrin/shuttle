import { describe, expect, it } from "vitest";
import {
  isDeckOwnership,
  protectedRefusalReason,
  SHIPPED_DEMO_DECK_IDS,
  userDeletionAllowed,
} from "./ownership";

describe("deck ownership metadata", () => {
  it("keeps the shipped demo roster explicit", () => {
    expect(SHIPPED_DEMO_DECK_IDS).toEqual([
      "clockwork",
      "drawn-overview",
      "spectra",
      "the-lab",
      "facet",
      "freight",
      "websites",
    ]);
  });

  it("recognizes the two supported ownership stamps", () => {
    expect(isDeckOwnership({ author: "shuttle", deletion: "protected" })).toBe(true);
    expect(isDeckOwnership({ author: "user", deletion: "allowed" })).toBe(true);
    expect(isDeckOwnership({ author: "user", deletion: "protected" })).toBe(false);
  });

  it("allows deletion only for explicit user/deletion-allowed metadata", () => {
    expect(userDeletionAllowed({ ownership: { author: "user", deletion: "allowed" } })).toBe(true);
    expect(userDeletionAllowed({ ownership: { author: "shuttle", deletion: "protected" } })).toBe(false);
    expect(userDeletionAllowed({})).toBe(false);
  });

  it("fails missing or malformed ownership closed as protected", () => {
    expect(protectedRefusalReason({ id: "legacy" })).toContain("no ownership stamp");
    expect(protectedRefusalReason({ id: "odd", ownership: { author: "user" } })).toContain(
      "malformed ownership metadata",
    );
    expect(
      protectedRefusalReason({
        id: "clockwork",
        title: "Clockwork",
        ownership: { author: "shuttle", deletion: "protected" },
      }),
    ).toContain("protected Shuttle demo deck");
  });
});
