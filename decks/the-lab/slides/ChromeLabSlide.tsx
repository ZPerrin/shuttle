import {
  useCallback,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import {
  TestBenchColor,
  TestBenchRadio,
  TestBenchSettings,
  TestBenchSettingsGroup,
  TestBenchSlide,
  TestBenchSliders,
  useTestBenchPane,
  useTestBenchTheme,
} from "../../../webapp/src/slides/TestBench";
import type { TestBenchSliderDef } from "../../../webapp/src/slides/TestBench";
import {
  ChromeBankRail,
  ChromeControlTab,
  ChromeHotkey,
  ChromeHotkeyScope,
  ChromeShelf,
  ChromeStripRail,
  ChromeTab,
  type ChromeEdge,
  type ChromeStripItem,
} from "../../../webapp/src/chrome/ChromeSystem";
import { type ChromeLayoutState, type ChromeRailSpec } from "../../../webapp/src/chrome/chromeLayout";
import { ChromeGhost, dockHintStyle, joinHintStyle } from "../../../webapp/src/chrome/ChromeDragFeedback";
import { fenceGesture } from "../../../webapp/src/chrome/interaction";
import { useChromeDrag, type ChromeDragState } from "../../../webapp/src/chrome/useChromeDrag";
import "./ChromeLabSlide.css";

/**
 * Chrome Treatment test bench — both panes compose the SAME reusable CHROME SYSTEM
 * (see ChromeSystem.tsx: rails, tabs, shelves, banks, strips) from LAYOUT DATA:
 * each pane owns a ChromeLayoutState (chromeLayout.ts) — a set of rails, each an
 * ordered run of item ids — and a renderer maps it to the primitives. The
 * arrangement lives in data so a tab can move between edges without a markup
 * rewrite; the content lives in an edge-agnostic ITEM REGISTRY keyed by id, with
 * the rail supplying each item's edge at render time.
 *
 * Pane A starts as a recognizable reference to the shipped Shuttle chrome:
 * right-edge surfaces, left-edge authoring controls, and a bottom view cluster.
 * Pane B starts as a deliberately more experimental edge split using the same
 * primitives, so the bench reads as a real A/B prototype comparison at rest.
 *
 * Pane A and pane B stay INDEPENDENTLY stateful: each owns its own tuning and
 * layout state and its own settings drawer, so a slider — or, later, a drag —
 * moves only its own side. The layout is test-bench-lifetime (a per-pane useState,
 * like splitPct in TestBench.tsx): it resets on slide remount.
 *
 * The test bench's tuning (below) writes the system's whole token contract as CSS
 * custom properties on the pane, so the sliders retune every rail in lockstep.
 * Each token's source literal in the real app chrome is noted so a tuned delta
 * lands in the right file.
 */

type SurfaceId = "command" | "settings" | "dock" | "map" | "search";

/** Pane A: the app's shipped chrome arrangement, scaled into the bench pane. */
function shippedChromeLayout(): ChromeLayoutState {
  return {
    rails: [
      {
        id: "right-strip",
        edge: "right",
        mode: "strip",
        offset: 0.32,
        itemIds: ["command", "map", "search"],
      },
      {
        id: "left-strip",
        edge: "left",
        mode: "strip",
        offset: 0.42,
        itemIds: ["settings", "arrange"],
      },
      {
        id: "bottom-strip",
        edge: "bottom",
        mode: "strip",
        offset: 0.44,
        itemIds: ["cluster"],
      },
    ],
  };
}

/** Pane B: a competing chunky edge split, still using the same chrome system. */
function exploratoryChromeLayout(): ChromeLayoutState {
  return {
    rails: [
      {
        id: "left-strip",
        edge: "left",
        mode: "strip",
        offset: 0.22,
        itemIds: ["settings"],
      },
      {
        id: "top-bank",
        edge: "top",
        mode: "bank",
        offset: 0.08,
        itemIds: ["command", "dock"],
      },
      {
        id: "right-bank",
        edge: "right",
        mode: "bank",
        offset: 0.55,
        itemIds: ["map", "search"],
      },
      {
        id: "bottom-tools",
        edge: "bottom",
        mode: "bank",
        offset: 0.42,
        itemIds: ["arrange", "cluster"],
      },
    ],
  };
}

type Tuning = {
  openMs: number;
  closeMs: number;
  overshoot: number;
  tabDepth: number;
  corner: number;
  tabGap: number;
  hoverLift: number;
  mnemWeight: number;
  peek: number;
  // Drag & snap — the thresholds and feedback for the tab-drag gesture (Unit 3).
  edgeSnapPx: number;
  joinGapPx: number;
  snapBackMs: number;
  ghostOpacity: number;
};

/** Production values, knob for knob — the standard pane at rest is the shipping
 *  chrome. The source of each literal is noted so a tuned delta lands right. */
const DEFAULT_TUNING: Tuning = {
  // --shuttle-motion-micro-duration (global.css :root)
  openMs: 240,
  // The app has no close animation — drawers unmount instantly (Shelf.tsx).
  closeMs: 0,
  // 0 keeps the production `ease-out`; above 0 maps to a back-out bezier.
  overshoot: 0,
  // One depth for every edge — how far a tab protrudes from its rail. Unifies
  // the app's split pair (--shelf-tab-h 2rem on horizontal rails, --shelf-tab-w
  // 1.7rem on vertical) into a single knob; 30 splits the difference.
  tabDepth: 30,
  // Tab border-radius 8px; the panel's far corner rides along at corner + 2.
  corner: 8,
  // The bank's -1px border-merge overlap (.rail-bottom .shelf + .shelf).
  tabGap: -1,
  // The 1px hover/expanded nudge (.shelf-tab:hover translate).
  hoverLift: 1,
  // Mnemonic underline: text-decoration-thickness 2px (.shelf-mnemonic).
  mnemWeight: 2,
  // The app's closed tabs sit fully on the edge — no tuck.
  peek: 0,
  // Drag & snap defaults (brief): how near an edge a drop snaps, how near a rail
  // it joins, how long a nowhere-drop rides home, and the ghost's opacity.
  edgeSnapPx: 48,
  joinGapPx: 64,
  snapBackMs: 200,
  ghostOpacity: 0.85,
};

/* The knobs, grouped by what they control (the settings-drawer convention). */
const MOTION_SLIDERS: TestBenchSliderDef<Tuning>[] = [
  { key: "openMs", label: "open ms", min: 60, max: 600, step: 20 },
  { key: "closeMs", label: "close ms", min: 0, max: 600, step: 20 },
  { key: "overshoot", label: "overshoot", min: 0, max: 0.9, step: 0.05 },
];

const GEOMETRY_SLIDERS: TestBenchSliderDef<Tuning>[] = [
  { key: "tabDepth", label: "tab depth", min: 20, max: 48, step: 1 },
  { key: "corner", label: "corner r", min: 0, max: 18, step: 1 },
  { key: "tabGap", label: "tab gap", min: -2, max: 16, step: 1 },
  { key: "peek", label: "peek hide", min: 0, max: 20, step: 1 },
];

const ACCENT_SLIDERS: TestBenchSliderDef<Tuning>[] = [
  { key: "hoverLift", label: "hover lift", min: 0, max: 8, step: 1 },
  { key: "mnemWeight", label: "mnem weight", min: 0, max: 4, step: 0.5 },
];

const DRAG_SLIDERS: TestBenchSliderDef<Tuning>[] = [
  { key: "edgeSnapPx", label: "edge snap px", min: 8, max: 120, step: 1 },
  { key: "joinGapPx", label: "join gap px", min: 8, max: 200, step: 1 },
  { key: "snapBackMs", label: "snap back ms", min: 0, max: 600, step: 20 },
  { key: "ghostOpacity", label: "ghost opacity", min: 0.3, max: 1, step: 0.05 },
];

/**
 * Chrome colors — the ambient --shuttle-color-* tokens the ChromeSystem skin
 * consumes, exposed as per-pane OVERRIDES so the operator can recolor the chrome
 * without touching the primitives (they already read the tokens). Each field is
 * null when untouched — the pane keeps inheriting its theme default (light or
 * dark, both work) — and holds a hex once the operator picks one, which is then
 * written onto the pane scope and wins over the theme until reset. Test bench
 * state, per pane, like dragEnabled — not numeric Tuning.
 */
type ChromeColors = {
  /** --shuttle-color-panel: the tab fill. */
  panel: string | null;
  /** --shuttle-color-grid: the tab border and rail seams. */
  grid: string | null;
  /** --shuttle-color-muted: resting tab ink (labels, icons). */
  muted: string | null;
  /** --shuttle-color-ink: active / hover ink. */
  ink: string | null;
  /** --shuttle-color-accent: mnemonic underline, drop hints, merging-ghost ring. */
  accent: string | null;
};

/** All five untouched — the pane runs on its theme, no override written. */
const NO_CHROME_COLORS: ChromeColors = {
  panel: null,
  grid: null,
  muted: null,
  ink: null,
  accent: null,
};

/**
 * The app's shipping literals for these tokens (src/styles/global.css — `:root`
 * for light, `[data-theme="dark"]` for dark), fed to an UNTOUCHED swatch so it
 * shows the colour the chrome is actually inheriting rather than a blank box.
 * Note: --shuttle-color-grid ships as an 8%-alpha ink (rgba(21,23,31,0.08) light,
 * rgba(232,234,242,0.08) dark); a native color input can't carry alpha, so the
 * swatch shows the opaque base ink and an override writes an opaque hex — a fair
 * trade on a colour-play test bench.
 */
const THEME_CHROME_COLORS: Record<"light" | "dark", Record<keyof ChromeColors, string>> = {
  light: { panel: "#ffffff", grid: "#15171f", muted: "#656b7a", ink: "#15171f", accent: "#2962ff" },
  dark: { panel: "#1d2029", grid: "#e8eaf2", muted: "#9aa1b5", ink: "#e8eaf2", accent: "#5b8cff" },
};

/** The Chrome colors rows, in skin order: fill, seams, then the two inks and the
 *  accent. Label is the test bench word; key is the token/override field. */
const CHROME_COLOR_ROWS: { key: keyof ChromeColors; label: string }[] = [
  { key: "panel", label: "tab fill" },
  { key: "grid", label: "seams" },
  { key: "muted", label: "tab ink" },
  { key: "ink", label: "active ink" },
  { key: "accent", label: "accent" },
];

/** True once any colour has been overridden — gates the reset affordance. */
function hasColorOverride(colors: ChromeColors): boolean {
  return CHROME_COLOR_ROWS.some(({ key }) => colors[key] !== null);
}

/** The scale applied to the left-rail brand mark — a content treatment; the tab
 *  box stays token-thick, so it can't drift the strip's protrusion. */
const BRAND_MARK_SCALE = 1.22;

/** Overshoot maps to a back-out cubic-bezier whose second control point rises
 *  past 1 — the drawer springs a touch beyond flush before settling. At 0 it
 *  returns the production `ease-out` verbatim. */
function easeOpen(overshoot: number): string {
  if (overshoot <= 0.001) {
    return "ease-out";
  }
  return `cubic-bezier(0.34, ${(1 + overshoot * 1.2).toFixed(3)}, 0.64, 1)`;
}

/** Map the test bench's tuning to the chrome system's token contract on the pane. */
function tokenStyle(tuning: Tuning): CSSProperties {
  return {
    "--chr-open-ms": `${tuning.openMs}ms`,
    "--chr-close-ms": `${tuning.closeMs}ms`,
    "--chr-open-ease": easeOpen(tuning.overshoot),
    "--chr-tab-depth": `${tuning.tabDepth}px`,
    "--chr-corner": `${tuning.corner}px`,
    "--chr-tab-gap": `${tuning.tabGap}px`,
    "--chr-hover-lift": `${tuning.hoverLift}px`,
    "--chr-mnem-weight": `${tuning.mnemWeight}px`,
    "--chr-peek": `${tuning.peek}px`,
    "--chr-icon-base": "18px",
    "--chr-drawer": "240px",
    "--chr-ghost-opacity": String(tuning.ghostOpacity),
  } as CSSProperties;
}

/** Write the operator's chrome-colour overrides as ambient token declarations on
 *  the pane scope — beside tokenStyle's --chr-* writes, but the app's real
 *  --shuttle-color-* names the ChromeSystem skin consumes. Only TOUCHED colours
 *  are emitted, so an untouched token keeps inheriting the pane's theme. */
function colorStyle(colors: ChromeColors): CSSProperties {
  const style: Record<string, string> = {};
  if (colors.panel) {
    style["--shuttle-color-panel"] = colors.panel;
  }
  if (colors.grid) {
    style["--shuttle-color-grid"] = colors.grid;
  }
  if (colors.muted) {
    style["--shuttle-color-muted"] = colors.muted;
  }
  if (colors.ink) {
    style["--shuttle-color-ink"] = colors.ink;
  }
  if (colors.accent) {
    style["--shuttle-color-accent"] = colors.accent;
  }
  return style as CSSProperties;
}

/* ── Brand mark — duplicated from src/app/ShuttleMark.tsx ────────────────── */

/** The brand mark: a boat shuttle in profile; body follows the chrome's ink. */
function LabShuttleMark() {
  return (
    <svg className="tlc-brand-mark" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <g transform="translate(32 32) scale(0.9) rotate(-24) translate(-32 -32)">
        <path
          fill="currentColor"
          fillRule="evenodd"
          d="M-2.13 29.51 C3.44 25.2, 10.39 24, 20.32 24 L43.68 24 C53.61 24, 60.56 25.2, 66.13 29.51 Q68.5 31.35, 68.5 31.94 L68.5 32.07 Q68.5 32.65, 66.13 34.49 C60.56 38.8, 53.61 40, 43.68 40 L20.32 40 C10.39 40, 3.44 38.8, -2.13 34.49 Q-4.5 32.65, -4.5 32.07 L-4.5 31.94 Q-4.5 31.35, -2.13 29.51 Z M20.51 27.8 h22.99 a4.2 4.2 0 0 1 0 8.4 h-22.99 a4.2 4.2 0 0 1 0 -8.4 Z"
        />
        <path
          d="M16.31 32 h31.39"
          stroke="currentColor"
          fill="none"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <rect x="20.25" y="29" width="23.5" height="6" rx="1.92" fill="#1399b4" />
      </g>
    </svg>
  );
}

/* ── Deck-arrangement glyphs — duplicated from src/app/BottomRail.tsx ────── */

type DeckArrangement = "stack" | "row" | "grid" | "free";

const ARRANGE_OPTIONS: {
  id: DeckArrangement;
  label: string;
  key: string;
  icon: ReactNode;
}[] = [
  {
    id: "stack",
    label: "Arrange decks in a column",
    key: "1",
    icon: (
      <svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true">
        <rect x="3" y="2" width="8" height="2.4" rx="1" fill="currentColor" />
        <rect x="3" y="5.8" width="8" height="2.4" rx="1" fill="currentColor" />
        <rect x="3" y="9.6" width="8" height="2.4" rx="1" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: "row",
    label: "Arrange decks in a row",
    key: "2",
    icon: (
      <svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true">
        <rect x="2" y="3" width="2.4" height="8" rx="1" fill="currentColor" />
        <rect x="5.8" y="3" width="2.4" height="8" rx="1" fill="currentColor" />
        <rect x="9.6" y="3" width="2.4" height="8" rx="1" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: "grid",
    label: "Arrange decks in a grid",
    key: "3",
    icon: (
      <svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true">
        <rect x="2" y="2" width="4.5" height="4.5" rx="1" fill="currentColor" />
        <rect x="7.5" y="2" width="4.5" height="4.5" rx="1" fill="currentColor" />
        <rect x="2" y="7.5" width="4.5" height="4.5" rx="1" fill="currentColor" />
        <rect x="7.5" y="7.5" width="4.5" height="4.5" rx="1" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: "free",
    label: "Restore the free (dragged) layout",
    key: "4",
    icon: (
      <svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true">
        <rect x="1.5" y="2.5" width="4" height="4" rx="1" fill="currentColor" />
        <rect x="8" y="1.5" width="4.5" height="4.5" rx="1" fill="currentColor" />
        <rect x="4" y="8" width="5" height="4.5" rx="1" fill="currentColor" />
      </svg>
    ),
  },
];

/** The arrangement segmented set — the four glyphs, each clickable with an
 *  active state. Placed inline in a bank (horizontal) or on a control tab
 *  (vertical); the container decides the axis, the buttons are the same. Each
 *  glyph's number key (1–4) binds through the system's ChromeHotkey, the same
 *  mechanism the shelves use — a control tab gets hotkeys with no bespoke code. */
function ArrangeGlyphs({
  arrangement,
  onArrange,
}: {
  arrangement: DeckArrangement;
  onArrange: (id: DeckArrangement) => void;
}) {
  return (
    <>
      {ARRANGE_OPTIONS.map((option) => (
        <ChromeHotkey
          key={`hk-${option.id}`}
          hotkey={option.key}
          onFire={() => onArrange(option.id)}
        />
      ))}
      {ARRANGE_OPTIONS.map((option) => (
        <button
          key={option.id}
          type="button"
          className="tlc-arrange-glyph"
          aria-label={`${option.label} (${option.key})`}
          aria-pressed={arrangement === option.id}
          data-active={arrangement === option.id ? "true" : undefined}
          onClick={() => onArrange(option.id)}
        >
          {option.icon}
        </button>
      ))}
    </>
  );
}

/* ── Drawer bodies — inert stand-ins wearing the real drawers' classes. ──── */

function LabSettingsDrawer({
  theme,
  motionReduced,
  onToggleMotion,
  autoSave = false,
  onToggleAutoSave,
  showDarkMode = true,
  showExtras = false,
}: {
  theme?: "light" | "dark";
  motionReduced: boolean;
  onToggleMotion: () => void;
  autoSave?: boolean;
  onToggleAutoSave?: () => void;
  /** The consolidated (pane A) experiment drops the dark-mode row entirely. */
  showDarkMode?: boolean;
  /** The consolidated experiment's extra stub: an Auto Save toggle. */
  showExtras?: boolean;
}) {
  return (
    <div className="tlc-settings-drawer-body">
      <h3 className="tlc-command-index-heading">Settings</h3>
      {showDarkMode ? (
        <div className="tlc-settings-drawer-row">
          <span>Dark mode</span>
          <input type="checkbox" checked={theme === "dark"} readOnly aria-label="Dark mode" />
        </div>
      ) : null}
      <div className="tlc-settings-drawer-row">
        <span>Reduce motion</span>
        <input
          type="checkbox"
          checked={motionReduced}
          onChange={onToggleMotion}
          aria-label="Reduce motion"
        />
      </div>
      {showExtras ? (
        // Stubbed — the toggle flips, but nothing is wired behind it.
        <div className="tlc-settings-drawer-row">
          <span>Auto Save</span>
          <input
            type="checkbox"
            checked={autoSave}
            onChange={onToggleAutoSave}
            aria-label="Auto Save"
          />
        </div>
      ) : null}
    </div>
  );
}

function LabCommandIndex() {
  const groups: { title: string; rows: [string, string][] }[] = [
    {
      title: "Canvas",
      rows: [
        ["Zoom in", "+"],
        ["Zoom out", "−"],
        ["Reset view", "0"],
      ],
    },
    {
      title: "Surfaces",
      rows: [
        ["Command index", "C"],
        ["Readout", "R"],
        ["Search", "S"],
      ],
    },
  ];
  return (
    <div className="tlc-command-index-body">
      {groups.map((group) => (
        <div className="tlc-command-index-group" key={group.title}>
          <h3 className="tlc-command-index-heading">{group.title}</h3>
          {group.rows.map(([commandLabel, key]) => (
            <button type="button" className="tlc-command-index-row" key={commandLabel}>
              <span className="tlc-command-index-label">{commandLabel}</span>
              <kbd>{key}</kbd>
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

function LabMapDrawer() {
  return (
    <div className="tlc-map-drawer-body">
      <h3 className="tlc-command-index-heading">Map</h3>
      {["active deck", "route position", "viewport", "layout mode"].map((label) => (
        <button type="button" className="tlc-command-index-row" key={label}>
          <span className="tlc-command-index-label">{label}</span>
          <kbd>live</kbd>
        </button>
      ))}
    </div>
  );
}

function LabSearchDrawer() {
  const rows = ["the-lab-attention", "the-lab-chrome", "the-lab-slide-card-treatments"];
  return (
    <div className="tlc-search-drawer-body">
      <h3 className="tlc-command-index-heading">Search</h3>
      {rows.map((row, index) => (
        <button type="button" className="tlc-command-index-row" key={row}>
          <span className="tlc-command-index-label">{row}</span>
          <kbd>{index + 1}</kbd>
        </button>
      ))}
    </div>
  );
}

/** The DOCK drawer is deliberately empty — the tab exists to feel a second
 *  bottom-bank shelf roll out, not to hold anything yet. */
function LabDockDrawer() {
  // Deliberately taller than any drawer depth or pane, so the containment
  // floor's scroll (thin, tokened — ChromeSystem.css "Chrome scroll") is always
  // on show here: vertically in a strip's fixed-depth bottom drawer, and against
  // the pane-height clamp everywhere else.
  const stubs = Array.from({ length: 24 }, (_, i) => {
    const decks = ["clockwork", "spectra", "freight", "service"];
    return `${decks[i % decks.length]}-slide-${String(i + 1).padStart(2, "0")}`;
  });
  return (
    <div className="tlc-dock-drawer-body">
      <h3 className="tlc-command-index-heading">Docked</h3>
      {stubs.map((stub, i) => (
        <button type="button" className="tlc-command-index-row" key={stub}>
          <span className="tlc-command-index-label">{stub}</span>
          <kbd>{i + 1}</kbd>
        </button>
      ))}
    </div>
  );
}

/** The display-only zoom + theme cluster's contents — the buttons that ride
 *  inside a control tab. The tab (supplied by the renderer, edge from the rail)
 *  wears the shared skin; this is just what it hosts. */
function LabClusterContent({ theme }: { theme: "light" | "dark" }) {
  return (
    <>
      <button type="button" tabIndex={-1} aria-label="Zoom out (display only)">
        −
      </button>
      <button type="button" className="tlc-cluster-readout" tabIndex={-1}>
        100%
      </button>
      <button type="button" tabIndex={-1} aria-label="Zoom in (display only)">
        +
      </button>
      <button type="button" tabIndex={-1} aria-label="Theme (display only)">
        {theme === "dark" ? "☀" : "☾"}
      </button>
    </>
  );
}

/* ── The item registry: chrome content, edge-agnostic ───────────────────── */

/**
 * One entry per chrome item, keyed by the ids the layout references. Each entry
 * carries EVERYTHING the primitives need to render the item EXCEPT its edge —
 * which the rail supplies at render time, so the same item reads correctly
 * wherever it's docked. A shelf's id is also its surface id (the single-surface
 * key it toggles); a control is static (never opens).
 */
type ChromeItemDef = (
  | {
      id: SurfaceId;
      kind: "shelf";
      label: string;
      icon?: ReactNode;
      iconScale?: number;
      mnemonicIndex?: number;
      hotkey?: string;
      panelLabel: string;
      panel: ReactNode;
    }
  | {
      id: string;
      kind: "control";
      label: string;
      /** Optional content-layout class the control tab wears (e.g. the cluster). */
      className?: string;
      content: ReactNode;
    }
) & {
  /** The edges this item may be dragged to (the escape hatch for content that
   *  can't reflow — see resolveDrop). Absent means every edge. */
  allowedEdges?: ChromeEdge[];
};

/* ── The pane's chrome, rendered from layout data ───────────────────────── */

function ChromeEmulation({
  tuning,
  dragEnabled,
  colors,
  initialLayout,
}: {
  tuning: Tuning;
  dragEnabled: boolean;
  colors: ChromeColors;
  initialLayout: () => ChromeLayoutState;
}) {
  const bench = useTestBenchPane();
  const { label } = bench;
  const idPrefix = `tlc-${label}`;

  // One chrome surface open at a time (duplicated single-surface rule from
  // useSurfaces.ts).
  const [activeSurface, setActiveSurface] = useState<SurfaceId | null>(null);
  const [arrangement, setArrangement] = useState<DeckArrangement>("free");
  const theme = useTestBenchTheme();
  const [motionReduced, setMotionReduced] = useState(false);
  // Stubbed pane-A setting — flips, but nothing rides behind it.
  const [autoSave, setAutoSave] = useState(false);
  // The chrome arrangement as data — test-bench-lifetime (resets on remount), per
  // pane, so each side stays independent. The drag controller rewrites it.
  const [layout, setLayout] = useState<ChromeLayoutState>(initialLayout);
  const activeSurfaceRef = useRef<SurfaceId | null>(null);
  activeSurfaceRef.current = activeSurface;
  // The pane element is the layout-coordinate root every drag measurement and
  // projection runs against (the test bench sits on a zoomed canvas).
  const paneRef = useRef<HTMLDivElement>(null);

  const toggleSurface = useCallback((id: SurfaceId) => {
    setActiveSurface((current) => (current === id ? null : id));
  }, []);
  const closeSurface = useCallback(() => setActiveSurface(null), []);

  // The tab-drag gesture: grip-down measures the rails, a move resolves a drop,
  // an up applies it through moveItem (or snaps the ghost home). Thresholds and
  // snap-back come live from the Drag & snap tuning group; grip-down closes any
  // open surface so a drawer doesn't hang open through the drag.
  const { drag, startDrag } = useChromeDrag({
    paneRef,
    setLayout,
    thresholds: { edgeSnapPx: tuning.edgeSnapPx, joinGapPx: tuning.joinGapPx },
    snapBackMs: tuning.snapBackMs,
    closeSurface,
    // Read at grip-down (never during render), so closing over the registry
    // declared below is safe — by then the const is long initialized.
    allowedEdgesFor: (itemId) => registry[itemId]?.allowedEdges,
  });

  // The drag-enabled toggle (Drag & snap settings): when OFF, no grip is wired
  // onto any tab (so the affordance disappears with the capability), and this
  // guard is the backstop — a stray grip-down can't start a drag. Passing an
  // undefined handler is what actually suppresses the grip (ChromeSystem renders
  // a grip only when it has a handler), keeping the primitives drag-agnostic.
  const onGripPointerDown = useCallback(
    (itemId: string, event: ReactPointerEvent) => {
      if (!dragEnabled) {
        return;
      }
      startDrag(itemId, event);
    },
    [dragEnabled, startDrag],
  );
  const gripHandler = dragEnabled ? onGripPointerDown : undefined;

  // Escape for the enclosing ChromeHotkeyScope: drop the open surface, and report
  // whether there was one — so Escape is only fenced when it actually dismissed
  // something (otherwise it falls through to the frame, then the app).
  const dismiss = useCallback(() => {
    if (activeSurfaceRef.current === null) {
      return false;
    }
    setActiveSurface(null);
    return true;
  }, []);

  const settingsDrawer = (extras: boolean) => (
    <LabSettingsDrawer
      theme={theme}
      motionReduced={motionReduced}
      onToggleMotion={() => setMotionReduced((current) => !current)}
      autoSave={autoSave}
      onToggleAutoSave={() => setAutoSave((current) => !current)}
      showDarkMode={!extras}
      showExtras={extras}
    />
  );

  // The registry: every chrome item keyed by id, content built from current
  // state. Edge is deliberately absent — the rail supplies it at render time.
  const registry: Record<string, ChromeItemDef> = {
    settings: {
      id: "settings",
      kind: "shelf",
      label: "Settings",
      icon: <LabShuttleMark />,
      iconScale: BRAND_MARK_SCALE,
      panelLabel: "Settings",
      panel: settingsDrawer(true),
    },
    arrange: {
      id: "arrange",
      kind: "control",
      label: "Deck arrangement",
      content: <ArrangeGlyphs arrangement={arrangement} onArrange={setArrangement} />,
    },
    command: {
      id: "command",
      kind: "shelf",
      label: "COMMAND",
      hotkey: "c",
      panelLabel: "Command index",
      panel: <LabCommandIndex />,
    },
    dock: {
      id: "dock",
      kind: "shelf",
      label: "DOCK",
      hotkey: "d",
      panelLabel: "Dock",
      panel: <LabDockDrawer />,
    },
    map: {
      id: "map",
      kind: "shelf",
      label: "MAP",
      hotkey: "m",
      panelLabel: "Canvas map",
      panel: <LabMapDrawer />,
    },
    search: {
      id: "search",
      kind: "shelf",
      label: "SEARCH",
      hotkey: "f",
      panelLabel: "Search",
      panel: <LabSearchDrawer />,
    },
    cluster: {
      id: "cluster",
      kind: "control",
      label: "View controls",
      className: "tlc-cluster",
      content: <LabClusterContent theme={theme} />,
      // No allowedEdges: the cluster reflows to a vertical stack on side rails
      // (the static-tab side-edge rules), so constraining it would retire a
      // capability the styling already supports. `allowedEdges` stays reserved
      // for content that truly can't reflow.
    },
  };

  // The item being dragged, and — for the rail it would join — the preview slot.
  // The spacer that opens the gap wears the dragged tab's box (icon/label), so
  // the gap reads as its size. `dock` shows no in-rail spacer (see the hint).
  const draggedDef = drag ? registry[drag.itemId] : undefined;
  const joinIndexFor = (railId: string): number | null =>
    drag && drag.verdict.kind === "join" && drag.verdict.railId === railId ? drag.verdict.index : null;

  // Render one rail: a strip drives the ride-along primitive from a rebuilt item
  // list; a bank generates a ChromeShelf / ChromeControlTab child per item. Both
  // take the rail's edge and offset — the item registry supplies the rest — plus
  // the drag wiring: a per-item grip, the source dim, and a preview spacer.
  const renderRail = (rail: ChromeRailSpec) => {
    if (rail.mode === "strip") {
      const items: ChromeStripItem[] = rail.itemIds.map((itemId) => {
        const def = registry[itemId];
        if (def.kind === "shelf") {
          return {
            id: def.id,
            kind: "shelf",
            label: def.label,
            icon: def.icon,
            iconScale: def.iconScale,
            mnemonicIndex: def.mnemonicIndex,
            hotkey: def.hotkey,
            panelLabel: def.panelLabel,
            panel: def.panel,
          };
        }
        return {
          id: def.id,
          kind: "control",
          label: def.label,
          className: def.className,
          content: def.content,
        };
      });
      const previewIndex = joinIndexFor(rail.id);
      if (previewIndex !== null && draggedDef) {
        items.splice(previewIndex, 0, {
          id: "__drop-spacer",
          kind: "spacer",
          label: draggedDef.label,
          icon: draggedDef.kind === "shelf" ? draggedDef.icon : undefined,
          iconScale: draggedDef.kind === "shelf" ? draggedDef.iconScale : undefined,
        });
      }
      return (
        <ChromeStripRail
          key={rail.id}
          edge={rail.edge}
          offset={rail.offset}
          railId={rail.id}
          draggingId={drag?.itemId ?? null}
          onItemGripPointerDown={gripHandler}
          items={items}
          openId={activeSurface}
          onToggle={(id) => toggleSurface(id as SurfaceId)}
          ariaLabel="Chrome rail"
          idPrefix={idPrefix}
          openMs={tuning.openMs}
          closeMs={tuning.closeMs}
          openEase={easeOpen(tuning.overshoot)}
          onPointerDown={fenceGesture}
        />
      );
    }
    const previewIndex = joinIndexFor(rail.id);
    const children = rail.itemIds.map((itemId) => {
      const def = registry[itemId];
      if (def.kind === "shelf") {
        return (
          <ChromeShelf
            key={def.id}
            edge={rail.edge}
            label={def.label}
            icon={def.icon}
            iconScale={def.iconScale}
            mnemonicIndex={def.mnemonicIndex}
            hotkey={def.hotkey}
            isOpen={activeSurface === def.id}
            onToggle={() => toggleSurface(def.id)}
            panelId={`${idPrefix}-${def.id}`}
            panelLabel={def.panelLabel}
            closeMs={tuning.closeMs}
            itemId={def.id}
            dragging={drag?.itemId === def.id}
            onGripPointerDown={gripHandler ? (event) => gripHandler(def.id, event) : undefined}
          >
            {def.panel}
          </ChromeShelf>
        );
      }
      return (
        <ChromeControlTab
          key={def.id}
          edge={rail.edge}
          label={def.label}
          className={def.className}
          itemId={def.id}
          dragging={drag?.itemId === def.id}
          onGripPointerDown={gripHandler ? (event) => gripHandler(def.id, event) : undefined}
        >
          {def.content}
        </ChromeControlTab>
      );
    });
    if (previewIndex !== null && draggedDef) {
      children.splice(
        previewIndex,
        0,
        <ChromeTab
          key="__drop-spacer"
          edge={rail.edge}
          label={draggedDef.label}
          icon={draggedDef.kind === "shelf" ? draggedDef.icon : undefined}
          iconScale={draggedDef.kind === "shelf" ? draggedDef.iconScale : undefined}
          spacer
        />,
      );
    }
    return (
      <ChromeBankRail
        key={rail.id}
        edge={rail.edge}
        offset={rail.offset}
        railId={rail.id}
        ariaLabel="Chrome rail"
        onPointerDown={fenceGesture}
      >
        {children}
      </ChromeBankRail>
    );
  };

  const dockHint = drag ? dockHintStyle(drag) : null;
  const joinHint = drag ? joinHintStyle(drag) : null;

  return (
    <div
      className="tlc-pane"
      data-theme={theme}
      style={{ ...tokenStyle(tuning), ...colorStyle(colors) }}
      ref={paneRef}
    >
      {/* One hotkey scope per pane, gated to the hovered pane, so A and B never
          both answer a key and the app's own keymap stays fenced. Every shelf
          under it binds its own hotkey; Escape drops the open surface. */}
      <ChromeHotkeyScope isActive={bench.isPointerInside} onDismiss={dismiss}>
        {layout.rails.map(renderRail)}
      </ChromeHotkeyScope>
      {/* Drag feedback, lifted above the rails in the pane's own coordinate box:
          the dock hint outlines a prospective detached rail; the join hint lights
          up the target rail you'd merge into; the ghost tracks the pointer. All
          live only while a drag is in flight. */}
      {dockHint ? <div className="chr-drop-hint" style={dockHint} /> : null}
      {joinHint ? <div className="chr-drop-hint" data-kind="join" style={joinHint} /> : null}
      {drag && draggedDef ? (
        <ChromeGhost
          drag={drag}
          content={{
            label: draggedDef.label,
            icon: draggedDef.kind === "shelf" ? draggedDef.icon : undefined,
            iconScale: draggedDef.kind === "shelf" ? draggedDef.iconScale : undefined,
          }}
          snapBackMs={tuning.snapBackMs}
        />
      ) : null}
    </div>
  );
}

/* ── The experiments: what a new test bench swaps out ─────────────────────── */

function ChromeExperimentA({
  tuning,
  dragEnabled,
  colors,
}: {
  tuning: Tuning;
  dragEnabled: boolean;
  colors: ChromeColors;
}) {
  return (
    <ChromeEmulation
      tuning={tuning}
      dragEnabled={dragEnabled}
      colors={colors}
      initialLayout={shippedChromeLayout}
    />
  );
}

function ChromeExperimentB({
  tuning,
  dragEnabled,
  colors,
}: {
  tuning: Tuning;
  dragEnabled: boolean;
  colors: ChromeColors;
}) {
  return (
    <ChromeEmulation
      tuning={tuning}
      dragEnabled={dragEnabled}
      colors={colors}
      initialLayout={exploratoryChromeLayout}
    />
  );
}

type ChromeSettingsProps = {
  tuning: Tuning;
  onChange: (next: Tuning) => void;
  dragEnabled: boolean;
  onDragEnabledChange: (next: boolean) => void;
  colors: ChromeColors;
  onColorsChange: (next: ChromeColors) => void;
};

/** The shared settings: the frame's shell around this experiment's groups. The
 *  Drag & snap group carries the thresholds AND the on/off drag toggle — drag is
 *  a per-pane capability, so an "off" here disarms just this side; the toggle is
 *  a radio set (TestBenchRadio) so both states show at once. The Chrome colors group
 *  overrides the ambient skin tokens, per pane and independently. */
function ChromeSettings({
  tuning,
  onChange,
  dragEnabled,
  onDragEnabledChange,
  colors,
  onColorsChange,
}: ChromeSettingsProps) {
  // The pane's live theme (read from the pane contract, which the drawer carries
  // even though it renders over the opposing pane) picks which default an
  // untouched swatch shows — so light and dark each display their own token.
  const { theme } = useTestBenchPane();
  const themeDefaults = THEME_CHROME_COLORS[theme];
  return (
    <TestBenchSettings>
      <TestBenchSettingsGroup title="Drawer motion">
        <TestBenchSliders sliders={MOTION_SLIDERS} values={tuning} onChange={onChange} />
      </TestBenchSettingsGroup>
      <TestBenchSettingsGroup title="Tab geometry">
        <TestBenchSliders sliders={GEOMETRY_SLIDERS} values={tuning} onChange={onChange} />
      </TestBenchSettingsGroup>
      <TestBenchSettingsGroup title="Hover & accents">
        <TestBenchSliders sliders={ACCENT_SLIDERS} values={tuning} onChange={onChange} />
      </TestBenchSettingsGroup>
      <TestBenchSettingsGroup title="Drag & snap">
        <TestBenchRadio
          label="drag"
          value={dragEnabled ? "on" : "off"}
          options={["on", "off"] as const}
          onChange={(next) => onDragEnabledChange(next === "on")}
        />
        <TestBenchSliders sliders={DRAG_SLIDERS} values={tuning} onChange={onChange} />
      </TestBenchSettingsGroup>
      <TestBenchSettingsGroup title="Chrome colors">
        {CHROME_COLOR_ROWS.map(({ key, label }) => (
          <TestBenchColor
            key={key}
            label={label}
            // Untouched → the theme's own token, for display only (no override is
            // written until the operator picks a colour). Touched → the override.
            value={colors[key] ?? themeDefaults[key]}
            onChange={(next) => onColorsChange({ ...colors, [key]: next })}
          />
        ))}
        {/* Reset drops every override back to null, so the chrome falls back to
            the theme; disabled while nothing is overridden. */}
        <button
          type="button"
          className="tlc-color-reset"
          disabled={!hasColorOverride(colors)}
          onClick={() => onColorsChange(NO_CHROME_COLORS)}
        >
          reset to theme
        </button>
      </TestBenchSettingsGroup>
    </TestBenchSettings>
  );
}

function ChromeSettingsA(props: ChromeSettingsProps) {
  return <ChromeSettings {...props} />;
}

function ChromeSettingsB(props: ChromeSettingsProps) {
  return <ChromeSettings {...props} />;
}

export function ChromeLabSlide() {
  // Pane A is the landed Shuttle reference. Pane B starts visibly exploratory:
  // chunkier tabs, more air between banked tabs, a small peek tuck, and a bolder
  // back-out drawer motion. Both remain independently tunable.
  const SHIPPED_TUNING: Tuning = { ...DEFAULT_TUNING, closeMs: DEFAULT_TUNING.openMs, hoverLift: 3 };
  const EXPLORATORY_TUNING: Tuning = {
    ...DEFAULT_TUNING,
    openMs: 360,
    closeMs: 280,
    overshoot: 0.35,
    tabDepth: 38,
    corner: 14,
    tabGap: 8,
    hoverLift: 5,
    mnemWeight: 3,
    peek: 5,
    ghostOpacity: 0.72,
  };
  const [tuningA, setTuningA] = useState<Tuning>(SHIPPED_TUNING);
  const [tuningB, setTuningB] = useState<Tuning>(EXPLORATORY_TUNING);
  // Drag is a per-pane capability (default on) — a boolean, so it rides beside
  // the numeric Tuning rather than inside it (TestBenchSliders is number-only).
  const [dragEnabledA, setDragEnabledA] = useState(true);
  const [dragEnabledB, setDragEnabledB] = useState(true);
  // Chrome-colour overrides — per pane, starting untouched (inherit the theme),
  // test bench state like dragEnabled rather than numeric Tuning.
  // Only the accent is a true override in the promoted set — the serialized
  // fill/seams/inks matched the dark theme's inherited values exactly, so they
  // stay null (inherit) and the pane still themes correctly in light.
  const [colorsA, setColorsA] = useState<ChromeColors>({ ...NO_CHROME_COLORS, accent: "#1599b4" });
  const [colorsB, setColorsB] = useState<ChromeColors>({
    ...NO_CHROME_COLORS,
    panel: "#f7efe2",
    grid: "#8b6b3e",
    accent: "#d05c26",
  });

  return (
    <TestBenchSlide
      slideId="the-lab-chrome"
      titlePrefix="Chrome Treatment"
      paneA={<ChromeExperimentA tuning={tuningA} dragEnabled={dragEnabledA} colors={colorsA} />}
      paneB={<ChromeExperimentB tuning={tuningB} dragEnabled={dragEnabledB} colors={colorsB} />}
      settingsA={
        <ChromeSettingsA
          tuning={tuningA}
          onChange={setTuningA}
          dragEnabled={dragEnabledA}
          onDragEnabledChange={setDragEnabledA}
          colors={colorsA}
          onColorsChange={setColorsA}
        />
      }
      settingsB={
        <ChromeSettingsB
          tuning={tuningB}
          onChange={setTuningB}
          dragEnabled={dragEnabledB}
          onDragEnabledChange={setDragEnabledB}
          colors={colorsB}
          onColorsChange={setColorsB}
        />
      }
    />
  );
}
