import { useCallback, useEffect, useRef, useState } from "react";
import { fenceGesture } from "./interaction";
import "./the-lab.css";

/**
 * Chrome Motion Testbed — the lab's second occupant. A two-pane A/B bench for
 * the rail/shelf "tag" chrome: each pane runs its own SELF-CONTAINED emulation
 * of the app's edge rails (a right rail + a bottom rail, each holding a tab that
 * rolls a drawer out of the viewport edge). The knobs retarget the same A/B
 * scheme used by the attention slide onto CHROME params — open/close timing,
 * overshoot, tab peek, panel size, hover behavior, mnemonic weight — so one can
 * actually FEEL the drawer motion & styling side by side.
 *
 * Nothing here imports the real chrome: the tab/slab/panel markup and its
 * tlc-prefixed styles are a from-scratch restatement of the look in
 * src/app/Shelf.tsx + the shelf CSS in global.css, free to be pushed around.
 */

type Variant = "folder" | "capsule";

type Tuning = {
  openMs: number;
  closeMs: number;
  overshoot: number;
  tabExtent: number;
  panelSize: number;
  hoverLift: number;
  mnemWeight: number;
  corner: number;
  tabGap: number;
  peek: number;
};

const DEFAULT_TUNING: Tuning = {
  // Drawer roll-out and retract timings, tuned independently so one can make
  // the open feel eager and the close feel unhurried (or vice versa).
  openMs: 260,
  closeMs: 200,
  // Spring overshoot on open only (a retract that overshot would poke past the
  // edge and get clipped); 0 is a clean ease-out.
  overshoot: 0.35,
  // The tab lip's thickness — how far it protrudes from the edge when closed.
  tabExtent: 30,
  // The drawer body's depth once rolled out.
  panelSize: 128,
  // Extra hover nudge on the tab, on top of the peek reveal.
  hoverLift: 1,
  // Mnemonic underline thickness — the accent tick under the hotkey letter.
  mnemWeight: 2,
  // Corner rounding on tabs & panels.
  corner: 8,
  // Gap between adjacent tabs in the bottom bank (negative overlaps borders
  // into one shared hairline, like the real filing-cabinet rail).
  tabGap: -1,
  // How far the closed tab tucks below the edge at rest; it rises fully on hover.
  peek: 0,
};

const SLIDERS: { key: keyof Tuning; label: string; min: number; max: number; step: number }[] = [
  { key: "openMs", label: "open ms", min: 60, max: 900, step: 20 },
  { key: "closeMs", label: "close ms", min: 60, max: 900, step: 20 },
  { key: "overshoot", label: "overshoot", min: 0, max: 0.9, step: 0.05 },
  { key: "tabExtent", label: "tab extent", min: 16, max: 56, step: 1 },
  { key: "panelSize", label: "panel size", min: 60, max: 260, step: 4 },
  { key: "hoverLift", label: "hover lift", min: 0, max: 8, step: 1 },
  { key: "mnemWeight", label: "mnem weight", min: 0, max: 4, step: 0.5 },
  { key: "corner", label: "corner r", min: 0, max: 18, step: 1 },
  { key: "tabGap", label: "tab gap", min: -2, max: 16, step: 1 },
  { key: "peek", label: "peek hide", min: 0, max: 20, step: 1 },
];

type ShelfEdge = "bottom" | "right";
type ShelfDef = { id: string; label: string; edge: ShelfEdge; hotkey: string };

/** The example chrome: two bottom tabs + one right tab, each with a mnemonic
 *  hotkey mirroring the app's COMMAND[c] / SETTINGS[s] / READOUT[r] scheme. */
const SHELVES: ShelfDef[] = [
  { id: "command", label: "COMMAND", edge: "bottom", hotkey: "c" },
  { id: "settings", label: "SETTINGS", edge: "bottom", hotkey: "s" },
  { id: "readout", label: "READOUT", edge: "right", hotkey: "r" },
];

/** Overshoot maps to a back-out cubic-bezier whose second control point rises
 *  past 1 — the drawer springs a touch beyond flush before settling. */
function easeOpen(overshoot: number): string {
  if (overshoot <= 0.001) {
    return "cubic-bezier(0.16, 1, 0.3, 1)";
  }
  return `cubic-bezier(0.34, ${(1 + overshoot * 1.2).toFixed(3)}, 0.64, 1)`;
}
const EASE_CLOSE = "cubic-bezier(0.4, 0, 0.9, 0.4)";

/** Small, inert drawer contents — enough to read as a real panel, no controls
 *  (kept non-interactive so a closed drawer needs no focus trapping). */
