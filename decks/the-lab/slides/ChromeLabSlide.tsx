import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  BenchSettings,
  BenchSettingsGroup,
  BenchSlide,
  BenchSliders,
  isTextEntryTarget,
  useBenchPane,
} from "./Bench";
import type { BenchSliderDef } from "./Bench";
import { fenceGesture } from "./interaction";
import "./ChromeLabSlide.css";

/**
 * Chrome Motion Testbed — a bench (see Bench.tsx) whose experiment is a CARBON
 * COPY of the app's rail/shelf chrome: the markup below is duplicated
 * line-for-line from src/app/Shelf.tsx, BottomRail.tsx and ShuttleMark.tsx
 * (classes renamed `shelf-*` → `tlc-shelf-*` etc.), the hotkey table from
 * src/app/keymap.ts, and the tlc- styles in ChromeLabSlide.css mirror global.css's
 * rail/shelf block value-for-value. Nothing is imported from the app — the
 * copies are free to be pushed around — but an untouched pane IS the shipping
 * chrome, so any tuned delta reads directly as a patch against the source
 * files.
 *
 * Two deliberate divergences from the app's composition: the right-rail
 * READOUT/SEARCH pair is retired from the bench (the bank mechanics they
 * exercised survive on the bottom rail), and a bench-only DOCK tab explores
 * the left edge — an edge the app doesn't use yet.
 */

/* ── The single-surface rule from src/app/useSurfaces.ts, over the bench's
      own surface set. ──────────────────────────────────────────────────────── */

type SurfaceId = "command" | "settings" | "dock";

type ShelfEdge = "bottom" | "left";

type Tuning = {
  openMs: number;
  closeMs: number;
  overshoot: number;
  tabH: number;
  tabW: number;
  corner: number;
  tabGap: number;
  hoverLift: number;
  mnemWeight: number;
  peek: number;
};

/** Production values, knob for knob — pane A at rest is the shipping chrome.
 *  The source of each literal is noted so a tuned delta lands in the right file. */
const DEFAULT_TUNING: Tuning = {
  // --shuttle-motion-micro-duration (global.css :root)
  openMs: 240,
  // The app has no close animation — drawers unmount instantly (Shelf.tsx).
  closeMs: 0,
  // 0 keeps the production `ease-out`; above 0 maps to a back-out bezier.
  overshoot: 0,
  // --shelf-tab-h: 2rem (global.css .shelf)
  tabH: 32,
  // --shelf-tab-w: 1.7rem (global.css .shelf)
  tabW: 27.2,
  // Tab border-radius 8px; the panel's far corner rides along at corner + 2
  // (production 10px).
  corner: 8,
  // The bank's -1px border-merge overlap (.rail-bottom .shelf + .shelf).
  tabGap: -1,
  // The 1px hover/expanded nudge (.shelf-tab:hover translate).
  hoverLift: 1,
  // Mnemonic underline: text-decoration-thickness 2px (.shelf-mnemonic).
  mnemWeight: 2,
  // The app's closed tabs sit fully on the edge — no tuck.
  peek: 0,
};

/* The knobs, grouped by what they control (the settings-drawer convention). */
const MOTION_SLIDERS: BenchSliderDef<Tuning>[] = [
  { key: "openMs", label: "open ms", min: 60, max: 600, step: 20 },
  { key: "closeMs", label: "close ms", min: 0, max: 600, step: 20 },
  { key: "overshoot", label: "overshoot", min: 0, max: 0.9, step: 0.05 },
];

const GEOMETRY_SLIDERS: BenchSliderDef<Tuning>[] = [
  { key: "tabH", label: "tab h", min: 24, max: 48, step: 1 },
  { key: "tabW", label: "tab w", min: 20, max: 40, step: 0.2 },
  { key: "corner", label: "corner r", min: 0, max: 18, step: 1 },
  { key: "tabGap", label: "tab gap", min: -2, max: 16, step: 1 },
  { key: "peek", label: "peek hide", min: 0, max: 20, step: 1 },
];

const ACCENT_SLIDERS: BenchSliderDef<Tuning>[] = [
  { key: "hoverLift", label: "hover lift", min: 0, max: 8, step: 1 },
  { key: "mnemWeight", label: "mnem weight", min: 0, max: 4, step: 0.5 },
];

/** Overshoot maps to a back-out cubic-bezier whose second control point rises
 *  past 1 — the drawer springs a touch beyond flush before settling. At 0 it
 *  returns the production `ease-out` verbatim. */
