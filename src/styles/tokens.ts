type TokenValue = string;
type TokenGroup = {
  [key: string]: TokenValue | TokenGroup;
};

type ColorTokens = {
  canvas: string;
  ink: string;
  muted: string;
  panel: string;
  panelAlt: string;
  accent: string;
  accentWarm: string;
  grid: string;
  shadow: string;
  danger: string;
};

type TypeTokens = {
  displayFamily: string;
  monoFamily: string;
  displaySize: string;
  bodySize: string;
};

type SpaceTokens = {
  1: string;
  2: string;
  3: string;
  4: string;
  6: string;
  8: string;
  12: string;
};

type RadiusTokens = {
  chip: string;
  panel: string;
  slide: string;
};

type ElevationTokens = {
  panel: string;
  floating: string;
};

// The scene's one motion clock. Durations carry their unit so the flattener
// emits directly usable CSS vars (`--shuttle-motion-flight-duration: 480ms;`)
// and the JS side parses the number back out — one source, no drift.
type MotionTokens = {
  flightDuration: string;
  flightEase: string;
  glideDuration: string;
  glideEase: string;
  microDuration: string;
};

// A structural shape shared by every token set (light, dark, …) so a set can
// override just the groups that differ — e.g. darkTokens spreads tokens and
// swaps in color/elevation — without literal-type inference fighting the spread.
export type ShuttleTokens = {
  color: ColorTokens;
  type: TypeTokens;
  space: SpaceTokens;
  radius: RadiusTokens;
  elevation: ElevationTokens;
  motion: MotionTokens;
};

export const tokens: ShuttleTokens = {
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
    danger: "#c0392b",
  },
  type: {
    displayFamily: "Inter, ui-sans-serif, system-ui, sans-serif",
    monoFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, monospace",
    displaySize: "4.75rem",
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
    panel: "14px",
    slide: "28px",
  },
  elevation: {
    panel: "0 20px 60px rgba(21, 23, 31, 0.12)",
    floating: "0 24px 80px rgba(21, 23, 31, 0.18)",
  },
  motion: {
    flightDuration: "480ms", // camera flights
    flightEase: "cubic-bezier(0.65, 0, 0.35, 1)",
    glideDuration: "680ms", // card layout moves, route edges
    glideEase: "cubic-bezier(0.2, 0, 0, 1)",
    microDuration: "240ms", // settles, shelf rise
  },
};

export const darkTokens: ShuttleTokens = {
  ...tokens,
  color: {
    canvas: "#14161d",
    ink: "#e8eaf2",
    muted: "#9aa1b5",
    panel: "#1d2029",
    panelAlt: "#232a3d",
    // Promoted with the prototype A chrome skin (2026-07-21 taste pass, tuned
    // in dark); light keeps its own accent pending a light-theme pass.
    accent: "#1599b4",
    accentWarm: "#ff8f61",
    grid: "rgba(232, 234, 242, 0.08)",
    shadow: "rgba(0, 0, 0, 0.5)",
    // Lightened from the light-mode value for legibility against the dark
    // canvas, matching the accent/accentWarm brightening pattern above.
    danger: "#e35d4f",
  },
  elevation: {
    panel: "0 20px 60px rgba(0, 0, 0, 0.45)",
    floating: "0 24px 80px rgba(0, 0, 0, 0.6)",
  },
};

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
