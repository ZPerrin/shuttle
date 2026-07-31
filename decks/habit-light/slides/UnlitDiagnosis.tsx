import type { CSSProperties } from "react";
import { TREATMENT_COPY, TREATMENT_KEYS, type TreatmentKey } from "./HabitPanel";
import { edgeLine, fillLine, flipsBetweenThemes, type ThemeKey } from "./unlitDelta";
import "./UnlitDiagnosis.css";

/**
 * The reason the last two rounds were unwinnable, drawn.
 *
 * Every row is one treatment; the two columns are the two themes, each on its
 * own real paper. The strip is a six-day run — two lit, four unlit — at the
 * month cell size, which is large enough to read the edges and small enough to
 * still be a wall. Under each strip is the readout: which token fills the unlit
 * cell, how far its lightness sits from the paper, and which way the edges are
 * lit.
 *
 * Read the baseline row across and the whole complaint is there in the
 * numbers — the fill crosses the paper in one direction in light theme and the
 * other in dark, and the edge lighting inverts with it. Nothing about the
 * baseline's CSS changes between themes; the tokens it names swap ends of the
 * lightness scale underneath it. The rows below hold still.
 */

const THEMES: ThemeKey[] = ["light", "dark"];

/** Two lit, four unlit — enough unlit cells in a row to see whether they read
 *  as a wall of tiles or as gaps in one. */
const RUN = [true, true, false, false, true, false];

function Strip({ treatment, theme }: { treatment: TreatmentKey; theme: ThemeKey }) {
  return (
    <div className="hld-cell hl-theme" data-theme={theme}>
      <div
        className="hl-panel"
        data-lens="month"
        data-treatment={treatment}
        style={{ "--hl-cols": RUN.length } as CSSProperties}
        role="group"
        aria-label={`${treatment} · ${theme} theme`}
      >
        {RUN.map((lit, index) => (
          <button
            key={index}
            type="button"
            className={`hl-light${lit ? " is-lit" : ""}`}
            data-treatment={treatment}
            aria-pressed={lit}
            aria-label={`day ${index + 1} · ${lit ? "lit" : "unlit"}`}
          />
        ))}
      </div>
      <p className="hl-datum hld-readout">{fillLine(treatment, theme)}</p>
      <p className="hl-caption hld-readout">{edgeLine(treatment, theme)}</p>
    </div>
  );
}

export function UnlitDiagnosisSlide() {
  return (
    <div className="hld-slide" data-slide-id="habit-light-unlit-diagnosis">
      <header className="hld-head">
        <p className="hld-title">the unlit cell · why light fails and dark works</p>
        <p className="hld-sub">
          same CSS, both themes. the shipped baseline names --paper and --ink literally, and those
          two swap ends of the lightness scale — so its fill crosses the paper and its lighting
          inverts. a treatment that ignores that fails in light theme again.
        </p>
      </header>

      <div className="hld-grid">
        <span className="hld-col-key" />
        {THEMES.map((theme) => (
          <span key={theme} className="hld-col-key">
            {theme} theme
          </span>
        ))}

        {TREATMENT_KEYS.map((treatment) => (
          <div key={treatment} className="hld-row" data-flips={flipsBetweenThemes(treatment) ? "true" : undefined}>
            <div className="hld-row-key">
              <p className="hld-row-name">{TREATMENT_COPY[treatment].name}</p>
              <p className="hld-verdict">
                {flipsBetweenThemes(treatment) ? "flips between themes" : "holds in both themes"}
              </p>
            </div>
            {THEMES.map((theme) => (
              <Strip key={theme} treatment={treatment} theme={theme} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
