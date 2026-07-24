import { describe, it } from "vitest";
import clockwork from "../../../decks/clockwork";
import { expectCanonicalDeckShape } from "./deckShapeAssertions";

const EXPECTED_IDS = [
  "clockwork-title",
  "clockwork-train",
  "clockwork-linkage",
  "clockwork-escapement",
  "clockwork-epicycles",
];

describe("clockwork deck content", () => {
  it("has the five plates in narrative order on a single row, one centered viewport target and route entry per slide, unique ids", () => {
    expectCanonicalDeckShape(clockwork, EXPECTED_IDS);
  });
});
