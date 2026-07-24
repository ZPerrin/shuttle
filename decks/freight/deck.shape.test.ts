import { describe, expect, it } from "vitest";
import freight from "./index";
import { expectCanonicalDeckShape } from "../../webapp/src/decks/deckShapeAssertions";

const EXPECTED_IDS = [
  "freight-doctrine",
  "freight-reel",
  "freight-gif",
  "freight-still",
  "freight-chime",
  // shuttle:scaffold-ids
];

/** App.test.tsx asserts exact search-result counts on these; freight must stay off them. */
const RESERVED_SEARCH_TERMS = ["spectra", "screensaver", "webgl"];

describe("freight deck content", () => {
  it("ships a five-stop row in narrative order, unique ids, one centered viewport target and route entry per slide", () => {
    expectCanonicalDeckShape(freight, EXPECTED_IDS);
  });

  it("carries search text on every slide, clear of the reserved terms", () => {
    for (const slide of freight.slides) {
      expect(slide.searchText).toBeTruthy();
      const haystack = (slide.searchText ?? "").toLowerCase();
      for (const term of RESERVED_SEARCH_TERMS) {
        expect(haystack).not.toContain(term);
      }
    }
  });
});
