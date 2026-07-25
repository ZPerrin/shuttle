import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import drawnOverview from "./index";
import { expectCanonicalDeckShape } from "../../webapp/src/decks/deckShapeAssertions";
import clockwork from "../clockwork";
import facet from "../facet";
import freight from "../freight";
import spectra from "../spectra";
import theLab from "../the-lab";

const EXPECTED_IDS = ["drawn-overview-diagram"];
const EXPECTED_DEMO_ROUTES = {
  "node-spectra": { slideIds: spectra.slideRoute },
  "node-facet": { slideIds: facet.slideRoute },
  "node-clockwork": { slideIds: clockwork.slideRoute },
  "node-lab": { slideIds: theLab.slideRoute },
  "node-freight": { slideIds: freight.slideRoute },
};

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

  it("keeps every public-demo route in its destination deck's natural order", () => {
    const drawing = JSON.parse(
      readFileSync(path.join(__dirname, "deck.drawing.json"), "utf8"),
    );
    const svg = readFileSync(path.join(__dirname, "deck.drawing.svg"), "utf8");

    expect(drawing.bindings).toEqual(EXPECTED_DEMO_ROUTES);
    expect(svg.match(/data-bound-slides=/g)).toHaveLength(5);
    for (const [elementId, binding] of Object.entries(EXPECTED_DEMO_ROUTES)) {
      expect(svg).toContain(`data-element-id="${elementId}"`);
      expect(svg).toContain(`data-bound-slides="${binding.slideIds.join(" ")}"`);
    }
  });
});