function easeOpen(overshoot: number): string {
  if (overshoot <= 0.001) {
    return "ease-out";
  }
  return `cubic-bezier(0.34, ${(1 + overshoot * 1.2).toFixed(3)}, 0.64, 1)`;
}

/* ── Duplicated from src/app/ShuttleMark.tsx ────────────────────────────── */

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

/* ── Duplicated from src/app/Shelf.tsx ──────────────────────────────────── */

type LabShelfProps = {
  /** "COMMAND" string OR an icon element. */
  label: ReactNode;
  /** Which letter gets the accent underline; undefined for icon tabs. */
  mnemonicIndex?: number;
  /** Required when label is an icon (the tab has no text to name it). */
  ariaLabel?: string;
  edge: ShelfEdge;
  isOpen: boolean;
  onToggle: () => void;
  panelId: string;
  /** aria-label for the panel dialog. */
  panelLabel: string;
  /** Bench-only: how long the close animation lingers before unmount (the app
   *  unmounts instantly, i.e. 0). */
  closeMs: number;
  /** Panel content; unmounted while closed. */
  children: ReactNode;
};

/** A text tab's mnemonic letter, underlined in accent. */
function renderTabLabel(label: ReactNode, mnemonicIndex: number | undefined): ReactNode {
  if (typeof label !== "string" || mnemonicIndex === undefined) {
    return label;
  }

  const before = label.slice(0, mnemonicIndex);
  const mnemonic = label.slice(mnemonicIndex, mnemonicIndex + 1);
  const after = label.slice(mnemonicIndex + 1);

  return (
    <>
      {before}
      <span className="tlc-shelf-mnemonic">{mnemonic}</span>
      {after}
    </>
  );
}

/**
 * A drawer pulled out of the viewport edge, seen from above. The tab is the
 * drawer's lip; the body is revealed beneath it, between the risen tab and the
 * edge. Closed, only the tab shows, sitting on the edge. Open, a slab (tab +
 * body) lifts out of flow and rises so the body clears the edge, while a
 * tab-sized spacer holds the shelf's place in the rail so neighbors never
 * shift. The body unmounts when closed — after the bench's close animation,
 * when one is dialed in.
 */
function LabShelf({
  label,
  mnemonicIndex,
  ariaLabel,
  edge,
  isOpen,
  onToggle,
  panelId,
  panelLabel,
  closeMs,
  children,
}: LabShelfProps) {
  const isIcon = typeof label !== "string";

  // Bench-only close path: on open→closed with a non-zero close time, keep the
  // slab mounted under data-closing while the set-down animation runs, then
  // unmount — which at closeMs 0 collapses to the app's instant unmount.
  const [closing, setClosing] = useState(false);
  const wasOpenRef = useRef(isOpen);
  useEffect(() => {
    const wasOpen = wasOpenRef.current;
    wasOpenRef.current = isOpen;
    if (isOpen) {
      setClosing(false);
      return;
    }
    if (wasOpen && closeMs > 0) {
      setClosing(true);
      const timer = window.setTimeout(() => setClosing(false), closeMs);
      return () => window.clearTimeout(timer);
    }
  }, [isOpen, closeMs]);

  const tab = (
    <button
      type="button"
      className="tlc-shelf-tab"
      data-edge={edge}
      data-icon={isIcon ? "true" : undefined}
      aria-expanded={isOpen}
      aria-controls={panelId}
      aria-label={ariaLabel}
      onClick={onToggle}
    >
      {renderTabLabel(label, mnemonicIndex)}
    </button>
  );

  return (
    <div
      className="tlc-shelf"
      data-edge={edge}
      data-open={isOpen ? "true" : undefined}
      onPointerDown={fenceGesture}
    >
      {isOpen || closing ? (
        <>
          {/* Inert tab-sized spacer: keeps the shelf's width/height in the rail
              flow so lifting the slab out of flow leaves neighbors put. */}
          <span
            className="tlc-shelf-tab tlc-shelf-tab-spacer"
            data-edge={edge}
            data-icon={isIcon ? "true" : undefined}
            aria-hidden="true"
          >
            {renderTabLabel(label, mnemonicIndex)}
          </span>
          <div
            className="tlc-shelf-slab"
            data-edge={edge}
            data-closing={closing && !isOpen ? "true" : undefined}
          >
            {tab}
            <section
              className="tlc-shelf-panel"
              data-edge={edge}
              id={panelId}
              role="dialog"
              aria-modal="false"
              aria-label={panelLabel}
            >
              {children}
            </section>
          </div>
        </>
      ) : (
        tab
      )}
    </div>
  );
}

