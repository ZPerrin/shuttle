import { useState, type CSSProperties, type ReactNode } from "react";
import {
  DENSITY_COPY,
  habitGrid,
  habitPattern,
  litCount,
  type DensityKey,
  type LensKey,
} from "./habitPattern";
import "./habitTokens.css";
import "./habitTreatments.css";

/**
 * The pieces every slide in this deck is built from: the panel itself, and the
 * mock app chrome it has to be judged inside.
 *
 * The panel's markup is Jack's `Panel.tsx` markup — a `.hl-frame` wrapping a
 * `.hl-panel` grid of `<button>` lights, one per day, each carrying `is-lit` /
 * `is-today` and an aria-pressed state. Only the class prefix differs, so a
 * treatment that needs extra elements to work would be visibly cheating.
 */

export const TREATMENT_KEYS = ["baseline", "blueprint", "socket", "keycap"] as const;

export type TreatmentKey = (typeof TREATMENT_KEYS)[number];

export const TREATMENT_COPY: Record<TreatmentKey, { name: string; thesis: string }> = {
  baseline: {
    name: "Baseline — shipped",
    thesis:
      "The current habit.css, unmodified. Flat --rule unlit, flat --accent lit, a uniform --accent-soft ring.",
  },
  blueprint: {
    name: "Blueprint-native",
    thesis:
      "No shading at all. Unlit is the paper with a ruled hairline; lit is a solid fill with a darker rim. Chunk from size and radius.",
  },
  socket: {
    name: "Socket",
    thesis:
      "Unlit is a recess cut into the paper — zero fill delta, walls shaded top-dark / bottom-light. Lit sits down in the well, no glow.",
  },
  keycap: {
    name: "Keycap",
    thesis:
      "A flat key face over a hard, zero-blur skirt. Height is stated rather than simulated; a press travels the full skirt depth.",
  },
};

/** A weekday name per grid row, so a light in the year wall says which day it
 *  is the way the app's `lightLabel` does. */
const DAY_NAMES = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

type HabitPanelProps = {
  treatment: TreatmentKey;
  lens: LensKey;
  density: DensityKey;
  /** Marks the last cell as today, exactly as the app does. Off for specimen
   *  strips where a stray outline would read as part of the treatment. */
  markToday?: boolean;
};

/**
 * One light per day across the lens span. Clicking one toggles that day —
 * locally, since there is no ledger here — so the press feel of a treatment can
 * actually be felt rather than argued about. Local flips are keyed by day
 * index; mount the panel with a `key` that includes lens and density if you
 * want them cleared on a span change, and without one if you want the same
 * wall to survive a treatment swap (which is the comparison you want).
 */
export function HabitPanel({ treatment, lens, density, markToday = true }: HabitPanelProps) {
  const [flipped, setFlipped] = useState<ReadonlySet<number>>(() => new Set());
  const grid = habitGrid(lens);
  const pattern = habitPattern(density, lens);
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
    <div className="hl-frame">
      <div
        className="hl-panel"
        data-lens={lens}
        data-treatment={treatment}
        data-density={density}
        style={{ "--hl-cols": grid.columns } as CSSProperties}
        role="group"
        aria-label={`habit — one light per day, ${lens} lens, ${treatment} treatment`}
      >
        {grid.cells.map((cell) => {
          const on = isLit(cell.index);
          const weekday = DAY_NAMES[(cell.row - 1) % 7];
          return (
            <button
              key={cell.index}
              type="button"
              className={`hl-light${on ? " is-lit" : ""}${markToday && cell.index === today ? " is-today" : ""}`}
              data-treatment={treatment}
              style={{ gridColumn: cell.column, gridRow: cell.row }}
              aria-pressed={on}
              aria-label={`${weekday} day ${cell.index + 1} · ${on ? "lit" : "unlit"}`}
              onClick={() => toggle(cell.index)}
            />
          );
        })}
      </div>
    </div>
  );
}

/** The lit tally the app prints under the panel, before any local flips — the
 *  honest render of the pattern the slide is showing. */
export function panelDatum(name: string, lens: LensKey, density: DensityKey): string {
  const pattern = habitPattern(density, lens);
  return `${name} · ${litCount(pattern)} / ${pattern.length} days`;
}

const LENS_STRIP = ["day", "week", "month", "year", "lifetime"] as const;

type HudMockProps = {
  /** Which theme's token block the mock (and everything inside it) runs on.
   *  The mock carries `.hl-theme` itself, so a slide can stand two of these
   *  side by side in opposite themes. */
  theme: "light" | "dark";
  /** Which lens chip reads active. `lifetime` is always present and always
   *  dead, because in the app it is: the panel refuses a span with no daily
   *  grid. Rendering it live would be a dishonest affordance. */
  lens: LensKey;
  onLensChange?: (lens: LensKey) => void;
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
 * rendered naked on a blank card — so no treatment in this deck is ever shown
 * without it on at least one slide.
 */
export function HudMock({
  theme,
  lens,
  onLensChange,
  datum,
  className,
  style,
  children,
}: HudMockProps) {
  return (
    <section className={`hl-hud hl-theme ${className ?? ""}`.trim()} data-theme={theme} style={style}>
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
            data-active={key === lens ? "true" : undefined}
            disabled={key === "lifetime"}
            title={key === "lifetime" ? "lifetime has no daily grid — year is the widest panel" : key}
            onClick={key === "lifetime" ? undefined : () => onLensChange?.(key)}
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

/** The one-line caption naming which wall is on screen. */
export function densityCaption(density: DensityKey): string {
  return DENSITY_COPY[density];
}