function ShelfBody({ id }: { id: string }) {
  if (id === "command") {
    return (
      <ul className="tlc-body tlc-body-list">
        <li>
          <span className="tlc-key">⌘K</span> jump to slide
        </li>
        <li>
          <span className="tlc-key">F</span> frame deck
        </li>
        <li>
          <span className="tlc-key">R</span> reset view
        </li>
      </ul>
    );
  }
  if (id === "readout") {
    return (
      <dl className="tlc-body tlc-body-readout">
        <div>
          <dt>zoom</dt>
          <dd>100%</dd>
        </div>
        <div>
          <dt>slides</dt>
          <dd>2</dd>
        </div>
        <div>
          <dt>cursor</dt>
          <dd>480, 270</dd>
        </div>
      </dl>
    );
  }
  return (
    <div className="tlc-body tlc-body-settings">
      <div className="tlc-body-row">
        <span>theme</span>
        <span className="tlc-pill">auto</span>
      </div>
      <div className="tlc-body-row">
        <span>grid</span>
        <span className="tlc-pill">on</span>
      </div>
      <div className="tlc-body-row">
        <span>motion</span>
        <span className="tlc-pill">full</span>
      </div>
    </div>
  );
}

type ChromePaneProps = {
  label: string;
  tuning: Tuning;
  variant: Variant;
  onToggleTune: () => void;
  tuningOpen: boolean;
};

function ChromePane({ label, tuning, variant, onToggleTune, tuningOpen }: ChromePaneProps) {
  // Only one drawer open at a time per pane — the app's single-surface rule.
  const [openShelf, setOpenShelf] = useState<string | null>(null);
  const openShelfRef = useRef<string | null>(null);
  openShelfRef.current = openShelf;
  // Gates this pane's mnemonic hotkeys to when the pointer is over it, so the
  // A and B panes don't both fire off one keypress.
  const pointerInsideRef = useRef(false);

  const toggleShelf = useCallback((id: string) => {
    setOpenShelf((current) => (current === id ? null : id));
  }, []);

  // Mnemonic hotkeys — the keyboard→drawer path, no pointer needed. Only the
  // hovered pane responds.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!pointerInsideRef.current || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const shelf = SHELVES.find((candidate) => candidate.hotkey === event.key.toLowerCase());
      if (shelf) {
        event.preventDefault();
        toggleShelf(shelf.id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleShelf]);

  // Chrome geometry rides CSS custom properties so the sliders retune the live
  // rails without a re-layout of the component tree.
  const paneStyle = {
    "--tlc-tab-extent": `${tuning.tabExtent}px`,
    "--tlc-panel-size": `${tuning.panelSize}px`,
    "--tlc-hover-lift": `${tuning.hoverLift}px`,
    "--tlc-mnem-weight": `${tuning.mnemWeight}px`,
    "--tlc-corner": `${tuning.corner}px`,
    "--tlc-tab-gap": `${tuning.tabGap}px`,
    "--tlc-peek": `${tuning.peek}px`,
  } as React.CSSProperties;

  const renderShelf = (shelf: ShelfDef) => {
    const isOpen = openShelf === shelf.id;
    // Open and close carry different durations/easings; picking them at the
    // moment data-open flips is what makes each direction feel distinct.
    const slabStyle = {
      transitionDuration: `${isOpen ? tuning.openMs : tuning.closeMs}ms`,
      transitionTimingFunction: isOpen ? easeOpen(tuning.overshoot) : EASE_CLOSE,
    } as React.CSSProperties;
    const panelId = `tlc-${label}-${shelf.id}`;
    return (
      <div className="tlc-shelf" data-edge={shelf.edge} data-open={isOpen} key={shelf.id}>
        <div className="tlc-slab" data-edge={shelf.edge} style={slabStyle}>
          <button
            type="button"
            className="tlc-tab"
            data-edge={shelf.edge}
            aria-expanded={isOpen}
            aria-controls={panelId}
            onPointerDown={fenceGesture}
            onClick={() => toggleShelf(shelf.id)}
          >
            <span className="tlc-mnem">{shelf.label.slice(0, 1)}</span>
            {shelf.label.slice(1)}
          </button>
          <div
            className="tlc-panel"
            data-edge={shelf.edge}
            id={panelId}
            role="dialog"
            aria-modal="false"
            aria-label={shelf.label}
            aria-hidden={!isOpen}
          >
            <ShelfBody id={shelf.id} />
          </div>
        </div>
      </div>
    );
  };

  return (
    <section
      className="tl-pane tlc-pane"
      data-variant={variant}
      style={paneStyle}
      onPointerEnter={() => {
        pointerInsideRef.current = true;
      }}
      onPointerLeave={() => {
        pointerInsideRef.current = false;
      }}
    >
      {/* Bottom rail: a filing-cabinet bank of two tabs. */}
      <div className="tlc-rail" data-edge="bottom">
        {SHELVES.filter((shelf) => shelf.edge === "bottom").map(renderShelf)}
      </div>
      {/* Right rail: a single vertical readout tab peeking from the edge. */}
      <div className="tlc-rail" data-edge="right">
        {SHELVES.filter((shelf) => shelf.edge === "right").map(renderShelf)}
      </div>

      <button
        type="button"
        className={`tl-tune-toggle tl-tune-${label.toLowerCase()}${tuningOpen ? " open" : ""}`}
        aria-label={`Tune pane ${label}`}
        aria-pressed={tuningOpen}
        onPointerDown={fenceGesture}
        onClick={onToggleTune}
      >
        {label} ⚙
      </button>
    </section>
  );
}