/* ── Duplicated from src/app/BottomRail.tsx ─────────────────────────────── */

type DeckArrangement = "stack" | "row" | "grid" | "free";

/** The four deck arrangements, each a tiny glyph and its hotkey (1–4). */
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

/* ── Drawer bodies — inert stand-ins wearing the real drawers' classes.
      Typography/padding duplicate global.css's body styles; content is a small
      representative sample (the real palettes are live app surfaces). ─────── */

function LabSettingsDrawer({
  theme,
  motionReduced,
  onToggleTheme,
  onToggleMotion,
}: {
  theme: "light" | "dark";
  motionReduced: boolean;
  onToggleTheme: () => void;
  onToggleMotion: () => void;
}) {
  return (
    <div className="tlc-settings-drawer-body">
      <h3 className="tlc-command-index-heading">Settings</h3>
      <div className="tlc-settings-drawer-row">
        <span>Dark mode</span>
        <input
          type="checkbox"
          checked={theme === "dark"}
          onChange={onToggleTheme}
          aria-label="Dark mode"
        />
      </div>
      <div className="tlc-settings-drawer-row">
        <span>Reduce motion</span>
        <input
          type="checkbox"
          checked={motionReduced}
          onChange={onToggleMotion}
          aria-label="Reduce motion"
        />
      </div>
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

/** The left-edge DOCK drawer is deliberately empty — the tab exists to feel a
 *  third edge's roll-out, not to hold anything yet. */
function LabDockDrawer() {
  return <div className="tlc-dock-drawer-body">nothing docked yet</div>;
}

/* ── The emulation pane ─────────────────────────────────────────────────── */

type BenchAction =
  | { kind: "surface"; id: SurfaceId }
  | { kind: "dismiss" }
  | { kind: "arrange"; id: DeckArrangement }
  | { kind: "zoom"; direction: 1 | -1 }
  | { kind: "zoomReset" };

/** The chrome-relevant subset of src/app/keymap.ts, duplicated: COMMAND's C,
 *  arrangements 1–4, zoom −/=/0, Escape for the open drawer. Plus the bench's
 *  own D for the left-edge DOCK tab. (S belongs to the frame — it opens the
 *  bench settings bank.) */
function benchActionForKey(event: KeyboardEvent): BenchAction | null {
  if (event.key === "Escape") {
    return { kind: "dismiss" };
  }

  if (isTextEntryTarget(event.target)) {
    return null;
  }

  // Plain-key bindings must not shadow browser shortcuts like Cmd+R or Ctrl+-.
  if (event.metaKey || event.ctrlKey || event.altKey) {
    return null;
  }

  switch (event.key) {
    case "=":
    case "+":
      return { kind: "zoom", direction: 1 };
    case "-":
      return { kind: "zoom", direction: -1 };
    case "0":
      return { kind: "zoomReset" };
    case "1":
      return { kind: "arrange", id: "stack" };
    case "2":
      return { kind: "arrange", id: "row" };
    case "3":
      return { kind: "arrange", id: "grid" };
    case "4":
      return { kind: "arrange", id: "free" };
    case "c":
    case "C":
      return { kind: "surface", id: "command" };
    case "d":
    case "D":
      return { kind: "surface", id: "dock" };
    // No X here: the pane models exportAvailable=false (see the bottom rail).
    default:
      return null;
  }
}

type ChromeEmulationProps = {
  tuning: Tuning;
};

/** One pane's self-contained chrome emulation: the carbon bottom rail, the
 *  bench-only dock rail, and the pane-scoped app state they display. */
function ChromeEmulation({ tuning }: ChromeEmulationProps) {
  const bench = useBenchPane();
  const { label } = bench;
  // One chrome surface open at a time; a surface's own summon toggles it away
  // (duplicated single-surface rule from useSurfaces.ts).
  const [activeSurface, setActiveSurface] = useState<SurfaceId | null>(null);
  // Pane-local stand-ins for the app state the real rails display.
  const [arrangement, setArrangement] = useState<DeckArrangement>("free");
  const [zoomPercent, setZoomPercent] = useState(100);
  // Starts on the app's live theme so the pane initially matches its host; the
  // pane-scoped token blocks in ChromeLabSlide.css make the toggle real either way.
  const [theme, setTheme] = useState<"light" | "dark">(() =>
    document.documentElement.dataset.theme === "dark" ? "dark" : "light",
  );
  const [motionReduced, setMotionReduced] = useState(false);
  const activeSurfaceRef = useRef<SurfaceId | null>(null);
  activeSurfaceRef.current = activeSurface;

  const toggleSurface = useCallback((id: SurfaceId) => {
    setActiveSurface((current) => (current === id ? null : id));
  }, []);

  const zoomStep = useCallback((direction: 1 | -1) => {
    setZoomPercent((current) =>
      Math.round(Math.min(400, Math.max(10, direction === 1 ? current * 1.2 : current / 1.2))),
    );
  }, []);

  // The keyboard→chrome path, duplicated from CanvasScene's window keydown
  // wiring — but capture-phase and gated to the hovered pane, stopping
  // propagation so a bench key doesn't also summon the app's real chrome.
  // Escape is claimed only while a drawer is open; otherwise it falls through
  // to the frame (settings bank) and then the app.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!bench.isPointerInside()) {
        return;
      }
      const action = benchActionForKey(event);
      if (!action) {
        return;
      }
      if (action.kind === "dismiss" && activeSurfaceRef.current === null) {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      switch (action.kind) {
        case "surface":
          toggleSurface(action.id);
          break;
        case "dismiss":
          setActiveSurface(null);
          break;
        case "arrange":
          setArrangement(action.id);
          break;
        case "zoom":
          zoomStep(action.direction);
          break;
        case "zoomReset":
          setZoomPercent(100);
          break;
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [bench, toggleSurface, zoomStep]);

  // Chrome geometry and motion ride CSS custom properties so the sliders
  // retune the live rails without a re-layout of the component tree.
  const paneStyle = {
    "--tlc-open-ms": `${tuning.openMs}ms`,
    "--tlc-open-ease": easeOpen(tuning.overshoot),
    "--tlc-close-ms": `${tuning.closeMs}ms`,
    "--tlc-shelf-tab-h": `${tuning.tabH}px`,
    "--tlc-shelf-tab-w": `${tuning.tabW}px`,
    "--tlc-corner": `${tuning.corner}px`,
    "--tlc-tab-gap": `${tuning.tabGap}px`,
    "--tlc-hover-lift": `${tuning.hoverLift}px`,
    "--tlc-mnem-weight": `${tuning.mnemWeight}px`,
    "--tlc-peek": `${tuning.peek}px`,
  } as React.CSSProperties;

  const shelfProps = { closeMs: tuning.closeMs };

  return (
    <div className="tlc-pane" data-theme={theme} style={paneStyle}>
      {/* The bottom edge rail: settings mark tab, command tab, and a
          right-aligned cluster (duplicated from BottomRail.tsx). */}
      <nav className="tlc-rail tlc-rail-bottom" aria-label="Chrome rail">
        <LabShelf
          label={<LabShuttleMark />}
          ariaLabel="Settings"
          edge="bottom"
          isOpen={activeSurface === "settings"}
          onToggle={() => toggleSurface("settings")}
          panelId={`tlc-${label}-settings-drawer`}
          panelLabel="Settings"
          {...shelfProps}
        >
          <LabSettingsDrawer
            theme={theme}
            motionReduced={motionReduced}
            onToggleTheme={() => setTheme((current) => (current === "dark" ? "light" : "dark"))}
            onToggleMotion={() => setMotionReduced((current) => !current)}
          />
        </LabShelf>
        <LabShelf
          label="COMMAND"
          mnemonicIndex={0}
          edge="bottom"
          isOpen={activeSurface === "command"}
          onToggle={() => toggleSurface("command")}
          panelId={`tlc-${label}-command-index`}
          panelLabel="Command index"
          {...shelfProps}
        >
          <LabCommandIndex />
        </LabShelf>
        {/* The real rail mounts an EXPORT shelf only when the dev export
            service answers (exportAvailable). The pane models the false
            baseline — which also keeps the full bank inside its 423px width
            (the app itself would clip identically in a viewport this narrow). */}
        <div
          className="tlc-rail-arrange"
          role="group"
          aria-label="Deck arrangement"
          onPointerDown={fenceGesture}
        >
          {ARRANGE_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              className="tlc-rail-arrange-button"
              aria-label={`${option.label} (${option.key})`}
              aria-pressed={arrangement === option.id}
              data-active={arrangement === option.id ? "true" : undefined}
              onClick={() => setArrangement(option.id)}
            >
              {option.icon}
            </button>
          ))}
        </div>
        <div className="tlc-rail-cluster" onPointerDown={fenceGesture}>
          <button type="button" aria-label="Zoom out" onClick={() => zoomStep(-1)}>
            −
          </button>
          <button
            type="button"
            className="tlc-rail-zoom-readout"
            aria-label="Reset zoom"
            onClick={() => setZoomPercent(100)}
          >
            {zoomPercent}%
          </button>
          <button type="button" aria-label="Zoom in" onClick={() => zoomStep(1)}>
            +
          </button>
          <button
            type="button"
            aria-label="Toggle dark mode"
            onClick={() => setTheme((current) => (current === "dark" ? "light" : "dark"))}
          >
            {theme === "dark" ? "☀" : "☾"}
          </button>
        </div>
      </nav>

      {/* The bench-only left edge rail: one DOCK tab, empty on purpose — it
          exists to feel a drawer rolling out of an edge the app doesn't use. */}
      <nav className="tlc-rail tlc-rail-left" aria-label="Dock rail">
        <LabShelf
          label="DOCK"
          mnemonicIndex={0}
          edge="left"
          isOpen={activeSurface === "dock"}
          onToggle={() => toggleSurface("dock")}
          panelId={`tlc-${label}-dock-drawer`}
          panelLabel="Dock"
          {...shelfProps}
        >
          <LabDockDrawer />
        </LabShelf>
      </nav>
    </div>
  );
}

