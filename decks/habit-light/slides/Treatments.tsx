import { useState, type CSSProperties } from "react";
import {
  TestBenchRadio,
  TestBenchSettings,
  TestBenchSettingsGroup,
  TestBenchSlide,
  useTestBenchTheme,
} from "../../../webapp/src/slides/TestBench";
import {
  HabitPanel,
  panelDatum,
  TREATMENT_COPY,
  TREATMENT_KEYS,
  type TreatmentKey,
} from "./HabitPanel";
import { DENSITY_COPY, DENSITY_KEYS, type DensityKey, type LensKey } from "./habitPattern";
import "./Treatments.css";

/**
 * Head-to-head: the same wall, the same density, two treatments, either theme.
 *
 * The ladder is the argument. A habit light is not one size — it is 132px at
 * the day lens and 13px at the year lens, and both rejected rounds were judged
 * at one size on a blank card. Each pane stacks the day pair, the week row and
 * the month block at their real pixel sizes, on Jack's own paper inside the
 * crop marks, so a treatment that only works big fails visibly in one glance.
 *
 * Pane A opens on the shipped baseline so there is always a control on screen;
 * pane B opens on Blueprint-native, the candidate that has never been tried.
 * Either pane can be set to anything, including the same treatment in opposite
 * themes — the fastest way to see the light/dark asymmetry.
 */

const LADDER: { lens: LensKey; note: string }[] = [
  { lens: "week", note: "week · 52px · 7 lights" },
  { lens: "month", note: "month · 36px · 30 lights" },
];

function DayPair({ treatment }: { treatment: TreatmentKey }) {
  // The day lens is one light in the app; the pair is a deliberate specimen —
  // lit beside unlit at 132px, where a treatment's on/off contrast AND its
  // unlit-versus-paper relationship are both at their largest and most damning.
  return (
    <div className="hlt-specimen">
      <p className="hl-caption">day · 132px · lit / unlit</p>
      <div
        className="hl-panel"
        data-lens="day"
        data-treatment={treatment}
        style={{ "--hl-cols": 2 } as CSSProperties}
      >
        <button
          type="button"
          className="hl-light is-lit"
          data-treatment={treatment}
          aria-pressed={true}
          aria-label="specimen · lit"
        />
        <button
          type="button"
          className="hl-light"
          data-treatment={treatment}
          aria-pressed={false}
          aria-label="specimen · unlit"
        />
      </div>
    </div>
  );
}

function TreatmentBoard({ treatment, density }: { treatment: TreatmentKey; density: DensityKey }) {
  const theme = useTestBenchTheme();
  const copy = TREATMENT_COPY[treatment];

  return (
    <div className="hlt-board hl-theme" data-theme={theme} data-treatment={treatment}>
      <span className="hl-crop hl-crop-tl" aria-hidden="true" />
      <span className="hl-crop hl-crop-tr" aria-hidden="true" />
      <span className="hl-crop hl-crop-bl" aria-hidden="true" />
      <span className="hl-crop hl-crop-br" aria-hidden="true" />

      <header className="hlt-header">
        <p className="hlt-name">{copy.name}</p>
        <p className="hlt-thesis">{copy.thesis}</p>
      </header>

      <div className="hlt-ladder">
        <DayPair treatment={treatment} />
        {LADDER.map(({ lens, note }) => (
          <div key={lens} className="hlt-specimen">
            <p className="hl-caption">{note}</p>
            <HabitPanel
              key={`${lens}-${density}`}
              treatment={treatment}
              lens={lens}
              density={density}
            />
          </div>
        ))}
      </div>

      <footer className="hlt-foot">
        <p className="hl-datum">{panelDatum("reading habit", "month", density)}</p>
        <p className="hl-caption">{DENSITY_COPY[density]}</p>
      </footer>
    </div>
  );
}

function TreatmentSettings({
  treatment,
  density,
  onTreatment,
  onDensity,
}: {
  treatment: TreatmentKey;
  density: DensityKey;
  onTreatment: (next: TreatmentKey) => void;
  onDensity: (next: DensityKey) => void;
}) {
  return (
    <TestBenchSettings>
      <TestBenchSettingsGroup title="Light treatment">
        <TestBenchRadio
          label="Treatment"
          value={treatment}
          options={TREATMENT_KEYS}
          onChange={onTreatment}
        />
      </TestBenchSettingsGroup>
      <TestBenchSettingsGroup title="Wall the treatment is judged on">
        <TestBenchRadio
          label="Density"
          value={density}
          options={DENSITY_KEYS}
          onChange={onDensity}
        />
      </TestBenchSettingsGroup>
    </TestBenchSettings>
  );
}

export function TreatmentsSlide() {
  const [treatmentA, setTreatmentA] = useState<TreatmentKey>("baseline");
  const [treatmentB, setTreatmentB] = useState<TreatmentKey>("blueprint");
  const [densityA, setDensityA] = useState<DensityKey>("dense");
  const [densityB, setDensityB] = useState<DensityKey>("dense");

  return (
    <TestBenchSlide
      slideId="habit-light-treatments"
      titlePrefix="Habit Light"
      paneA={<TreatmentBoard treatment={treatmentA} density={densityA} />}
      paneB={<TreatmentBoard treatment={treatmentB} density={densityB} />}
      settingsA={
        <TreatmentSettings
          treatment={treatmentA}
          density={densityA}
          onTreatment={setTreatmentA}
          onDensity={setDensityA}
        />
      }
      settingsB={
        <TreatmentSettings
          treatment={treatmentB}
          density={densityB}
          onTreatment={setTreatmentB}
          onDensity={setDensityB}
        />
      }
    />
  );
}
