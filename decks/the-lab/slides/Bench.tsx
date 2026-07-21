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
import { fenceGesture } from "./interaction";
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
 *  Both are live, picked in the pane's own Bench-identity settings group. */
export type BenchTint = { solid: string; wash: string };

/** Muted, low-saturation pre-selects, one cool + one warm-neutral, deliberately
 *  off the product's blue accent. Pick anything live to override. */
export const DEFAULT_TINT_A: BenchTint = { solid: "#5b7c8d", wash: "#e7eef1" };
export const DEFAULT_TINT_B: BenchTint = { solid: "#8a7391", wash: "#ece7ef" };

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
  /** This pane's live two-tone bench identity, and its setter. */
  tint: BenchTint;
  setTint: (next: BenchTint) => void;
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
  children: ReactNode;
};

function PaneSection({ pane, children }: PaneSectionProps) {
  const { label, titlePrefix, tint, settingsOpen, toggleSettings, settingsTabRef } = pane;
  return (
    <section
      className="tl-pane"
      style={tintStyle(tint)}
      onPointerEnter={() => {
        (pane as { _inside?: boolean })._inside = true;
      }}
      onPointerLeave={() => {
        (pane as { _inside?: boolean })._inside = false;
      }}
    >
      <PaneContext.Provider value={pane}>{children}</PaneContext.Provider>
      {/* The mirrored Settings pair: pane A's tab hugs the seam from the left,
          pane B's from the right; click or the S hotkey rolls this pane's
          settings drawer out across the opposite half. */}
      <div className="tl-settings-rail" data-edge={label === "A" ? "right" : "left"}>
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
  // the tuned side stays visible.
  const [openSettings, setOpenSettings] = useState<BenchPaneLabel | null>(null);

  const toggle = useCallback((side: BenchPaneLabel) => {
    setOpenSettings((current) => (current === side ? null : side));
  }, []);

  // Each pane's live two-tone identity, picked in its own settings.
  const [tintA, setTintA] = useState<BenchTint>(DEFAULT_TINT_A);
  const [tintB, setTintB] = useState<BenchTint>(DEFAULT_TINT_B);

  const tabRefA = useRef<HTMLButtonElement | null>(null);
  const tabRefB = useRef<HTMLButtonElement | null>(null);

  // Pane contracts. Hover state lives as a mutable field on the object itself
  // (written by the section's pointer handlers) so isPointerInside is stable
  // across renders and never re-registers experiment hotkey effects.
  const paneCtxA = useMemo<BenchPane>(() => {
    const pane: BenchPane & { _inside?: boolean } = {
      label: "A",
      titlePrefix: "",
      tint: DEFAULT_TINT_A,
      setTint: setTintA,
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
      tint: DEFAULT_TINT_B,
      setTint: setTintB,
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
  paneCtxA.tint = tintA;
  paneCtxB.tint = tintB;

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
      if (!pane) {
        return;
      }
      if (event.key === "Escape") {
        // Claim Escape only when there's a drawer to drop; a bare Escape
        // belongs to the app (dismiss its chrome, exit presentation).
        if (openSettings !== null) {
          event.preventDefault();
          event.stopPropagation();
          setOpenSettings(null);
        }
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey || isTextEntryTarget(event.target)) {
        return;
      }
      if (event.key.toLowerCase() === "s") {
        event.preventDefault();
        event.stopPropagation();
        pane.toggleSettings();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [paneCtxA, paneCtxB, openSettings]);

  return (
    <div className="tl-slide" data-slide-id={slideId}>
      <div className="tl-split">
        <PaneSection pane={paneCtxA}>{paneA}</PaneSection>
        <PaneSection pane={paneCtxB}>{paneB}</PaneSection>
      </div>

      {/* Each drawer covers the OPPOSING half; its content re-enters the owning
          pane's context so banks can reach toggleSettings for their ✕. */}
      {openSettings === "A" ? (
        <div className="tl-drawer tl-drawer-over-b" style={tintStyle(tintA)}>
          <PaneContext.Provider value={paneCtxA}>{settingsA}</PaneContext.Provider>
        </div>
      ) : null}
      {openSettings === "B" ? (
        <div className="tl-drawer tl-drawer-over-a" style={tintStyle(tintB)}>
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
 * copy-to-clipboard action) over grouped controls, reading top-to-bottom in
 * both panes. The frame prepends a Bench-identity group (the pane's two-tone
 * color pickers); everything after is the experiment's own groups. What those
 * controls ARE and the state they drive belongs to the experiment — the frame
 * only supplies the shell, the identity, and the rhythm. Close with the seam
 * tab, S, or Escape.
 */
export function BenchSettings({ children }: { children: ReactNode }) {
  const { label, titlePrefix, tint, setTint } = useBenchPane();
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
        <button type="button" className="tl-bank-copy" onClick={copySettings}>
          {copied ? "copied ✓" : "copy"}
        </button>
      </header>
      <div className="tl-bank-body" ref={bodyRef}>
        <BenchSettingsGroup title="Bench identity">
          <BenchColor
            label="tab & title"
            value={tint.solid}
            onChange={(solid) => setTint({ ...tint, solid })}
          />
          <BenchColor
            label="panel"
            value={tint.wash}
            onChange={(wash) => setTint({ ...tint, wash })}
          />
        </BenchSettingsGroup>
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
