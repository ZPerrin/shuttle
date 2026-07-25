import { describe, expect, it } from "vitest";
import { cssVariablesFromTokens, darkTokens, tokens } from "./tokens";

describe("tokens", () => {
  it("exports the core visual token groups", () => {
    expect(tokens.color.canvas).toMatch(/^#/);
    expect(tokens.color.panelAlt).toBe("#eef3ff");
    expect(tokens.color.accent).toBe("#1599b4");
    expect(tokens.color.danger).toBe("#c0392b");
    expect(tokens.type.displayFamily).toContain("Inter");
    expect(tokens.type.monoFamily).toContain("JetBrains Mono");
    expect(tokens.space[4]).toBe("1rem");
    expect(tokens.space[12]).toBe("3rem");
    expect(tokens.radius.panel).toBe("14px");
    expect(tokens.radius.slide).toBe("28px");
    expect(tokens.elevation.floating).toContain("rgba");
    expect(tokens.motion.flightDuration).toBe("480ms");
    expect(tokens.motion.glideDuration).toBe("680ms");
    expect(tokens.motion.microDuration).toBe("240ms");
  });

  it("emits CSS custom properties", () => {
    const css = cssVariablesFromTokens(tokens);

    expect(css).toContain("--shuttle-color-canvas:");
    expect(css).toContain("--shuttle-type-display-family:");
    expect(css).toContain("--shuttle-elevation-floating:");
    expect(css).toContain("--shuttle-motion-flight-duration: 480ms;");
    expect(css).toContain("--shuttle-motion-flight-ease:");
  });

  it("exports the core dark visual token groups", () => {
    expect(darkTokens.color.canvas).toMatch(/^#/);
    expect(darkTokens.color.panelAlt).toBe("#232a3d");
    expect(darkTokens.color.accent).toBe(tokens.color.accent);
    expect(darkTokens.color.danger).toBe("#e35d4f");
    expect(darkTokens.type.displayFamily).toContain("Inter");
    expect(darkTokens.type.monoFamily).toContain("JetBrains Mono");
    expect(darkTokens.space[4]).toBe("1rem");
    expect(darkTokens.space[12]).toBe("3rem");
    expect(darkTokens.radius.panel).toBe("14px");
    expect(darkTokens.radius.slide).toBe("28px");
    expect(darkTokens.elevation.floating).toContain("rgba");
  });

  it("emits CSS custom properties for the dark set", () => {
    const css = cssVariablesFromTokens(darkTokens);

    expect(css).toContain("--shuttle-color-canvas:");
    expect(css).toContain("--shuttle-type-display-family:");
    expect(css).toContain("--shuttle-elevation-floating:");
  });

  it("shares type, space, radius, and motion between the light and dark token sets", () => {
    expect(darkTokens.type).toEqual(tokens.type);
    expect(darkTokens.space).toEqual(tokens.space);
    expect(darkTokens.radius).toEqual(tokens.radius);
    expect(darkTokens.motion).toEqual(tokens.motion);
  });
});
