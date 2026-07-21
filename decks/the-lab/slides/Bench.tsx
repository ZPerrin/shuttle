import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { clientPointInLayout, fenceGesture } from "./interaction";
import { currentTheme, type ThemePreference } from "../../../src/app/theme";
import "./Bench.css";

/**
 * The lab's shared A/B bench frame — the template half of the deck's
 * demo-and-template mandate. Every lab slide is a bench built from two layers:
 *
 *   FRAME (this file, `tl-*` styles): the two-pane split, the standardized
 *   "Prototype A/B" pane titles, the mirrored center-seam Settings tabs, the
 *   settings drawer that opens over the OPPOSING pane (titled "Prototype «X»
 *   Settings"), and the S / Escape keys that drive it.
 *
 *   EXPERIMENT (the slide's own file, its own style prefix): everything else —
 *   the pane occupants and the settings contents, isolated in explicitly
 *   named per-pane components so it's unambiguous what a new bench swaps out.
 *
 * Settings convention: every control sits inside a BenchSettingsGroup whose
 * title says what the group controls — command-index style — and A and B use
 * the same groups so the sides stay comparable.
 *
 * decks/the-lab/README.md is the spin-up recipe for a new bench slide.
 */

export type BenchPaneLabel = "A" | "B";

/** A pane's two-tone bench identity: the deep `solid` on frame equipment (seam
 *  tab, title bars) and the lighter `wash` behind the settings panel — so bench
 *  chrome never reads as the experiment's UI, even when the experiment IS UI.
 *  Standardized and fixed per pane — no longer tunable, so A and B always read
 *  as the same two-tone pair across every bench slide. */
export type BenchTint = { solid: string; wash: string };

/** The standardized bench identity, chosen at the chrome test-bed and frozen: a
 *  cool teal for A, a violet for B, each with its own near-white wash. */
export const BENCH_TINT_A: BenchTint = { solid: "#0c6c9d", wash: "#e7eef1" };
export const BENCH_TINT_B: BenchTint = { solid: "#891daa", wash: "#ece7ef" };

/** Readable ink for text over a hex fill (YIQ luminance threshold). */
function readableInk(hex: string): string {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) {
    return "#15171f";
  }
  const n = parseInt(match[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (r * 299 + g * 587 + b * 114) / 1000 >= 150 ? "#15171f" : "#ffffff";
}

/** The CSS custom properties a tint drives, for a pane section or its drawer. */
function tintStyle(tint: BenchTint): React.CSSProperties {
  return {
    "--tl-bench-solid": tint.solid,
    "--tl-bench-solid-ink": readableInk(tint.solid),
    "--tl-bench-wash": tint.wash,
    "--tl-bench-wash-ink": readableInk(tint.wash),
  } as React.CSSProperties;
}

export type BenchPane = {
  label: BenchPaneLabel;
  /** The slide's shared title prefix ("Visual Attention", "Chrome Treatment"),
   *  rendered before the frame's "Prototype «X»" words. */
  titlePrefix: string;
  /** This pane's fixed two-tone bench identity, driving the frame's CSS vars. */
  tint: BenchTint;
  /** This pane's own light/dark theme, toggled by its seam Theme tab and applied
   *  to the pane's `data-theme` — each pane themes independently, so A can run
   *  light against B's dark. Experiments read this to theme their content. */
  theme: ThemePreference;
  /** True while this pane's settings drawer is open over the opposing pane. */
  settingsOpen: boolean;
  /** Toggle this pane's settings drawer — the seam tab's click, the S key. */
  toggleSettings: () => void;
  /** True while the pointer is over this pane. Any pane-scoped hotkey an
   *  experiment adds must respect this gate so A and B don't both answer one
   *  keypress (register on window, capture phase, and preventDefault +
   *  stopPropagation to fence the app's own keymap — see ChromeLabSlide). */
  isPointerInside: () => boolean;
  /** The pane's seam Settings tab, for experiments that measure or listen to
   *  it (the attention field treats the tab as a source). */
  settingsTabRef: RefObject<HTMLButtonElement | null>;
};

const PaneContext = createContext<BenchPane | null>(null);

/** This pane's live theme, carried as a plain value so a toggle re-renders the
 *  experiment even though the pane contract object stays reference-stable (a new
 *  primitive here propagates through React's context bailout; a mutated field on
 *  the pane object would not). Read it with useBenchTheme(). */
const BenchThemeContext = createContext<ThemePreference>("light");

/** The pane's current light/dark theme, driven by its seam Theme tab. Prefer
 *  this over `useBenchPane().theme` for anything that must re-render on a flip
 *  (canvas retunes, `data-theme` on experiment chrome). */
export function useBenchTheme(): ThemePreference {
  return useContext(BenchThemeContext);
}

/** The frame's per-pane contract, available anywhere under a pane OR inside
 *  that pane's settings drawer. */
export function useBenchPane(): BenchPane {
  const pane = useContext(PaneContext);
  if (!pane) {
    throw new Error("useBenchPane must render inside a BenchSlide pane or settings drawer");
  }
  return pane;
}

/** Duplicated from src/app/keymap.ts: plain-letter hotkeys must not fire while
 *  a field is being typed in. Exported for experiments' own hotkey handlers. */
export function isTextEntryTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }

  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

