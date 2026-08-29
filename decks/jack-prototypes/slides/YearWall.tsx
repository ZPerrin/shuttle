import { useState } from "react";
import { TestBenchSlide, useTestBenchTheme } from "../../../webapp/src/slides/TestBench";
import { HabitWall, HudMock, panelDatum } from "./HabitPanel";
import { HabitSettings } from "./HabitSettings";
import { DENSITY_COPY } from "./habitPattern";
import { fillLine, verdictLine } from "./habitDiagnosis";
import {
  defaultConfig,
  matchPreset,
  wallWidthPx,
  type LightConfig,
  type SpanKey,
} from "./habitTuning";
import "./YearWall.css";

/**
 * The same bench, opened on the hardest case: 365 lights in the real 53×7
 * weekday grid at a 13px cell, in mock app chrome, in both panes.
 *
 * The comparison this slide is for is light against dark. The frame opens every
 * pane light on purpose, so flip one with `Z` (pointer over the pane) or its ☾
 * tab and the two themes run the same tuning side by side. A tuning that fixes
 * light by breaking dark fails here and nowhere else.
 *
 * How the year wall fits a pane at real scale: it doesn't, at 50/50. The wall
 * is 793px authored and a half-width pane is about 470px, so the grid squeezes
 * it — the app's own behaviour on a narrow stage — and the readout under the
 * wall says exactly what it has been squeezed to, in the error register. Drag
 * the seam to roughly 85% and the pane clears 800px, at which point the readout
 * goes quiet and the cells are a real 13px. That is the frame's own affordance
 * rather than a workaround, and it makes "not at real scale" a visible state
 * instead of a silent one.
 *
 * Everything else is the shared settings bank, so a tuning dialled on the first
 * slide can be typed straight in here.
 */

function YearWallBoard({
  config,
  onSpan,
}: {
  config: LightConfig;
  onSpan: (span: SpanKey) => void;
}) {
  const theme = useTestBenchTheme();
  const authored = wallWidthPx(config.tuning, config.span);

  return (
    <div className="hlw-board hl-theme" data-theme={theme}>
      <header className="hlw-header">
        <p className="hlw-name">
          {theme} · {matchPreset(config)}
        </p>
        <p className="hlw-geom">wall {authored}px authored</p>
      </header>

      <HudMock
        theme={theme}
        span={config.span}
        onSpanChange={onSpan}
        datum={panelDatum("reading habit", config.span, config.density)}
      >
        <HabitWall config={config} />
      </HudMock>

      <footer className="hlw-foot">
        <p className="hl-caption">{fillLine(config, theme)}</p>
        <p className="hl-caption">
          {verdictLine(config)} · {DENSITY_COPY[config.density]}
        </p>
        <p className="hl-caption hlw-hint">z flips this pane's theme · drag the seam for real scale</p>
      </footer>
    </div>
  );
}

/** Both panes open on the same tuning, span and cell — only the theme is meant
 *  to differ, and that is the operator's flip to make. */
function yearConfig(): LightConfig {
  const base = defaultConfig({ span: "year" });
  return { ...base, tuning: { ...base.tuning, cellPx: 13 } };
}

export function YearWallSlide() {
  const [configA, setConfigA] = useState<LightConfig>(yearConfig);
  const [configB, setConfigB] = useState<LightConfig>(yearConfig);

  return (
    <TestBenchSlide
      slideId="jack-prototypes-year-wall"
      titlePrefix="Year Wall"
      paneA={<YearWallBoard config={configA} onSpan={(span) => setConfigA({ ...configA, span })} />}
      paneB={<YearWallBoard config={configB} onSpan={(span) => setConfigB({ ...configB, span })} />}
      settingsA={<HabitSettings config={configA} onChange={setConfigA} />}
      settingsB={<HabitSettings config={configB} onChange={setConfigB} />}
    />
  );
}
