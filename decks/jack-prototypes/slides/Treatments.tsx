import { useState } from "react";
import { TestBenchSlide, useTestBenchTheme } from "../../../webapp/src/slides/TestBench";
import { HabitWall, HudMock, panelDatum } from "./HabitPanel";
import { HabitSettings } from "./HabitSettings";
import { DENSITY_COPY } from "./habitPattern";
import { edgeLine, fillLine, flipsBetweenThemes, litLine, verdictLine } from "./habitDiagnosis";
import {
  defaultConfig,
  matchPreset,
  PRESETS,
  type LightConfig,
  type SpanKey,
} from "./habitTuning";
import "./Treatments.css";

/**
 * The bench where the light is actually dialled.
 *
 * Everything about the light is a slider in this pane's settings drawer (`S`,
 * or the cog on the title bar), and cell size is one of them — so the scale
 * ladder that used to be three fixed specimens is now one wall you drag from
 * 132px down to 13px, watching it survive or turn to mush. The readout under
 * the wall names the app lens each cell size lands on.
 *
 * Pane A opens on the console preset — the direction being chased — and pane B
 * on the shipped baseline, so the control is on screen from the first frame. Either
 * pane can be set to anything, including the same tuning in opposite themes,
 * which is the fastest way to see whether it holds across a theme flip.
 *
 * The frame's `copy to clipboard` in each drawer serializes the whole tuning,
 * so a dial-in that feels right can leave the deck as text.
 */

function TreatmentBoard({
  config,
  onSpan,
}: {
  config: LightConfig;
  onSpan: (span: SpanKey) => void;
}) {
  const theme = useTestBenchTheme();
  const preset = matchPreset(config);

  return (
    <div className="hlt-board hl-theme" data-theme={theme} data-preset={preset}>
      <header className="hlt-header">
        <p className="hlt-name">{preset}</p>
        <p className="hlt-verdict" data-flips={flipsBetweenThemes(config) ? "true" : undefined}>
          {verdictLine(config)}
        </p>
      </header>

      <HudMock
        theme={theme}
        span={config.span}
        onSpanChange={onSpan}
        datum={panelDatum("reading habit", config.span, config.density)}
      >
        <HabitWall config={config} />
      </HudMock>

      <footer className="hlt-foot">
        <p className="hl-caption">{fillLine(config, theme)}</p>
        <p className="hl-caption">{litLine(config, theme)}</p>
        <p className="hl-caption">
          {edgeLine(config, theme)} · {DENSITY_COPY[config.density]}
        </p>
      </footer>
    </div>
  );
}

export function TreatmentsSlide() {
  const [configA, setConfigA] = useState<LightConfig>(() =>
    defaultConfig({ ...PRESETS.console, tuning: { ...PRESETS.console.tuning } }),
  );
  const [configB, setConfigB] = useState<LightConfig>(() =>
    defaultConfig({ ...PRESETS.baseline, tuning: { ...PRESETS.baseline.tuning } }),
  );

  return (
    <TestBenchSlide
      slideId="jack-prototypes-treatments"
      titlePrefix="Jack Prototypes"
      paneA={<TreatmentBoard config={configA} onSpan={(span) => setConfigA({ ...configA, span })} />}
      paneB={<TreatmentBoard config={configB} onSpan={(span) => setConfigB({ ...configB, span })} />}
      settingsA={<HabitSettings config={configA} onChange={setConfigA} />}
      settingsB={<HabitSettings config={configB} onChange={setConfigB} />}
    />
  );
}