type BenchSlideProps = {
  /** The deck-registered slide id, stamped as data-slide-id. */
  slideId: string;
  /** The experiment's shared title prefix, the same for both panes — pane
   *  titles render "«titlePrefix» Prototype A/B". */
  titlePrefix: string;
  /** The experiments: each pane's occupant and its settings content. */
  paneA: ReactNode;
  paneB: ReactNode;
  settingsA: ReactNode;
  settingsB: ReactNode;
};

type PaneSectionProps = {
  pane: BenchPane;
  /** Flip this pane's own theme (the seam Theme tab). */
  onToggleTheme: () => void;
  children: ReactNode;
};

function PaneSection({ pane, onToggleTheme, children }: PaneSectionProps) {
  const { label, titlePrefix, tint, theme, settingsOpen, toggleSettings, settingsTabRef } = pane;
  return (
    <section
      className="tl-pane"
      data-theme={theme}
      style={tintStyle(tint)}
      onPointerEnter={() => {
        (pane as { _inside?: boolean })._inside = true;
      }}
      onPointerLeave={() => {
        (pane as { _inside?: boolean })._inside = false;
      }}
    >
      <PaneContext.Provider value={pane}>
        <BenchThemeContext.Provider value={theme}>{children}</BenchThemeContext.Provider>
      </PaneContext.Provider>
      {/* The mirrored seam bank: pane A's tabs hug the seam from the left, pane
          B's from the right. A small bench-owned Theme tab runs flush above the
          Settings tab — same width, same seam edge, one envelope-tab bank — and
          flips THIS pane's own light/dark theme as a first-order tool. */}
      <div className="tl-settings-rail" data-edge={label === "A" ? "right" : "left"}>
        <button
          type="button"
          className="tl-theme-tab"
          aria-label={`Toggle light / dark theme — pane ${label}`}
          aria-pressed={theme === "dark"}
          onPointerDown={fenceGesture}
          onClick={onToggleTheme}
        >
          {theme === "dark" ? "☀" : "☾"}
        </button>
        <button
          type="button"
          className="tl-settings-tab"
          ref={settingsTabRef}
          aria-label={`Settings — pane ${label}`}
          aria-expanded={settingsOpen}
          data-open={settingsOpen ? "true" : undefined}
          onPointerDown={fenceGesture}
          onClick={toggleSettings}
        >
          <span className="tl-tab-mnem">S</span>ettings
        </button>
      </div>
      <p className="tl-pane-title">
        {titlePrefix} Prototype {label}
      </p>
    </section>
  );
}

