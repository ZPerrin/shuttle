import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { habitGrid, habitPattern, litCount, type DensityKey, type LensKey } from "./habitPattern";
import { lensEquivalence, lightStyle, type LightConfig } from "./habitTuning";
import "./habitTokens.css";
import "./habitTreatments.css";

/**
 * The pieces every slide in this deck is built from: the panel itself, its live
 * geometry readout, and the mock app chrome it has to be judged inside.
 *
 * The markup is Jack's `Panel.tsx` markup — a `.hl-frame` wrapping a `.hl-panel`
 * grid of `<button>` lights, one per day, each carrying `is-lit` / `is-today`
 * and an aria-pressed state. Only the class prefix differs, so a tuning that
 * needed extra elements to work would be visibly cheating.
 */

/** A weekday name per grid row, so a light in the year wall says which day it
 *  is the way the app's `lightLabel` does. */
const DAY_NAMES = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

type HabitPanelProps = {
  config: LightConfig;
  /** Marks the last cell as today, exactly as the app does. Off for specimen
   *  strips where a stray outline would read as part of the light. */
  markToday?: boolean;
};

/**
 * One light per day across the span, at whatever cell size the sliders say.
 * Clicking one toggles that day — locally, since there is no ledger here — so
 * the press feel of a tuning can be felt rather than argued about. Local flips
 * survive every slider move (the wall must not reshuffle underneath a tuning)
 * and clear when the panel is remounted on a span or density change.
 */
export function HabitPanel({ config, markToday = true }: HabitPanelProps) {
  const [flipped, setFlipped] = useState<ReadonlySet<number>>(() => new Set());
  const grid = habitGrid(config.span);
  const pattern = habitPattern(config.density, config.span);
  const isLit = (index: number) => pattern[index] !== flipped.has(index);
  const today = grid.cells.length - 1;

  const toggle = (index: number) =>
    setFlipped((current) => {
      const next = new Set(current);
      if (next.has(index)) {
        next.delete(index);
      } else {
        next.add(index);
      }
      return next;
    });

  return (
    <div
      className="hl-panel"
      data-span={config.span}
      data-mode={config.mode}
      data-unlit={config.mode === "shipped" ? "--rule" : config.unlitFill}
      data-edge={config.mode === "shipped" ? "above" : config.edgeDirection}
      data-anchor={config.mode === "shipped" ? "literal" : config.edgeAnchor}
      data-lens={config.mode === "parametric" && config.lamp === "backlit" ? "on" : undefined}
      style={{ ...lightStyle(config.tuning), "--hl-cols": grid.columns } as CSSProperties}
      role="group"
      aria-label={`habit — one light per day, ${config.span} span`}
    >
      {grid.cells.map((cell) => {
        const on = isLit(cell.index);
        const weekday = DAY_NAMES[(cell.row - 1) % 7];
        return (
          <button
            key={cell.index}
            type="button"
            className={`hl-light${on ? " is-lit" : ""}${markToday && cell.index === today ? " is-today" : ""}`}
            data-mode={config.mode}
            style={{ gridColumn: cell.column, gridRow: cell.row }}
            aria-pressed={on}
            aria-label={`${weekday} day ${cell.index + 1} · ${on ? "lit" : "unlit"}`}
            onClick={() => toggle(cell.index)}
          />
        );
      })}
    </div>
  );
}

/**
 * The wall plus the readout that keeps it honest.
 *
 * Cell size is a slider now rather than one of the app's four lens sizes, so
 * the readout has to say where on that axis you are standing: the dialled cell,
 * the app lens it lands nearest, and the grid being drawn — `13px · year ·
 * 53 × 7`. It also measures what the browser ACTUALLY laid out, because the
 * panel squeezes rather than overflows (the app's own behaviour on a narrow
 * stage): a 793px year wall in a half-width pane is not being judged at real
 * scale, and the readout says so in the error register rather than letting the
 * squeeze pass for the light.
 */
export function HabitWall({ config, markToday }: HabitPanelProps) {
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [rendered, setRendered] = useState<number | null>(null);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame || typeof ResizeObserver === "undefined") {
      return;
    }
    const measure = () => {
      const cell = frame.querySelector(".hl-light");
      // Layout space, never getBoundingClientRect: the canvas scene folds its
      // zoom into screen rects and would report a false cell size under scale.
      setRendered(cell instanceof HTMLElement && cell.clientWidth > 0 ? cell.clientWidth : null);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [config.tuning.cellPx, config.tuning.gapRatio, config.span]);

  const squeezed = rendered !== null && config.tuning.cellPx - rendered > 0.5;

  return (
    <div className="hl-frame" ref={frameRef}>
      <HabitPanel config={config} markToday={markToday} />
      <p className="hl-readout" data-squeezed={squeezed ? "true" : undefined}>
        {lensEquivalence(config.tuning, config.span)}
        {squeezed
          ? ` · squeezed to ${Math.round((rendered as number) * 10) / 10}px — widen the pane at the seam`
          : ""}
      </p>
    </div>
  );
}

/** The lit tally the app prints under the panel, before any local flips — the
 *  honest render of the pattern the slide is showing. */
export function panelDatum(name: string, span: LensKey, density: DensityKey): string {
  const pattern = habitPattern(density, span);
  return `${name} · ${litCount(pattern)} / ${pattern.length} days`;
}

const LENS_STRIP = ["day", "week", "month", "year", "lifetime"] as const;

type HudMockProps = {
  /** Which theme's token block the mock (and everything inside it) runs on. The
   *  mock carries `.hl-theme` itself, so two of these can stand side by side in
   *  opposite themes. */
  theme: "light" | "dark";
  /** Which lens chip reads active. `lifetime` is always present and always
   *  dead, because in the app it is: the panel refuses a span with no daily
   *  grid. Rendering it live would be a dishonest affordance. */
  span: LensKey;
  onSpanChange?: (span: LensKey) => void;
  /** The small-caps datum callout beneath the panel. */
  datum: string;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
};

/**
 * The surrounding interface, mocked from Jack's own parts: `hud.css`'s crop
 * marks, `lens.css`'s strip, `controls.css`'s chip plates, `habit.css`'s datum
 * line. This is the failure mode of the two rejected rounds — treatments
 * rendered naked on a blank card — so no light in this deck is ever shown
 * without it.
 */
export function HudMock({
  theme,
  span,
  onSpanChange,
  datum,
  className,
  style,
  children,
}: HudMockProps) {
  return (
    <section
      className={`hl-hud hl-theme ${className ?? ""}`.trim()}
      data-theme={theme}
      style={style}
    >
      <span className="hl-crop hl-crop-tl" aria-hidden="true" />
      <span className="hl-crop hl-crop-tr" aria-hidden="true" />
      <span className="hl-crop hl-crop-bl" aria-hidden="true" />
      <span className="hl-crop hl-crop-br" aria-hidden="true" />

      <div className="hl-lens-strip" role="group" aria-label="View window">
        <span className="hl-lens-key">lens</span>
        {LENS_STRIP.map((key) => (
          <button
            key={key}
            type="button"
            className="hl-chip"
            data-active={key === span ? "true" : undefined}
            disabled={key === "lifetime"}
            title={key === "lifetime" ? "lifetime has no daily grid — year is the widest panel" : key}
            onClick={key === "lifetime" ? undefined : () => onSpanChange?.(key)}
          >
            {key}
          </button>
        ))}
      </div>

      {children}

      <p className="hl-datum">{datum}</p>
    </section>
  );
}
