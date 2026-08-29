import type { ReactNode } from "react";
import {
  TestBenchRadio,
  TestBenchSettings,
  TestBenchSettingsGroup,
  TestBenchSliders,
  type TestBenchSliderDef,
} from "../../../webapp/src/slides/TestBench";
import { DENSITY_KEYS, type DensityKey } from "./habitPattern";
import {
  applyPreset,
  BODY_SLIDERS,
  EDGE_ANCHORS,
  EDGE_DIRECTIONS,
  EDGE_SLIDERS,
  LAMP_MODES,
  LIGHT_MODES,
  LENS_SLIDERS,
  LIT_SLIDERS,
  matchPreset,
  PRESET_COPY,
  PRESET_KEYS,
  SPAN_KEYS,
  UNLIT_FILLS,
  UNLIT_SLIDERS,
  type LightConfig,
  type PresetKey,
  type SpanKey,
  type Tuning,
} from "./habitTuning";
import "./HabitSettings.css";

/**
 * One settings bank, shared by every slide in the deck.
 *
 * The frame's own convention is that A and B use the same groups so the sides
 * stay comparable; here it goes one step further — all three slides use the
 * same groups, so a tuning arrived at on the main bench can be carried to the
 * year wall or the diagnosis without re-learning the controls. Because these
 * are the frame's standard slider / radio rows, the drawer's `copy to
 * clipboard` serializes the whole tuning for free.
 *
 * Presets sit at the top as jump-starts rather than modes: the row reads
 * `custom` the moment any number leaves the named point, so it never claims to
 * be showing something it isn't.
 */

/** The drawer's grid is two columns of controls, and a radio row with four or
 *  five options is wider than one of them — it would render clipped. The frame
 *  owns `.tb-radio`, so rather than restyle a shared class from a deck, each
 *  group of options gets a wrapper this deck DOES own and spans the full width
 *  from there. `serializeSettings` reads `.tb-radio` as a descendant, so the
 *  copy-to-clipboard block is unaffected. */
function Wide({ children }: { children: ReactNode }) {
  return <div className="hls-wide">{children}</div>;
}

const BODY = BODY_SLIDERS as TestBenchSliderDef<Tuning>[];
const UNLIT = UNLIT_SLIDERS as TestBenchSliderDef<Tuning>[];
const EDGE = EDGE_SLIDERS as TestBenchSliderDef<Tuning>[];
const LIT = LIT_SLIDERS as TestBenchSliderDef<Tuning>[];
const LENS = LENS_SLIDERS as TestBenchSliderDef<Tuning>[];

export type HabitSettingsProps = {
  config: LightConfig;
  onChange: (next: LightConfig) => void;
};

export function HabitSettings({ config, onChange }: HabitSettingsProps) {
  const preset = matchPreset(config);
  const shipped = config.mode === "shipped";
  const set = <K extends keyof LightConfig>(key: K, value: LightConfig[K]) =>
    onChange({ ...config, [key]: value });
  const tune = (tuning: Tuning) => onChange({ ...config, tuning });

  return (
    <TestBenchSettings>
      <TestBenchSettingsGroup title="Preset & control">
        <Wide>
          <TestBenchRadio
            label="Preset"
            value={preset}
            options={PRESET_KEYS}
            onChange={(next: PresetKey) => onChange(applyPreset(config, next))}
          />
        </Wide>
        <Wide>
          <TestBenchRadio
            label="Light"
            value={config.mode}
            options={LIGHT_MODES}
            onChange={(next) => set("mode", next)}
          />
        </Wide>
        <p className="hls-note">{PRESET_COPY[preset]}</p>
        {shipped ? (
          <p className="hls-note hls-warn">
            shipped baseline is the unmodified habit.css — every slider below is inert until Light
            is set back to parametric
          </p>
        ) : null}
      </TestBenchSettingsGroup>

      <TestBenchSettingsGroup title="Wall under test">
        <Wide>
          <TestBenchRadio
            label="Span"
            value={config.span}
            options={SPAN_KEYS}
            onChange={(next: SpanKey) => set("span", next)}
          />
        </Wide>
        <Wide>
          <TestBenchRadio
            label="Density"
            value={config.density}
            options={DENSITY_KEYS}
            onChange={(next: DensityKey) => set("density", next)}
          />
        </Wide>
      </TestBenchSettingsGroup>

      <TestBenchSettingsGroup title="Body">
        <TestBenchSliders sliders={BODY} values={config.tuning} onChange={tune} />
      </TestBenchSettingsGroup>

      <TestBenchSettingsGroup title="Unlit vs paper">
        <Wide>
          <TestBenchRadio
            label="Unlit fill"
            value={config.unlitFill}
            options={UNLIT_FILLS}
            onChange={(next) => set("unlitFill", next)}
          />
        </Wide>
        <TestBenchSliders sliders={UNLIT} values={config.tuning} onChange={tune} />
      </TestBenchSettingsGroup>

      <TestBenchSettingsGroup title="Edge shading">
        <Wide>
          <TestBenchRadio
            label="Anchor"
            value={config.edgeAnchor}
            options={EDGE_ANCHORS}
            onChange={(next) => set("edgeAnchor", next)}
          />
        </Wide>
        <Wide>
          <TestBenchRadio
            label="Lit from"
            value={config.edgeDirection}
            options={EDGE_DIRECTIONS}
            onChange={(next) => set("edgeDirection", next)}
          />
        </Wide>
        <TestBenchSliders sliders={EDGE} values={config.tuning} onChange={tune} />
      </TestBenchSettingsGroup>

      <TestBenchSettingsGroup title="Lit face">
        <TestBenchSliders sliders={LIT} values={config.tuning} onChange={tune} />
      </TestBenchSettingsGroup>

      <TestBenchSettingsGroup title="Lamp">
        <Wide>
          <TestBenchRadio
            label="Lamp"
            value={config.lamp}
            options={LAMP_MODES}
            onChange={(next) => set("lamp", next)}
          />
        </Wide>
        <TestBenchSliders sliders={LENS} values={config.tuning} onChange={tune} />
        <p className="hls-note">
          backlit keeps ONE cap in both states and lights it from behind, so the wall stops swapping
          material per day. edge opacity is the translucency: at 1 it is a lens with a hard edge, low
          and the light dissolves into the cap. the five dials below are inert on face.
        </p>
      </TestBenchSettingsGroup>
    </TestBenchSettings>
  );
}
