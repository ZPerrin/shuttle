import { describe, expect, it } from "vitest";
import drawnOverview from "./index";
import { expectCanonicalDeckShape } from "../../webapp/src/decks/deckShapeAssertions";

const EXPECTED_IDS = ["drawn-overview-diagram"];

describe("drawn-overview deck content", () => {
  it("ships the diagram alone: canonical single-row position, one centered viewport target, one route entry", () => {
    // A single slide at index 0 lands on the canonical row's own origin
    // (0 * step, y 0) — the diagram was never actually off the canonical
    // grid, only the now-deleted GAP-spaced detail row was. Cross-deck
    // borrows (decks/README.md) materialize into `content` only by the
    // build-time source transform deckScopePlugin.ts runs on a scoped
    // export build (apply: "build"); it never runs under vitest, so this
    // deck's own shape here is unaffected by them.
    expectCanonicalDeckShape(drawnOverview, EXPECTED_IDS);
  });
});
