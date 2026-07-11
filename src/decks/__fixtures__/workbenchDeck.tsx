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

// Snapshot of the original prototype deck, kept as a stable multi-scene fixture so app
// and stage tests do not depend on the shipped demo deck's evolving content.
export const workbenchDeck: Deck = {
  id: "workbench",
  title: "Workbench",
  scenes: [
    {
      id: "origin",
      x: 0,
      y: 0,
      width: CANVAS_SLIDE_SIZE.width,
      height: CANVAS_SLIDE_SIZE.height,
      title: "Infinite canvas workbench",
      eyebrow: "Shuttle self-demo",
      body: "A browser-native presentation lab staged on a shared canvas.",
      content: "Start here, then move right through the neighboring scenes.",
    },
    {
      id: "annotation",
      x: 1200,
      y: 120,
      width: CANVAS_SLIDE_SIZE.width,
      height: CANVAS_SLIDE_SIZE.height,
      title: "Annotation callouts",
      eyebrow: "Guided explanation",
      body: "Layer editorial notes over the canvas without leaving the flow.",
      content: "This placeholder scene stands in for annotation treatments.",
    },
    {
      id: "data",
      x: 2200,
      y: 320,
      width: CANVAS_SLIDE_SIZE.width,
      height: CANVAS_SLIDE_SIZE.height,
      title: "Data snapshots",
      eyebrow: "Instrumented views",
      body: "Bring structured evidence into the story without breaking pace.",
      content: <SwapPanel />,
    },
    {
      id: "media",
      x: 3180,
      y: 160,
      width: CANVAS_SLIDE_SIZE.width,
      height: CANVAS_SLIDE_SIZE.height,
      title: "Media moments",
      eyebrow: "Visual proof",
      body: "Screens, clips, and assets anchor the story in a concrete artifact.",
      content: "Use this space for embedded visuals or live media later on.",
    },
    {
      id: "custom",
      x: 4300,
      y: 420,
      width: CANVAS_SLIDE_SIZE.width,
      height: CANVAS_SLIDE_SIZE.height,
      title: "Custom experiments",
      eyebrow: "Open surface",
      body: "Specialized scenes can grow here once the pattern repeats enough.",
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
