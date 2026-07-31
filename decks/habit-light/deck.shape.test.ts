import { describe, it } from "vitest";
import deck from "./index";
import { expectCanonicalDeckShape } from "../../webapp/src/decks/deckShapeAssertions";

const EXPECTED_IDS = [
  "habit-light-treatments",
  "habit-light-year-wall",
  "habit-light-unlit-diagnosis",
  // shuttle:scaffold-ids
];

describe("habit-light deck content", () => {
  it("ships the three habit-light benches in one row, in order, unique ids, one centered viewport target and route entry per slide", () => {
    expectCanonicalDeckShape(deck, EXPECTED_IDS);
  });
});
