import { describe, it } from "vitest";
import theLab from "./index";
import { expectCanonicalDeckShape } from "../../webapp/src/decks/deckShapeAssertions";

const EXPECTED_IDS = [
  "the-lab-attention",
  "the-lab-chrome",
  "the-lab-slide-card-treatments",
  // shuttle:scaffold-ids
];

describe("the-lab deck content", () => {
  it("ships the testbed slides in a single row, in order, unique ids, one centered viewport target and route entry per slide", () => {
    expectCanonicalDeckShape(theLab, EXPECTED_IDS);
  });
});
