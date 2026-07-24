import { describe, it } from "vitest";
import drawnOverview from "../../../decks/drawn-overview";
import { expectCanonicalDeckShape } from "./deckShapeAssertions";

const EXPECTED_IDS = [
  "drawn-overview-diagram",
  "drawn-overview-classes",
  "drawn-overview-routing",
  "drawn-overview-extraction",
];

describe("drawn-overview deck content", () => {
  it("ships the diagram plus its three detail plates in order, unique ids, one centered viewport target and route entry per slide", () => {
    // Positioned by hand (diagram + a GAP-spaced detail row), not the
    // canonical single-row stride, so the row-layout assertion is opted out.
    expectCanonicalDeckShape(drawnOverview, EXPECTED_IDS, { row: false });
  });
});
