import { describe, expect, it } from "vitest";
import spectra from "./index";
import { expectCanonicalDeckShape } from "../../webapp/src/decks/deckShapeAssertions";

const EXPECTED_IDS = [
  "spectra-bounce",
  "spectra-plasma",
  "spectra-life",
  // shuttle:scaffold-ids
];

/** App.test.tsx asserts exact hit counts on these; spectra must stay out. */
const RESERVED_SEARCH_TERMS: string[] = [];

describe("spectra deck content", () => {
  it("ships a three-stop row in narrative order, unique ids, one centered viewport target and route entry per slide", () => {
    expectCanonicalDeckShape(spectra, EXPECTED_IDS);
  });

  it("gives every slide search text free of reserved terms", () => {
    for (const slide of spectra.slides) {
      expect(slide.searchText).toBeTruthy();
      const haystack = (slide.searchText ?? "").toLowerCase();
      for (const term of RESERVED_SEARCH_TERMS) {
        expect(haystack).not.toContain(term);
      }
    }
  });
});
