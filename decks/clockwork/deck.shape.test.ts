import { describe, it } from "vitest";
import clockwork from "./index";
import { expectCanonicalDeckShape } from "../../webapp/src/decks/deckShapeAssertions";

const EXPECTED_IDS = [
  "clockwork-title",
  "clockwork-train",
  "clockwork-linkage",
  "clockwork-escapement",
  "clockwork-epicycles",
  // shuttle:scaffold-ids
];

describe("clockwork deck content", () => {
  it("has the five plates in narrative order on a single row, one centered viewport target and route entry per slide, unique ids", () => {
    expectCanonicalDeckShape(clockwork, EXPECTED_IDS);
  });
});
