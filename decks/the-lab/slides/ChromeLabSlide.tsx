import { useCallback, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  BenchSettings,
  BenchSettingsGroup,
  BenchSlide,
  BenchSliders,
  useBenchPane,
  useBenchTheme,
} from "./Bench";
import type { BenchSliderDef } from "./Bench";
import {
  ChromeBankRail,
  ChromeControlTab,
  ChromeHotkey,
  ChromeHotkeyScope,
  ChromeShelf,
  ChromeStripRail,
  type ChromeEdge,
  type ChromeStripItem,
} from "./ChromeSystem";
import { fenceGesture } from "./interaction";
import "./ChromeLabSlide.css";

/**
 * Chrome Treatment bench — both panes now compose the SAME reusable CHROME
 * SYSTEM (see ChromeSystem.tsx: rails, tabs, shelves, banks, strips) the SAME
 * way, from an identical initial condition: a left-edge STRIP (brand/settings
 * mark + arrange control, ride-along) and a bottom BANK (command + dock — two
 * independent shelves — plus the display cluster).
 *
 * Pane A and pane B start identical and stay INDEPENDENTLY tunable: each pane
 * owns its own tuning state and settings drawer, so a slider moves only its own
 * side. Both lay the chrome out exactly where pane A's did — so pane B's left
 * strip overlaps the center seam by design, until a follow-up pass repositions
 * the rails per pane.
 *
 * The bench's tuning (below) writes the system's whole token contract as CSS
 * custom properties on the pane, so the sliders retune every rail in lockstep.
 * Each token's source literal in the real app chrome is noted so a tuned delta
 * lands in the right file.
 */

type SurfaceId = "command" | "settings" | "dock" | "pins";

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
};

/* The knobs, grouped by what they control (the settings-drawer convention). */
const MOTION_SLIDERS: BenchSliderDef<Tuning>[] = [
  { key: "openMs", label: "open ms", min: 60, max: 600, step: 20 },
  { key: "closeMs", label: "close ms", min: 0, max: 600, step: 20 },
  { key: "overshoot", label: "overshoot", min: 0, max: 0.9, step: 0.05 },
];

const GEOMETRY_SLIDERS: BenchSliderDef<Tuning>[] = [
  { key: "tabDepth", label: "tab depth", min: 20, max: 48, step: 1 },
  { key: "corner", label: "corner r", min: 0, max: 18, step: 1 },
  { key: "tabGap", label: "tab gap", min: -2, max: 16, step: 1 },
  { key: "peek", label: "peek hide", min: 0, max: 20, step: 1 },
];

const ACCENT_SLIDERS: BenchSliderDef<Tuning>[] = [
  { key: "hoverLift", label: "hover lift", min: 0, max: 8, step: 1 },
  { key: "mnemWeight", label: "mnem weight", min: 0, max: 4, step: 0.5 },
];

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

/** Map the bench's tuning to the chrome system's token contract on the pane. */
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
  } as CSSProperties;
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

/** The right-edge DOCK drawer is deliberately empty — the tab exists to feel a
 *  third edge's roll-out, not to hold anything yet. */
function LabDockDrawer() {
  return <div className="tlc-dock-drawer-body">nothing docked yet</div>;
}

/** PINS — a second inert dock drawer. It gives the right strip a neighbour so the
 *  ride-along reads: opening DOCK slides PINS along, still visible, and vice
 *  versa; only the open shelf is contiguous with the drawn-out drawer. */
function LabPinsDrawer() {
  return <div className="tlc-dock-drawer-body">nothing pinned yet</div>;
}

/** The display-only zoom + theme cluster — a static chrome tab (never opens), so
 *  it wears the same skin and answers the same tokens (thickness, rounding,
 *  hover-lift) as every other tab on the rail. */
function LabCluster({ theme }: { theme: "light" | "dark" }) {
  return (
    <ChromeControlTab edge="bottom" label="View controls" className="tlc-cluster">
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
    </ChromeControlTab>
  );
}

/* ── The pane's chrome, composed from the system ────────────────────────── */