/* ── The experiments: what a new bench swaps out ────────────────────────── */

/** Pane A's occupant — the shipping chrome, verbatim (every knob at its
 *  production value). */
function ChromeExperimentA({ tuning }: ChromeEmulationProps) {
  return <ChromeEmulation tuning={tuning} />;
}

/** Pane B's occupant — the same emulation at B's springier stance. */
function ChromeExperimentB({ tuning }: ChromeEmulationProps) {
  return <ChromeEmulation tuning={tuning} />;
}

type ChromeSettingsProps = {
  tuning: Tuning;
  onChange: (next: Tuning) => void;
};

/** The shared settings: the frame's shell around this experiment's groups. */
function ChromeSettings({ tuning, onChange }: ChromeSettingsProps) {
  return (
    <BenchSettings>
      <BenchSettingsGroup title="Drawer motion">
        <BenchSliders sliders={MOTION_SLIDERS} values={tuning} onChange={onChange} />
      </BenchSettingsGroup>
      <BenchSettingsGroup title="Tab geometry">
        <BenchSliders sliders={GEOMETRY_SLIDERS} values={tuning} onChange={onChange} />
      </BenchSettingsGroup>
      <BenchSettingsGroup title="Hover & accents">
        <BenchSliders sliders={ACCENT_SLIDERS} values={tuning} onChange={onChange} />
      </BenchSettingsGroup>
    </BenchSettings>
  );
}