export function BenchSlide({
  slideId,
  titlePrefix,
  paneA,
  paneB,
  settingsA,
  settingsB,
}: BenchSlideProps) {
  // Which pane's settings drawer is open; it renders OVER the opposing pane so
  // the tuned side stays visible. `closing` keeps a just-dismissed drawer
  // mounted for its retract animation, then unmounts on animationend.
  const [openSettings, setOpenSettings] = useState<BenchPaneLabel | null>(null);
  const [closing, setClosing] = useState<BenchPaneLabel | null>(null);

  // Per-pane theme: each pane's seam Theme tab flips only its own light/dark,
  // seeded from the app's current theme so the bench opens matching its host.
  const [themeA, setThemeA] = useState<ThemePreference>(() => currentTheme());
  const [themeB, setThemeB] = useState<ThemePreference>(() => currentTheme());
  const flip = (value: ThemePreference): ThemePreference => (value === "dark" ? "light" : "dark");
  const onToggleThemeA = useCallback(() => setThemeA(flip), []);
  const onToggleThemeB = useCallback(() => setThemeB(flip), []);

  // Latest open side, read by the (stable) key handler and toggle without
  // re-subscribing the window listener each time it changes.
  const openRef = useRef<BenchPaneLabel | null>(null);
  openRef.current = openSettings;
  // True while the pointer is over the open drawer itself — the drawer sits
  // OUTSIDE both panes, so pane hover can't answer for it (see the S key below).
  const drawerInsideRef = useRef(false);

  const prefersReducedMotion = () =>
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Drop the open drawer, retracting it toward the seam with the mirror of its
  // open wipe (unless reduced motion, where it just unmounts).
  const closeCurrent = useCallback(() => {
    const side = openRef.current;
    if (!side) {
      return;
    }
    setClosing(prefersReducedMotion() ? null : side);
    setOpenSettings(null);
  }, []);

  const toggle = useCallback(
    (side: BenchPaneLabel) => {
      if (openRef.current === side) {
        closeCurrent();
      } else {
        setClosing(null);
        setOpenSettings(side);
      }
    },
    [closeCurrent],
  );

  const tabRefA = useRef<HTMLButtonElement | null>(null);
  const tabRefB = useRef<HTMLButtonElement | null>(null);

  // The seam split, as pane A's width percentage. Plain component state, so it
  // returns to a centered 50/50 whenever the slide remounts — e.g. leaving and
  // re-entering the presentation scene. Dragging the seam resizes the panes
  // live, for responsive checks; clamped so neither pane collapses.
  const slideRef = useRef<HTMLDivElement | null>(null);
  const [splitPct, setSplitPct] = useState(50);
  const draggingSeamRef = useRef(false);

  const onSeamPointerDown = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    // Fence the canvas pan/zoom, then own the gesture via pointer capture so the
    // drag tracks even past the thin handle.
    event.stopPropagation();
    event.preventDefault();
    draggingSeamRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
  }, []);

  const onSeamPointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingSeamRef.current) {
      return;
    }
    const slide = slideRef.current;
    if (!slide || slide.clientWidth <= 0) {
      return;
    }
    // Project through the canvas zoom into the slide's own layout box.
    const { x } = clientPointInLayout(slide, { x: event.clientX, y: event.clientY });
    const pct = (x / slide.clientWidth) * 100;
    setSplitPct(Math.max(15, Math.min(85, pct)));
  }, []);

  const onSeamPointerUp = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    draggingSeamRef.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }, []);

  // Pane contracts. Hover state lives as a mutable field on the object itself
  // (written by the section's pointer handlers) so isPointerInside is stable
  // across renders and never re-registers experiment hotkey effects.
  const paneCtxA = useMemo<BenchPane>(() => {
    const pane: BenchPane & { _inside?: boolean } = {
      label: "A",
      titlePrefix: "",
      tint: BENCH_TINT_A,
      theme: "light",
      settingsOpen: false,
      toggleSettings: () => toggle("A"),
      isPointerInside: () => pane._inside === true,
      settingsTabRef: tabRefA,
    };
    return pane;
  }, [toggle]);
  const paneCtxB = useMemo<BenchPane>(() => {
    const pane: BenchPane & { _inside?: boolean } = {
      label: "B",
      titlePrefix: "",
      tint: BENCH_TINT_B,
      theme: "light",
      settingsOpen: false,
      toggleSettings: () => toggle("B"),
      isPointerInside: () => pane._inside === true,
      settingsTabRef: tabRefB,
    };
    return pane;
  }, [toggle]);
  paneCtxA.settingsOpen = openSettings === "A";
  paneCtxB.settingsOpen = openSettings === "B";
  paneCtxA.titlePrefix = titlePrefix;
  paneCtxB.titlePrefix = titlePrefix;
  paneCtxA.theme = themeA;
  paneCtxB.theme = themeB;

  // The frame's keys, hover-gated to one pane: S toggles its settings drawer,
  // Escape closes an open one. Capture phase so the fence lands before the
  // app's own keymap (S = global search there); experiments' capture handlers
  // registered deeper in the tree run first and claim keys via preventDefault.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }
      const pane = [paneCtxA, paneCtxB].find((candidate) => candidate.isPointerInside());
      // The open drawer sits over the OPPOSING pane and outside both sections,
      // so pane hover can't answer for it — hovering the drawer counts as being
      // "in" the owning pane's chrome, so S there closes it (not the app search).
      const overDrawer = drawerInsideRef.current && openRef.current !== null;
      if (!pane && !overDrawer) {
        return;
      }
      if (event.key === "Escape") {
        // Claim Escape only when there's a drawer to drop; a bare Escape
        // belongs to the app (dismiss its chrome, exit presentation).
        if (openRef.current !== null) {
          event.preventDefault();
          event.stopPropagation();
          closeCurrent();
        }
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey || isTextEntryTarget(event.target)) {
        return;
      }
      if (event.key.toLowerCase() === "s") {
        event.preventDefault();
        event.stopPropagation();
        if (pane) {
          pane.toggleSettings();
        } else {
          closeCurrent();
        }
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [paneCtxA, paneCtxB, closeCurrent]);

  return (
    <div className="tl-slide" data-slide-id={slideId} ref={slideRef}>
      <div
        className="tl-split"
        style={{ gridTemplateColumns: `${splitPct}% ${100 - splitPct}%` }}
      >
        <PaneSection pane={paneCtxA} onToggleTheme={onToggleThemeA}>
          {paneA}
        </PaneSection>
        <PaneSection pane={paneCtxB} onToggleTheme={onToggleThemeB}>
          {paneB}
        </PaneSection>
      </div>

      {/* The draggable seam — a thin full-height handle riding the split line so
          either pane can be narrowed for responsive checks. Sits beneath the
          settings tabs (which keep their own seam hit area) and the open drawer;
          hidden from the pointer while a drawer is open so it can't be grabbed
          under the panel. */}
      <div
        className="tl-seam-handle"
        style={{ left: `${splitPct}%` }}
        data-idle={openSettings === null && closing === null ? "true" : undefined}
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize panes"
        onPointerDown={onSeamPointerDown}
        onPointerMove={onSeamPointerMove}
        onPointerUp={onSeamPointerUp}
        onPointerCancel={onSeamPointerUp}
      >
        <span className="tl-seam-grip" />
      </div>

      {/* Each drawer covers the OPPOSING half; its content re-enters the owning
          pane's context so banks can reach toggleSettings for their ✕. A drawer
          stays mounted through its close (`closing`) so it can retract with the
          mirror of its open wipe, then unmounts on animationend. Pointer
          enter/leave feed the S-key gate above. */}
      {openSettings === "A" || closing === "A" ? (
        <div
          className="tl-drawer tl-drawer-over-b"
          data-closing={closing === "A" ? "true" : undefined}
          style={{ ...tintStyle(BENCH_TINT_A), width: `${100 - splitPct}%` }}
          onPointerEnter={() => {
            drawerInsideRef.current = true;
          }}
          onPointerLeave={() => {
            drawerInsideRef.current = false;
          }}
          onAnimationEnd={() => {
            if (closing === "A") {
              setClosing(null);
            }
          }}
        >
          <PaneContext.Provider value={paneCtxA}>{settingsA}</PaneContext.Provider>
        </div>
      ) : null}
      {openSettings === "B" || closing === "B" ? (
        <div
          className="tl-drawer tl-drawer-over-a"
          data-closing={closing === "B" ? "true" : undefined}
          style={{ ...tintStyle(BENCH_TINT_B), width: `${splitPct}%` }}
          onPointerEnter={() => {
            drawerInsideRef.current = true;
          }}
          onPointerLeave={() => {
            drawerInsideRef.current = false;
          }}
          onAnimationEnd={() => {
            if (closing === "B") {
              setClosing(null);
            }
          }}
        >
          <PaneContext.Provider value={paneCtxB}>{settingsB}</PaneContext.Provider>
        </div>
      ) : null}
    </div>
  );
}

