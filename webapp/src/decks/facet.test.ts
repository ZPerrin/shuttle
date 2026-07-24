import { describe, it } from "vitest";
import facet from "../../../decks/facet";
import { expectCanonicalDeckShape } from "./deckShapeAssertions";

const EXPECTED_IDS = ["facet-landscape", "facet-threshold", "facet-slices"];

describe("facet deck content", () => {
  it("ships a three-stop row in narrative order with one target and route entry per slide", () => {
    expectCanonicalDeckShape(facet, EXPECTED_IDS);
  });
});
