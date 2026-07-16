import { describe, expect, it } from "vitest";
import { parseCanvasAddress } from "./canvasAddress";

describe("canvasAddress", () => {
  it("parses a URL-oriented canvas address", () => {
    expect(
      parseCanvasAddress(
        "?presentation=self-demo&slide=origin&frame=origin-frame-002&view=presentation&layout=stack&x=-120&y=84&scale=0.85",
      ),
    ).toEqual({
      presentationId: "self-demo",
      slideId: "origin",
      frameId: "origin-frame-002",
      viewMode: "presentation",
      deckLayoutMode: "stack",
      x: -120,
      y: 84,
      scale: 0.85,
    });
  });

  it("leaves scale undefined when an address omits scale", () => {
    expect(parseCanvasAddress("slide=origin")).toEqual({
      presentationId: undefined,
      slideId: "origin",
      frameId: undefined,
      viewMode: undefined,
      deckLayoutMode: undefined,
      x: undefined,
      y: undefined,
      scale: undefined,
    });
  });
});
