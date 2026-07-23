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
    expect(css).toContain(".slide-node-deck-stack .slide::before,");
    expect(css).toContain(".slide-node-deck-stack .slide::after");
    expect(blockFor(".slide-node-deck-stack .slide {")).toContain("isolation: isolate;");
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

  it("marks orphaned cards with a dashed shell", () => {
    const orphanBlock = blockFor(".slide-node-orphan .slide {");

    expect(orphanBlock).toContain("border-style: dashed;");
  });

  it("lets the dragged card track the pointer without easing", () => {
    const draggingBlock = blockFor(".slide-node-dragging {");

    expect(draggingBlock).toContain("transition: none;");
    expect(draggingBlock).toContain("z-index:");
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
