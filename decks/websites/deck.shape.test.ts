import { describe, it } from "vitest";
import deck from "./index";
import { expectCanonicalDeckShape } from "../../webapp/src/decks/deckShapeAssertions";

const EXPECTED_IDS = [
  "websites-longform",
  "websites-product-studio",
  "websites-signal-room",
  // shuttle:scaffold-ids
];

describe("websites deck content", () => {
  it("ships a three-flavor website study with canonical deck geometry", () => {
    expectCanonicalDeckShape(deck, EXPECTED_IDS);
  });
});
