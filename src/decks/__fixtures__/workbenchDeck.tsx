import { useState } from "react";
import type { Deck } from "../types";
import { CANVAS_SLIDE_SIZE } from "../../workbench/canvasModel";

// Author-supplied interactive content, standing in for the live components
// shipped decks embed. The control stops pointer propagation itself, matching
// the shipped-deck contract that keeps embedded controls from staging the card.
function SwapPanel() {
  const [variant, setVariant] = useState("baseline");

  return (
    <figure data-viz-variant={variant}>
      <button
        type="button"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={(event) => {
          event.stopPropagation();
          setVariant((current) => (current === "baseline" ? "expansion" : "baseline"));
        }}
      >
        Swap data
      </button>
    </figure>
  );
}

// Snapshot of the original prototype deck, kept as a stable multi-slide fixture so app
// and presentation-scene tests do not depend on the shipped demo deck's evolving content.
export const workbenchDeck: Deck = {
  id: "workbench",
  title: "Workbench",
  slides: [
    {
      id: "origin",
      x: 0,
      y: 0,
      width: CANVAS_SLIDE_SIZE.width,
      height: CANVAS_SLIDE_SIZE.height,
      content: "Start here, then move right through the neighboring slides.",
    },
    {
      id: "annotation",
      x: 1200,
      y: 120,
      width: CANVAS_SLIDE_SIZE.width,
      height: CANVAS_SLIDE_SIZE.height,
      content: "This placeholder slide stands in for annotation treatments.",
    },
    {
      id: "data",
      x: 2200,
      y: 320,
      width: CANVAS_SLIDE_SIZE.width,
      height: CANVAS_SLIDE_SIZE.height,
      content: <SwapPanel />,
    },
    {
      id: "media",
      x: 3180,
      y: 160,
      width: CANVAS_SLIDE_SIZE.width,
      height: CANVAS_SLIDE_SIZE.height,
      content: "Use this space for embedded visuals or live media later on.",
    },
    {
      id: "custom",
      x: 4300,
      y: 420,
      width: CANVAS_SLIDE_SIZE.width,
      height: CANVAS_SLIDE_SIZE.height,
      content: "This placeholder reserves space for expressive bespoke work.",
    },
  ],
  cameraTargets: [
    { id: "origin", x: 480, y: 270, scale: 1 },
    { id: "annotation", x: 1680, y: 390, scale: 0.85 },
    { id: "data", x: 2680, y: 590, scale: 0.8 },
    { id: "media", x: 3660, y: 430, scale: 0.78 },
    { id: "custom", x: 4780, y: 690, scale: 0.74 },
  ],
  route: [
    "origin",
    "annotation",
    "data",
    "media",
    "custom",
  ],
};
