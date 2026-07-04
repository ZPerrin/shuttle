type TokenValue = string;
type TokenGroup = {
  [key: string]: TokenValue | TokenGroup;
};

export const tokens = {
  color: {
    canvas: "#f6f7fb",
    ink: "#15171f",
    muted: "#656b7a",
    panel: "#ffffff",
    panelAlt: "#eef3ff",
    accent: "#2962ff",
    accentWarm: "#ff7a45",
    grid: "rgba(21, 23, 31, 0.08)",
    shadow: "rgba(21, 23, 31, 0.18)",
  },
  type: {
    displayFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
    monoFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, monospace",
    displaySize: "clamp(2.75rem, 5vw, 5.5rem)",
    bodySize: "1rem",
  },
  space: {
    1: "0.25rem",
    2: "0.5rem",
    3: "0.75rem",
    4: "1rem",
    6: "1.5rem",
    8: "2rem",
    12: "3rem",
  },
  radius: {
    chip: "999px",
    panel: "20px",
    scene: "28px",
  },
  elevation: {
    panel: "0 20px 60px rgba(21, 23, 31, 0.12)",
    floating: "0 24px 80px rgba(21, 23, 31, 0.18)",
  },
  motion: {
    quick: "140ms",
    standard: "240ms",
    slow: "520ms",
    ease: "cubic-bezier(0.2, 0, 0, 1)",
  },
} as const;

export type ShuttleTokens = typeof tokens;

function toKebabCase(segment: string): string {
  return segment.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
}

function flattenTokens(tokenGroup: TokenGroup, path: string[] = []): Array<[string, string]> {
  return Object.entries(tokenGroup).flatMap(([key, value]) => {
    const nextPath = [...path, toKebabCase(key)];

    if (typeof value === "string") {
      return [[`--shuttle-${nextPath.join("-")}`, value]];
    }

    return flattenTokens(value, nextPath);
  });
}

export function cssVariablesFromTokens(tokenSet: ShuttleTokens): string {
  return flattenTokens(tokenSet).map(([name, value]) => `${name}: ${value};`).join("\n");
}