function ChromeSliderBank({
  label,
  tuning,
  variant,
  onChange,
  onVariant,
  onCopy,
  onClose,
}: {
  label: string;
  tuning: Tuning;
  variant: Variant;
  onChange: (next: Tuning) => void;
  onVariant: (next: Variant) => void;
  onCopy: () => void;
  onClose: () => void;
}) {
  return (
    <div className="tl-bank" onPointerDown={fenceGesture}>
      <header className="tl-bank-head">
        <strong>pane {label}</strong>
        <select
          value={variant}
          aria-label="Chrome variant"
          onChange={(event) => onVariant(event.target.value as Variant)}
        >
          <option value="folder">folder</option>
          <option value="capsule">capsule</option>
        </select>
        <button type="button" onClick={onCopy}>
          copy →
        </button>
        <button type="button" onClick={onClose}>
          ✕
        </button>
      </header>
      <div className="tl-bank-grid">
        {SLIDERS.map(({ key, label: sliderLabel, min, max, step }) => (
          <label key={key} className="tl-slider">
            <span>{sliderLabel}</span>
            <input
              type="range"
              min={min}
              max={max}
              step={step}
              value={tuning[key]}
              onChange={(event) => onChange({ ...tuning, [key]: Number(event.target.value) })}
            />
            <em>{tuning[key]}</em>
          </label>
        ))}
      </div>
    </div>
  );
}

export function ChromeLabSlide() {
  // A: the settled "folder" treatment — connected manila tabs, a modest spring.
  // B: the "capsule" treatment — detached pill tabs, springier and roomier — for
  // the side-by-side. Same knob set, different starting stance.
  const [tuningA, setTuningA] = useState<Tuning>({ ...DEFAULT_TUNING });
  const [tuningB, setTuningB] = useState<Tuning>({
    ...DEFAULT_TUNING,
    overshoot: 0.55,
    tabGap: 6,
    corner: 14,
    peek: 8,
  });
  const [variantA, setVariantA] = useState<Variant>("folder");
  const [variantB, setVariantB] = useState<Variant>("capsule");
  // Which pane's control drawer is open; it renders OVER the opposing pane.
  const [openDrawer, setOpenDrawer] = useState<"A" | "B" | null>(null);

  const toggle = useCallback((side: "A" | "B") => {
    setOpenDrawer((current) => (current === side ? null : side));
  }, []);

  return (
    <div className="tl-slide" data-slide-id="the-lab-chrome">
      <div className="tl-split">
        <ChromePane
          label="A"
          tuning={tuningA}
          variant={variantA}
          onToggleTune={() => toggle("A")}
          tuningOpen={openDrawer === "A"}
        />
        <ChromePane
          label="B"
          tuning={tuningB}
          variant={variantB}
          onToggleTune={() => toggle("B")}
          tuningOpen={openDrawer === "B"}
        />
      </div>

      {/* Each drawer covers the OPPOSING half, so the tuned pane stays visible. */}
      {openDrawer === "A" ? (
        <div className="tl-drawer tl-drawer-over-b">
          <ChromeSliderBank
            label="A"
            tuning={tuningA}
            variant={variantA}
            onChange={setTuningA}
            onVariant={setVariantA}
            onCopy={() => {
              setTuningB(tuningA);
              setVariantB(variantA);
            }}
            onClose={() => setOpenDrawer(null)}
          />
        </div>
      ) : null}
      {openDrawer === "B" ? (
        <div className="tl-drawer tl-drawer-over-a">
          <ChromeSliderBank
            label="B"
            tuning={tuningB}
            variant={variantB}
            onChange={setTuningB}
            onVariant={setVariantB}
            onCopy={() => {
              setTuningA(tuningB);
              setVariantA(variantB);
            }}
            onClose={() => setOpenDrawer(null)}
          />
        </div>
      ) : null}

      <p className="tl-title" aria-hidden="true">
        Chrome Motion Testbed
      </p>
    </div>
  );
}
