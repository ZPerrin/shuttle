import { describe, it } from "vitest";
import facet from "./index";
import { expectCanonicalDeckShape } from "../../webapp/src/decks/deckShapeAssertions";

const EXPECTED_IDS = [
  "facet-landscape",
  "facet-threshold",
  "facet-slices",
  // shuttle:scaffold-ids
];

describe("facet deck content", () => {
  it("ships a three-stop row in narrative order with one target and route entry per slide", () => {
    expectCanonicalDeckShape(facet, EXPECTED_IDS);
  });
});