/**
 * "standard" is the carbon copy — a bottom bank (settings + command + arrange
 * set + cluster) and a right-edge dock. "consolidated" is pane A's experiment —
 * the brand/settings mark and the arrange control gather onto a left-edge strip
 * (ride-along), the bottom bank keeps only command + cluster, dock retires.
 */
type ChromeVariant = "standard" | "consolidated";

function ChromeEmulation({ tuning, variant }: { tuning: Tuning; variant: ChromeVariant }) {
  const bench = useBenchPane();
  const { label } = bench;
  const consolidated = variant === "consolidated";
  const idPrefix = `tlc-${label}`;

  // One chrome surface open at a time (duplicated single-surface rule from
  // useSurfaces.ts).
  const [activeSurface, setActiveSurface] = useState<SurfaceId | null>(null);
  const [arrangement, setArrangement] = useState<DeckArrangement>("free");
  const theme = useBenchTheme();
  const [motionReduced, setMotionReduced] = useState(false);
  // Stubbed pane-A setting — flips, but nothing rides behind it.
  const [autoSave, setAutoSave] = useState(false);
  const activeSurfaceRef = useRef<SurfaceId | null>(null);
  activeSurfaceRef.current = activeSurface;

  const toggleSurface = useCallback((id: SurfaceId) => {
    setActiveSurface((current) => (current === id ? null : id));
  }, []);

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

  // Pane A's left strip: settings shelf + arrange control, a connected
  // ride-along set. openId is the shared surface state; the control tab is
  // static (never opens).
  const stripItems: ChromeStripItem[] = [
    {
      id: "settings",
      kind: "shelf",
      label: "Settings",
      icon: <LabShuttleMark />,
      iconScale: BRAND_MARK_SCALE,
      panelLabel: "Settings",
      panel: settingsDrawer(true),
    },
    {
      id: "arrange",
      kind: "control",
      label: "Deck arrangement",
      content: <ArrangeGlyphs arrangement={arrangement} onArrange={setArrangement} />,
    },
  ];

  // Pane B's right strip: two stacked shelves (DOCK + PINS), the ride-along
  // validated on the right edge — a mirror of pane A's left strip. Opening one
  // slides the pair to that shelf's lip so its neighbour stays visible.
  const rightStripItems: ChromeStripItem[] = [
    {
      id: "dock",
      kind: "shelf",
      label: "DOCK",
      mnemonicIndex: 0,
      panelLabel: "Dock",
      panel: <LabDockDrawer />,
    },
    {
      id: "pins",
      kind: "shelf",
      label: "PINS",
      mnemonicIndex: 0,
      panelLabel: "Pins",
      panel: <LabPinsDrawer />,
    },
  ];

  // COMMAND shelf — a bottom-bank member in A, but B lifts it to the top-right
  // as a worked top-edge example: same shelf, different edge (it drops downward)
  // and align "end" so the panel opens leftward into the pane, not past the edge.
  const commandShelf = (edge: ChromeEdge, align: "start" | "end" = "start") => (
    <ChromeShelf
      edge={edge}
      align={align}
      label="COMMAND"
      hotkey="c"
      isOpen={activeSurface === "command"}
      onToggle={() => toggleSurface("command")}
      panelId={`${idPrefix}-command`}
      panelLabel="Command index"
      closeMs={tuning.closeMs}
    >
      <LabCommandIndex />
    </ChromeShelf>
  );

  return (
    <div className="tlc-pane" data-theme={theme} style={tokenStyle(tuning)}>
      {/* One hotkey scope per pane, gated to the hovered pane, so A and B never
          both answer a key and the app's own keymap stays fenced. Every shelf
          under it binds its own hotkey; Escape drops the open surface. */}
      <ChromeHotkeyScope isActive={bench.isPointerInside} onDismiss={dismiss}>
        {consolidated ? (
          <ChromeStripRail
            edge="left"
            items={stripItems}
          openId={activeSurface}
          onToggle={(id) => toggleSurface(id as SurfaceId)}
          ariaLabel="Chrome rail"
          idPrefix={idPrefix}
          openMs={tuning.openMs}
          closeMs={tuning.closeMs}
          openEase={easeOpen(tuning.overshoot)}
          onPointerDown={fenceGesture}
        />
      ) : null}

      {consolidated ? null : (
        <ChromeBankRail
          edge="top"
          ariaLabel="Command rail"
          className="tlc-top-command-rail"
          onPointerDown={fenceGesture}
        >
          {commandShelf("top", "end")}
        </ChromeBankRail>
      )}

      <ChromeBankRail edge="bottom" ariaLabel="Chrome rail" onPointerDown={fenceGesture}>
        {consolidated ? null : (
          <ChromeShelf
            edge="bottom"
            label="Settings"
            icon={<LabShuttleMark />}
            isOpen={activeSurface === "settings"}
            onToggle={() => toggleSurface("settings")}
            panelId={`${idPrefix}-settings`}
            panelLabel="Settings"
            closeMs={tuning.closeMs}
          >
            {settingsDrawer(false)}
          </ChromeShelf>
        )}
        {consolidated ? commandShelf("bottom") : null}
        {/* Pane A only: a second openable shelf banked beside COMMAND, so the
            bottom rail shows two INDEPENDENT (not-connected) tabs — open one and
            its neighbour stays put, the foil to the left strip's ride-along. */}
        {consolidated ? (
          <ChromeShelf
            edge="bottom"
            label="DOCK"
            hotkey="d"
            isOpen={activeSurface === "dock"}
            onToggle={() => toggleSurface("dock")}
            panelId={`${idPrefix}-dock`}
            panelLabel="Dock"
            closeMs={tuning.closeMs}
          >
            <LabDockDrawer />
          </ChromeShelf>
        ) : null}
        {consolidated ? null : (
          <ChromeControlTab edge="bottom" label="Deck arrangement" className="tlc-arrange-set">
            <ArrangeGlyphs arrangement={arrangement} onArrange={setArrangement} />
          </ChromeControlTab>
        )}
        <LabCluster theme={theme} />
      </ChromeBankRail>

      {consolidated ? null : (
        <ChromeStripRail
          edge="right"
          items={rightStripItems}
          openId={activeSurface}
          onToggle={(id) => toggleSurface(id as SurfaceId)}
          ariaLabel="Dock rail"
          idPrefix={idPrefix}
          openMs={tuning.openMs}
          closeMs={tuning.closeMs}
          openEase={easeOpen(tuning.overshoot)}
          onPointerDown={fenceGesture}
        />
      )}
      </ChromeHotkeyScope>
    </div>
  );
}

