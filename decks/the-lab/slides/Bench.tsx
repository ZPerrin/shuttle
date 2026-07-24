import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { clientPointInLayout, fenceGesture } from "../../../webapp/src/chrome/interaction";
import { currentTheme, type ThemePreference } from "../../../webapp/src/app/theme";
import "./Bench.css";

/**
 * The lab's shared A/B bench frame — the template half of the deck's
 * demo-and-template mandate. Every lab slide is a bench built from two layers:
 *
 *   FRAME (this file, `tl-*` styles): the two-pane split, and per pane a
 *   top-center title bar — the "Prototype A/B" title with the Settings cog and
 *   light/dark Theme tab attached — plus the settings drawer that opens over the
 *   OPPOSING pane (titled "Prototype «X» Settings"), and the S / Escape keys that
 *   drive it.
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
  /** Flip this pane's own theme (the title-bar Theme tab). */
  onToggleTheme: () => void;
  children: ReactNode;
};

/** A standard options cog — the Settings tab's mark now that it's shrunk to an
 *  icon tab. The word and its S-mnemonic are retired; the S hotkey still toggles
 *  it (see the frame's keydown handler). */
function SettingsCog() {
  return (
    <svg
      className="tl-cog"
      viewBox="0 0 24 24"
      width="14"
      height="14"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="currentColor"
        d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"
      />
    </svg>
  );
}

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
      {/* The pane's title chrome: a bench-owned tab bank hugging the top-center
          edge — the "«prefix» Prototype «X»" title, then the Settings cog and the
          light/dark Theme tab attached flush to its right. It emulates the
          testbed's rail/shelf tab look without sharing its code, and stays
          unmistakably frame equipment (the pane's solid bench tone). */}
      <div className="tl-title-bar">
        <p className="tl-pane-title">
          {titlePrefix} Prototype {label}
        </p>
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
          <SettingsCog />
        </button>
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
      </div>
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
        return;
      }
      // Z flips the hovered pane's own light/dark — the same focus-based tool as
      // S, but theme-only: it acts on the pane under the pointer and does nothing
      // from over the open drawer.
      if (event.key.toLowerCase() === "z" && pane) {
        event.preventDefault();
        event.stopPropagation();
        (pane.label === "A" ? onToggleThemeA : onToggleThemeB)();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [paneCtxA, paneCtxB, closeCurrent, onToggleThemeA, onToggleThemeB]);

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
 *  by group heading and control label. Assumes the standard shell: every control
 *  is an `input`/`select` inside a `label` with a `span` name (slider, choice,
 *  color), OR a `.tl-radio` group row whose value is its checked radio, inside a
 *  `tl-bank-group`. Experiment-agnostic — it reads the rendered DOM, so new
 *  controls are captured with no extra wiring. */
function serializeSettings(root: HTMLElement, heading: string): string {
  const lines = [heading];
  root.querySelectorAll(".tl-bank-group").forEach((group) => {
    const groupTitle = group.querySelector(".tl-bank-group-title")?.textContent?.trim();
    lines.push("", groupTitle ? `[${groupTitle}]` : "[settings]");
    // A row is a control label or a radio-group div; the first `span` names it.
    // A radio group's value is its checked option, not the first radio in DOM
    // order, so prefer the checked one before falling back to the lone control.
    group.querySelectorAll("label, .tl-radio").forEach((row) => {
      const name = row.querySelector("span")?.textContent?.trim();
      const control =
        row.querySelector<HTMLInputElement>('input[type="radio"]:checked') ??
        row.querySelector<HTMLInputElement | HTMLSelectElement>("input, select");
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

/** A radio-group row in the same rhythm as BenchChoice — but the options sit
 *  inline as radios rather than folded into a dropdown, so every choice shows at
 *  once (an on/off or other small discrete swap the operator wants to eyeball as
 *  a set). Same label/value/options/onChange contract as BenchChoice, so a bench
 *  can trade one for the other. Not a `label` (its options carry the inputs), so
 *  serializeSettings picks it up by its `.tl-radio` class and reads the checked
 *  option's value. */
export function BenchRadio<V extends string>({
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
  // One shared radio-group name per mounted row, so only one option checks at a
  // time and A's row never fights B's (both panes mount this). useId is stable
  // across renders and unique per instance.
  const name = useId();
  return (
    <div className="tl-radio">
      <span>{label}</span>
      <div className="tl-radio-group" role="radiogroup" aria-label={label}>
        {options.map((option) => (
          // The whole segment is clickable: the styled radio answers a hit on
          // the dot, the span's onClick answers a hit on the word. Both route to
          // the same onChange, so the redundant path is an idempotent no-op.
          <span
            key={option}
            className="tl-radio-option"
            data-active={option === value ? "true" : undefined}
            onClick={() => onChange(option)}
          >
            <input
              type="radio"
              name={name}
              value={option}
              checked={option === value}
              onChange={() => onChange(option)}
            />
            {option}
          </span>
        ))}
      </div>
    </div>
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
