import { useState } from "react";
import { HabitPanel, HudMock, panelDatum, TREATMENT_KEYS, type TreatmentKey } from "./HabitPanel";
import { DENSITY_COPY, DENSITY_KEYS, type DensityKey, type LensKey } from "./habitPattern";
import "./YearWall.css";

/**
 * The slide that decides it.
 *
 * 365 lights in the real 53×7 weekday grid at the real 13px cell, inside the
 * real surrounding chrome — crop marks, the mono uppercase lens strip, the
 * small-caps datum callout — rendered once in light theme and once in dark,
 * one directly above the other. That stacking is the whole test: dark theme
 * currently reads better than light, and a treatment that fixes light by
 * breaking dark is a failure you can only catch by seeing both at once.
 *
 * The lens strip is live. Stepping it down to month or week re-lays both walls
 * at that lens's real cell size, out of the same underlying 365-day run, so the
 * short spans are literally the tail of the wall above rather than a different
 * habit. `lifetime` is present and dead, exactly as it is in the app.
 */

const THEMES: { theme: "light" | "dark"; note: string }[] = [
  { theme: "light", note: "light — the theme that reads wrong today" },
  { theme: "dark", note: "dark — the theme that already works" },
];

export function YearWallSlide() {
  const [treatment, setTreatment] = useState<TreatmentKey>("baseline");
  const [density, setDensity] = useState<DensityKey>("dense");
  const [lens, setLens] = useState<LensKey>("year");

  return (
    <div className="hlw-slide" data-slide-id="habit-light-year-wall">
      <div className="hlb-strip">
        <span className="hlb-title">habit light · in context</span>
        <div className="hlb-set" role="group" aria-label="Treatment">
          <span className="hlb-key">treatment</span>
          {TREATMENT_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              className="hlb-btn"
              data-active={key === treatment ? "true" : undefined}
              onClick={() => setTreatment(key)}
            >
              {key}
            </button>
          ))}
        </div>
        <div className="hlb-set" role="group" aria-label="Density">
          <span className="hlb-key">wall</span>
          {DENSITY_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              className="hlb-btn"
              data-active={key === density ? "true" : undefined}
              onClick={() => setDensity(key)}
            >
              {key}
            </button>
          ))}
        </div>
      </div>

      <div className="hlw-stack">
        {THEMES.map(({ theme, note }) => (
          <div key={theme} className="hlw-slot">
            <HudMock
              theme={theme}
              lens={lens}
              onLensChange={setLens}
              datum={panelDatum("reading habit", lens, density)}
            >
              <HabitPanel
                key={`${theme}-${lens}-${density}`}
                treatment={treatment}
                lens={lens}
                density={density}
              />
            </HudMock>
            <p className="hlb-note">{note}</p>
          </div>
        ))}
      </div>

      <p className="hlb-foot">{DENSITY_COPY[density]}</p>
    </div>
  );
}