/* ── The experiments: what a new bench swaps out ────────────────────────── */

function ChromeExperimentA({ tuning }: { tuning: Tuning }) {
  return <ChromeEmulation tuning={tuning} variant="consolidated" />;
}

function ChromeExperimentB({ tuning }: { tuning: Tuning }) {
  // Standardized: pane B now composes the SAME consolidated layout as pane A.
  // (The "standard" variant path is retired — kept in ChromeEmulation for now,
  // pending the chrome-repositioning pass.)
  return <ChromeEmulation tuning={tuning} variant="consolidated" />;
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

function ChromeSettingsA(props: ChromeSettingsProps) {
  return <ChromeSettings {...props} />;
}

function ChromeSettingsB(props: ChromeSettingsProps) {
  return <ChromeSettings {...props} />;
}

export function ChromeLabSlide() {
  // Standardized initial condition: both panes start from the SAME settings —
  // production geometry, the drawer setting down as smoothly as it rises (close
  // mirrors open). State stays per-pane, so each side remains independently
  // tunable from its own settings drawer.
  const INITIAL_TUNING: Tuning = { ...DEFAULT_TUNING, closeMs: DEFAULT_TUNING.openMs };
  const [tuningA, setTuningA] = useState<Tuning>(INITIAL_TUNING);
  const [tuningB, setTuningB] = useState<Tuning>(INITIAL_TUNING);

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
