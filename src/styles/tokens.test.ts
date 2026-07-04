import { describe, expect, it } from "vitest";
import { cssVariablesFromTokens, tokens } from "./tokens";

describe("tokens", () => {
  it("exports the core visual token groups", () => {
    expect(tokens.color.canvas).toMatch(/^#/);
    expect(tokens.color.panelAlt).toBe("#eef3ff");
    expect(tokens.type.displayFamily).toContain("Inter");
    expect(tokens.type.monoFamily).toContain("JetBrains Mono");
    expect(tokens.space[4]).toBe("1rem");
    expect(tokens.space[12]).toBe("3rem");
    expect(tokens.radius.panel).toBe("20px");
    expect(tokens.radius.scene).toBe("28px");
    expect(tokens.elevation.floating).toContain("rgba");
    expect(tokens.motion.quick).toBe("140ms");
    expect(tokens.motion.standard).toBe("240ms");
    expect(tokens.motion.slow).toBe("520ms");
  });

  it("emits CSS custom properties", () => {
    const css = cssVariablesFromTokens(tokens);

    expect(css).toContain("--shuttle-color-canvas:");
    expect(css).toContain("--shuttle-type-display-family:");
    expect(css).toContain("--shuttle-motion-standard:");
  });
});
