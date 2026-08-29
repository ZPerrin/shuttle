import { useState, type CSSProperties } from "react";
import { TestBenchSlide, useTestBenchTheme } from "../../../webapp/src/slides/TestBench";
import { HabitSettings } from "./HabitSettings";
import {
  edgeDirectionIn,
  flipsBetweenThemes,
  litDeltaL,
  signed,
  THEME_KEYS,
  unlitDeltaL,
  verdictLine,
  type ThemeKey,
} from "./habitDiagnosis";
import { defaultConfig, lightStyle, matchPreset, PRESETS, type LightConfig } from "./habitTuning";
import "./UnlitDiagnosis.css";

/**
 * The diagnostic, wired to the controls.
 *
 * This slide answers one slider. Drag `unlit ΔL vs paper` in either drawer and
 * watch the row for it cross zero: negative is a gray tile lying on the sheet
 * (Minesweeper), positive is an opening in it, and the specimen strips redraw
 * under the number as it goes. Flip `Anchor` between `stable` and `literal` and
 * the lighting row inverts in dark theme only — which is the shipped panel's
 * second, quieter bug.
 *
 * Each pane measures BOTH themes at once, not just its own, because the failure
 * being hunted is a disagreement between them. The specimen strips show the
 * pane's own theme; the table below shows what both themes are doing to the
 * same tuning, and the verdict at the top says whether they agree.
 *
 * Two things fall out of the numbers that no slider can fix, and the slide
 * says so rather than hiding them:
 *
 *   - `--rule` as an unlit fill can never be theme-stable. It is 0.107 below
 *     paper in light and 0.145 above it in dark. Only a signed offset from the
 *     paper itself holds.
 *   - The LIT face inverts in every tuning: `--accent` sits 0.567 below paper
 *     in light theme and 0.585 above it in dark. A lit lamp has to read through
 *     hue and chroma, not through which side of the paper it is on.
 */

/** Two lit, four unlit — enough unlit cells in a row to see whether they read
 *  as a wall of tiles or as gaps in one. */
const RUN = [true, true, false, false, true, false];

function Strip({ config, theme }: { config: LightConfig; theme: ThemeKey }) {
  return (
    <div className="hld-strip hl-theme" data-theme={theme}>
      <p className="hl-caption hld-strip-key">{theme}</p>
      <div
        className="hl-panel"
        data-span="week"
        data-mode={config.mode}
        data-unlit={config.mode === "shipped" ? "--rule" : config.unlitFill}
        data-edge={config.mode === "shipped" ? "above" : config.edgeDirection}
        data-anchor={config.mode === "shipped" ? "literal" : config.edgeAnchor}
        style={{ ...lightStyle(config.tuning), "--hl-cols": RUN.length } as CSSProperties}
        role="group"
        aria-label={`specimen · ${theme} theme`}
      >
        {RUN.map((lit, index) => (
          <button
            key={index}
            type="button"
            className={`hl-light${lit ? " is-lit" : ""}`}
            data-mode={config.mode}
            aria-pressed={lit}
            aria-label={`day ${index + 1} · ${lit ? "lit" : "unlit"}`}
          />
        ))}
      </div>
    </div>
  );
}

/** One measured row across both themes, so a disagreement is a glance rather
 *  than a memory. */
function Row({
  label,
  values,
  disagrees,
}: {
  label: string;
  values: Record<ThemeKey, string>;
  disagrees: boolean;
}) {
  return (
    <div className="hld-row" data-disagrees={disagrees ? "true" : undefined}>
      <span className="hld-row-key">{label}</span>
      {THEME_KEYS.map((theme) => (
        <span key={theme} className="hld-row-value">
          {values[theme]}
        </span>
      ))}
    </div>
  );
}

function DiagnosisBoard({ config }: { config: LightConfig }) {
  const theme = useTestBenchTheme();
  const unlit = { light: unlitDeltaL(config, "light"), dark: unlitDeltaL(config, "dark") };
  const lit = { light: litDeltaL(config, "light"), dark: litDeltaL(config, "dark") };
  const edge = { light: edgeDirectionIn(config, "light"), dark: edgeDirectionIn(config, "dark") };
  const reads = (value: number) => (value > 0 ? "opening" : value < 0 ? "tile" : "flush");

  return (
    <div className="hld-board hl-theme" data-theme={theme}>
      <header className="hld-header">
        <p className="hld-name">{matchPreset(config)}</p>
        <p className="hld-verdict" data-flips={flipsBetweenThemes(config) ? "true" : undefined}>
          {verdictLine(config)}
        </p>
      </header>

      <div className="hld-strips">
        {THEME_KEYS.map((key) => (
          <Strip key={key} config={config} theme={key} />
        ))}
      </div>

      <div className="hld-table">
        <div className="hld-row hld-head-row">
          <span className="hld-row-key" />
          {THEME_KEYS.map((key) => (
            <span key={key} className="hld-row-value">
              {key}
            </span>
          ))}
        </div>
        <Row
          label="unlit ΔL"
          values={{
            light: `${signed(unlit.light)} ${reads(unlit.light)}`,
            dark: `${signed(unlit.dark)} ${reads(unlit.dark)}`,
          }}
          disagrees={Math.sign(unlit.light) !== Math.sign(unlit.dark)}
        />
        <Row
          label="lit ΔL"
          values={{
            light: `${signed(lit.light)} ${reads(lit.light)}`,
            dark: `${signed(lit.dark)} ${reads(lit.dark)}`,
          }}
          disagrees={Math.sign(lit.light) !== Math.sign(lit.dark)}
        />
        <Row
          label="lit from"
          values={{ light: edge.light, dark: edge.dark }}
          disagrees={edge.light !== edge.dark}
        />
      </div>

      <p className="hl-caption hld-note">
        drag unlit ΔL through zero · flip anchor stable ⇄ literal · the rows answer
      </p>
    </div>
  );
}

/** The named preset over the week span the strips draw. The tuning is left
 *  exactly on the preset — nudging even the cell size here would make both panes
 *  open reading `custom`, which is true but useless as a starting point. */
function specimenConfig(preset: "keycap" | "baseline"): LightConfig {
  return defaultConfig({
    ...PRESETS[preset],
    span: "week",
    tuning: { ...PRESETS[preset].tuning },
  });
}

export function UnlitDiagnosisSlide() {
  // A opens on the chosen keycap tuning (which holds); B on the shipped
  // baseline (which flips both ways), so the contrast is the opening state.
  const [configA, setConfigA] = useState<LightConfig>(() => specimenConfig("keycap"));
  const [configB, setConfigB] = useState<LightConfig>(() => specimenConfig("baseline"));

  return (
    <TestBenchSlide
      slideId="jack-prototypes-unlit-diagnosis"
      titlePrefix="Unlit Diagnosis"
      paneA={<DiagnosisBoard config={configA} />}
      paneB={<DiagnosisBoard config={configB} />}
      settingsA={<HabitSettings config={configA} onChange={setConfigA} />}
      settingsB={<HabitSettings config={configB} onChange={setConfigB} />}
    />
  );
}