export type BenchSliderDef<T> = {
  key: keyof T & string;
  label: string;
  min: number;
  max: number;
  step: number;
};

/** Serialize a settings drawer's form controls into a paste-ready block, keyed
 *  by group heading and control label. Assumes the standard shell: every
 *  control is an `input`/`select` inside a `label` with a `span` name, inside a
 *  `tl-bank-group`. Experiment-agnostic — it reads the rendered DOM, so new
 *  controls are captured with no extra wiring. */
function serializeSettings(root: HTMLElement, heading: string): string {
  const lines = [heading];
  root.querySelectorAll(".tl-bank-group").forEach((group) => {
    const groupTitle = group.querySelector(".tl-bank-group-title")?.textContent?.trim();
    lines.push("", groupTitle ? `[${groupTitle}]` : "[settings]");
    group.querySelectorAll("label").forEach((row) => {
      const name = row.querySelector("span")?.textContent?.trim();
      const control = row.querySelector<HTMLInputElement | HTMLSelectElement>("input, select");
      if (name && control) {
        lines.push(`${name}: ${control.value}`);
      }
    });
  });
  return lines.join("\n");
}

/**
 * The standard settings shell: the "Prototype «X» Settings" title bar (with a
 * copy-to-clipboard action) over the experiment's grouped controls, reading
 * top-to-bottom in both panes. The pane's two-tone bench identity is fixed and
 * standardized (BENCH_TINT_A/B) rather than tuned here, so these groups are the
 * experiment's own. What the controls ARE and the state they drive belongs to
 * the experiment — the frame only supplies the shell and the rhythm. Close with
 * the seam tab, S, or Escape.
 */
