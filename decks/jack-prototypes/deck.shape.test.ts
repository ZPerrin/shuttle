import { describe, it } from "vitest";
import deck from "./index";
import { expectCanonicalDeckShape } from "../../webapp/src/decks/deckShapeAssertions";

const EXPECTED_IDS = [
  "jack-prototypes-treatments",
  "jack-prototypes-year-wall",
  "jack-prototypes-unlit-diagnosis",
  // shuttle:scaffold-ids
];

describe("jack-prototypes deck content", () => {
  it("ships the three Jack Prototypes benches in one row, in order, unique ids, one centered viewport target and route entry per slide", () => {
    expectCanonicalDeckShape(deck, EXPECTED_IDS);
  });
});
