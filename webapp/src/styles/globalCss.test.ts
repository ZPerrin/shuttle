import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { cssVariablesFromTokens, darkTokens, tokens } from "./tokens";

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "global.css"), "utf8");

function blockFor(selector: string): string {
  const start = css.indexOf(selector);
  const end = css.indexOf("}", start);

  return css.slice(start, end);
}

describe("global canvas CSS", () => {
  it("keeps pointer-driven canvas motion direct instead of easing every transform update", () => {
    const canvasPlaneBlock = blockFor(".canvas-plane {");

    expect(canvasPlaneBlock).toContain("transition: none;");
    expect(canvasPlaneBlock).not.toContain("transition: transform");
  });

  it("sizes slide content panels from the slide, not the browser viewport", () => {
    const slideContentBlock = blockFor(".slide > .slide-content {");

    expect(slideContentBlock).toContain("width: 100%;");
    expect(slideContentBlock).toContain("max-width: none;");
    expect(slideContentBlock).not.toContain("100vw");
  });

  it("grounds the presentation scene with an entrance animation", () => {
    const sceneBlock = blockFor(".presentation-scene {");

    expect(sceneBlock).toContain("animation: scene-enter");
    expect(css).toContain("@keyframes scene-enter");
  });

  it("hides buried stacked slides' content so the stack reads as card edges", () => {
    const buriedBlock = blockFor(
      ".slide-node-deck-stack:not(.slide-node-stack-lead) .slide > * {",
    );

    expect(buriedBlock).toContain("opacity: 0;");
    const buriedNodeBlock = blockFor(
      ".slide-node-deck-stack:not(.slide-node-stack-lead) {",
    );

    expect(buriedNodeBlock).toContain("visibility: hidden;");
    expect(buriedNodeBlock).toContain("pointer-events: none;");
    expect(css).toContain(".slide-stack-backing {");
    expect(css).toContain(".slide-stack-card-near {");
    expect(css).toContain(".slide-stack-card-far {");
    expect(
      blockFor(".slide-node-deck-stack.slide-node-stack-lead {"),
    ).toContain("isolation: isolate;");
    expect(css).not.toContain('.slide-node-deck-stack[data-stack-size="1"]');
    expect(css).not.toContain('.slide-node-deck-stack[data-stack-size="2"]');
  });

  it("keeps opaque neutral backing cards below the complete Projection lead", () => {
    const leadCard = blockFor(
      ".slide-node-deck-stack.slide-node-stack-lead .slide {",
    );
    const backingLayer = blockFor(".slide-stack-backing {");
    const backingCards = blockFor(".slide-stack-card {");
    const farCard = blockFor(".slide-stack-card-far {");

    expect(leadCard).toContain("z-index: 1;");
    expect(backingLayer).toContain("z-index: 0;");
    expect(backingLayer).toContain("--shuttle-card-bezel: 7px;");
    expect(backingLayer).toContain("--shuttle-card-corner: 7px;");
    expect(backingCards).toContain("--shuttle-stack-card-face: #45484b;");
    expect(backingCards).toContain("var(--shuttle-stack-card-face)");
    expect(backingCards).not.toContain("#f1efe6");
    expect(backingCards).not.toContain("opacity");
    expect(backingCards).toContain(
      "inset 0 0 0 var(--shuttle-card-bezel) #1b1c1d",
    );
    expect(backingCards).toContain(
      "inset 0 0 0 calc(var(--shuttle-card-bezel) + 1px) #060707",
    );
    expect(backingCards).toContain("0 5px 11px rgba(5, 6, 7, 0.16)");
    expect(farCard).toContain("transform: translate3d(24px, -20px, 0);");
    expect(blockFor(".slide-stack-card-near {")).toContain(
      "transform: translate3d(12px, -10px, 0);",
    );
    expect(css).not.toContain(".slide-node-deck-stack .slide::before");
    expect(css).not.toContain(".slide-node-deck-stack .slide::after");
  });

  it("keeps the route graph pointer-transparent", () => {
    const graphBlock = blockFor(".route-graph {");

    expect(graphBlock).toContain("pointer-events: none;");
  });

  it("drifts the route graph dashes", () => {
    expect(css).toContain("@keyframes route-flow");
    expect(blockFor(".route-graph {")).toContain("animation: route-flow 25s linear infinite;");
    expect(blockFor(".route-graph-edge {")).toContain(
      "stroke-dashoffset: var(--route-flow-offset);",
    );
  });

  it("uses the selected border-free projection bezel and planar content gate", () => {
    const slideBlock = blockFor("\n.slide {\n");
    const contentBlock = blockFor(".slide > .slide-content {");

    expect(slideBlock).toContain("--shuttle-card-bezel: 7px;");
    expect(slideBlock).toContain("--shuttle-card-corner: 7px;");
    expect(slideBlock).toContain("padding: var(--shuttle-card-bezel);");
    expect(slideBlock).toContain("border: 0;");
    expect(slideBlock).toContain("linear-gradient(145deg, #303234, #151617 64%)");
    expect(slideBlock).not.toContain("rotate");

    expect(contentBlock).toContain("padding: 0;");
    expect(contentBlock).toContain("border: 1px solid #060707;");
    expect(contentBlock).toContain("#f1efe6");
    expect(css).not.toContain("repeating-linear-gradient");
  });

  it("keeps hover cursor-only and gives dragging the selected high lift", () => {
    const nodeBlock = blockFor(".slide-node {");
    const draggingBlock = blockFor(".slide-node-dragging {");
    const draggingCardBlock = blockFor(".slide-node-dragging .slide {");

    expect(nodeBlock).toContain("cursor: grab;");
    expect(draggingBlock).toContain("transition: none;");
    expect(draggingBlock).toContain("z-index:");
    expect(draggingCardBlock).toContain("translate3d(0, -9px, 0) scale(1.02)");
    expect(draggingCardBlock).toContain("0 18px 30px rgba(7, 8, 9, 0.31)");
    expect(draggingCardBlock).not.toContain("rotate");
    expect(css).not.toContain(".slide-node-deck-stack.slide-node-stack-lead:hover .slide");
  });

  it("uses paired opposite-corner brackets as the active-card indicator", () => {
    const northWest = blockFor('.slide-node[data-card-active="true"]::before {');
    const southEast = blockFor(
      '\n.slide-node[data-card-active="true"]::after {\n  right: -14px;',
    );

    expect(northWest).toContain("top: -14px;");
    expect(northWest).toContain("left: -14px;");
    expect(northWest).toContain("border-top: 6px solid var(--shuttle-color-thematic);");
    expect(northWest).toContain("border-left: 6px solid var(--shuttle-color-thematic);");
    expect(southEast).toContain("right: -14px;");
    expect(southEast).toContain("bottom: -14px;");
    expect(southEast).toContain("border-right: 6px solid var(--shuttle-color-thematic);");
    expect(southEast).toContain("border-bottom: 6px solid var(--shuttle-color-thematic);");
    expect(css).not.toContain('.slide-node[data-active="true"]::after');
  });

  it("frames the whole fixed stack while preserving individual-card geometry", () => {
    const northWest = blockFor('.slide-node[data-card-active="true"]::before {');
    const stackedNorthWest = blockFor(
      '.slide-node-deck-stack[data-card-active="true"]::before {',
    );
    const stackedSouthEast = blockFor(
      '.slide-node-deck-stack[data-card-active="true"]::after {',
    );

    expect(northWest).toContain("top: -14px;");
    expect(northWest).toContain("left: -14px;");
    expect(stackedNorthWest).toContain("top: -34px;");
    expect(stackedNorthWest).toContain("left: -14px;");
    expect(stackedSouthEast).toContain("right: -38px;");
    expect(stackedSouthEast).toContain("bottom: -14px;");
  });

  it("shares one thematic color between active brackets and all forward route edges", () => {
    expect(blockFor(":root {")).toContain(
      "--shuttle-color-thematic: var(--shuttle-color-accent);",
    );
    expect(blockFor(".route-graph-edge {")).toContain(
      "stroke: var(--shuttle-color-thematic);",
    );
    expect(
      blockFor('.route-graph-edge[data-edge-status="forward"] {'),
    ).toContain("stroke: var(--shuttle-color-thematic);");
    expect(blockFor('.route-graph-edge[data-edge-status="past"] {')).toContain(
      "var(--shuttle-color-muted)",
    );
    expect(css).not.toContain('[data-edge-status="current"]');
    expect(css).not.toContain('[data-edge-status="upcoming"]');
    expect(css).not.toContain('[data-edge-status="visited"]');
  });


  it("keeps slide panel styles anchored to the root slide shell", () => {
    expect(css).toContain(".slide > .slide-content {");
    expect(css).not.toContain(".slide-content,\n.slide-media {");
    expect(css).not.toContain(".slide-content,\n.slide-accent,\n.slide-media {");
  });

  it("carries no slide-kind styles after the prune", () => {
    for (const stale of [
      ".slide-media",
      ".slide-data",
      ".slide-custom",
      ".slide-annotation",
      ".data-viz",
      ".annotation-",
      ".video-embed",
    ]) {
      expect(css).not.toContain(stale);
    }
  });

  it("fades the presentation controls when the shell goes idle", () => {
    const idleBlock = blockFor('.presentation-shell[data-idle="true"] .presentation-controls {');

    expect(idleBlock).toContain("opacity: 0;");
    expect(idleBlock).toContain("pointer-events: none;");

    const controlsBlock = blockFor(".presentation-controls {");

    expect(controlsBlock).toContain("transition: opacity");
  });

  it("keeps touch presentation controls scoped to mobile/coarse-pointer viewers", () => {
    const touchBlock = blockFor(".presentation-touch-controls {");

    expect(touchBlock).toContain("display: none;");
    expect(css).toContain("@media (max-width: 720px), (pointer: coarse)");
    expect(css).toContain(".presentation-controls:not(.presentation-touch-controls) {");
    expect(css).toContain(".presentation-touch-controls button {");
    expect(css).toContain("min-width: 48px;");
    expect(css).toContain(
      '.presentation-shell[data-idle="true"] .presentation-touch-controls {',
    );
  });

  it("declares the chrome system token contract at :root with the promoted skin", () => {
    const rootBlock = blockFor(":root {");
    const promoted: Record<string, string> = {
      "--chr-tab-depth": "30px",
      "--chr-corner": "8px",
      "--chr-tab-gap": "-1px",
      "--chr-hover-lift": "3px",
      "--chr-peek": "0px",
      "--chr-open-ms": "240ms",
      "--chr-close-ms": "240ms",
      "--chr-open-ease": "ease-out",
      "--chr-drawer": "240px",
      "--chr-mnem-weight": "2px",
      "--chr-icon-base": "18px",
      "--chr-grip-size": "22px",
      "--chr-ghost-opacity": "0.85",
    };

    for (const [token, value] of Object.entries(promoted)) {
      expect(rootBlock).toContain(`${token}: ${value};`);
    }
  });

  it("keeps the light :root block in sync with tokens.ts", () => {
    const rootBlock = blockFor(":root {");
    const declarations = cssVariablesFromTokens(tokens).split("\n");

    for (const declaration of declarations) {
      expect(rootBlock).toContain(declaration);
    }
  });

  it("keeps the dark theme block in sync with darkTokens for the vars it overrides", () => {
    const darkBlock = blockFor(':root[data-theme="dark"] {');
    const darkDeclarations = cssVariablesFromTokens(darkTokens).split("\n");
    const lightDeclarations = new Set(cssVariablesFromTokens(tokens).split("\n"));

    // The dark block only redeclares the vars that actually differ from light
    // (color + elevation) — type/space/radius stay shared, so they're absent here.
    const overriddenDeclarations = darkDeclarations.filter(
      (declaration) => !lightDeclarations.has(declaration),
    );

    expect(overriddenDeclarations.length).toBeGreaterThan(0);

    for (const declaration of overriddenDeclarations) {
      expect(darkBlock).toContain(declaration);
    }

    for (const declaration of darkDeclarations) {
      if (lightDeclarations.has(declaration)) {
        expect(darkBlock).not.toContain(declaration);
      }
    }
  });
});