export function BenchSettings({ children }: { children: ReactNode }) {
  const { label, titlePrefix } = useBenchPane();
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const [copied, setCopied] = useState(false);

  const copySettings = useCallback(() => {
    const root = bodyRef.current;
    if (!root) {
      return;
    }
    const text = serializeSettings(root, `${titlePrefix} Prototype ${label}`);
    void navigator.clipboard?.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1200);
  }, [label, titlePrefix]);

  return (
    <div className="tl-bank" onPointerDown={fenceGesture}>
      <header className="tl-bank-title">
        <span>
          {titlePrefix} Prototype {label} Settings
        </span>
        <button
          type="button"
          className="tl-bank-copy"
          onClick={copySettings}
          data-copied={copied ? "true" : undefined}
        >
          {copied ? "copied to clipboard ✓" : "copy to clipboard"}
        </button>
      </header>
      <div className="tl-bank-body" ref={bodyRef}>
        {children}
      </div>
    </div>
  );
}

/** One group of controls under a heading that says what they control —
 *  command-index style. Both panes use the same groups. */
export function BenchSettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="tl-bank-group">
      <h3 className="tl-bank-group-title">{title}</h3>
      <div className="tl-bank-grid">{children}</div>
    </section>
  );
}

/** Slider rows for a group: label, range input, live value. */
export function BenchSliders<T extends Record<string, number>>({
  sliders,
  values,
  onChange,
}: {
  sliders: BenchSliderDef<T>[];
  values: T;
  onChange: (next: T) => void;
}) {
  return (
    <>
      {sliders.map(({ key, label: sliderLabel, min, max, step }) => (
        <label key={key} className="tl-slider">
          <span>{sliderLabel}</span>
          <input
            type="range"
            min={min}
            max={max}
            step={step}
            value={values[key]}
            onChange={(event) => onChange({ ...values, [key]: Number(event.target.value) })}
          />
          <em>{values[key]}</em>
        </label>
      ))}
    </>
  );
}

/** A dropdown row in the same rhythm as the slider rows, for discrete swaps
 *  (variants, modes) inside a group. */
export function BenchChoice<V extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: V;
  options: readonly V[];
  onChange: (next: V) => void;
}) {
  return (
    <label className="tl-choice">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value as V)}>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </label>
  );
}

/** A color-swatch row in the slider rows' rhythm — a native picker plus its
 *  hex, for the bench-identity tones (and any color an experiment tunes). */
export function BenchColor({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <label className="tl-color">
      <span>{label}</span>
      <input type="color" value={value} onChange={(event) => onChange(event.target.value)} />
      <em>{value}</em>
    </label>
  );
}
