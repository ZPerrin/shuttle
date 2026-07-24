import { describe, it } from "vitest";
import theLab from "../../../decks/the-lab";
import { expectCanonicalDeckShape } from "./deckShapeAssertions";

const EXPECTED_IDS = ["the-lab-attention", "the-lab-chrome"];

describe("the-lab deck content", () => {
  it("ships the testbed slides in a single row, in order, unique ids, one centered viewport target and route entry per slide", () => {
    expectCanonicalDeckShape(theLab, EXPECTED_IDS);
  });
});