/** Pane A's settings bank. */
function ChromeSettingsA(props: ChromeSettingsProps) {
  return <ChromeSettings {...props} />;
}

/** Pane B's settings bank. */
function ChromeSettingsB(props: ChromeSettingsProps) {
  return <ChromeSettings {...props} />;
}

export function ChromeLabSlide() {
  // A: the shipping chrome, verbatim. B: a springier stance — overshoot, a
  // real close animation, roomier rounding — for the side-by-side. Same knob
  // set, different start.
  const [tuningA, setTuningA] = useState<Tuning>({ ...DEFAULT_TUNING });
  const [tuningB, setTuningB] = useState<Tuning>({
    ...DEFAULT_TUNING,
    overshoot: 0.55,
    closeMs: 200,
    corner: 14,
    tabGap: 6,
    peek: 8,
  });

  return (
    <BenchSlide
      slideId="the-lab-chrome"
      titlePrefix="Chrome Treatment"
      paneA={<ChromeExperimentA tuning={tuningA} />}
      paneB={<ChromeExperimentB tuning={tuningB} />}
      settingsA={<ChromeSettingsA tuning={tuningA} onChange={setTuningA} />}
      settingsB={<ChromeSettingsB tuning={tuningB} onChange={setTuningB} />}
    />
  );
}
