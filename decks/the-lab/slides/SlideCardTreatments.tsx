import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import {
  TestBenchChoice,
  TestBenchSettings,
  TestBenchSettingsGroup,
  TestBenchSliders,
  TestBenchSlide,
  type TestBenchSliderDef,
} from "../../../webapp/src/slides/TestBench";
import "./SlideCardTreatments.css";

/**
 * P7 bench — slide-deck / playing-card materiality for the canvas card.
 *
 * This is intentionally a prototype-only vocabulary: it does not touch the
 * real `.slide` rules. Each pane can independently tune the complete visual
 * contract, and the live specimen makes hover + drag ownership tangible
 * without adding permanent handle chrome.
 */

const FACE_OPTIONS = ["Playing card", "Projection bezel"] as const;
const LIFT_OPTIONS = ["Low", "Medium", "High"] as const;

type Face = (typeof FACE_OPTIONS)[number];
type DragLift = (typeof LIFT_OPTIONS)[number];

type BezelTuning = {
  bezelThickness: number;
  cornerRoundness: number;
};

type CardTreatmentSettings = {
  face: Face;
  lift: DragLift;
  bezel: BezelTuning;
};

type CardState = "resting" | "hover" | "dragging" | "active";

const FACE_COPY: Record<Face, { name: string; thesis: string; note: string }> = {
  "Playing card": {
    name: "Playing-card frame",
    thesis:
      "A mineral-ivory face locked inside a charcoal keyline: flat, precise, and unmistakably a slide in a deck.",
    note: "No paper grain, torn edge, tab, or permanent handle. Materiality comes from proportion and edge discipline.",
  },
  "Projection bezel": {
    name: "Projected-slide bezel",
    thesis:
      "A dark optical housing around a clean ivory image gate—the card reads as a framed projection surface, not stationery.",
    note: "The bezel owns depth; content stays planar. Hover and drag never rotate the frame.",
  },
};

const FACE_ATTR: Record<Face, string> = {
  "Playing card": "playing",
  "Projection bezel": "bezel",
};

const DECK_STACK_COUNT = 3;

const BEZEL_SLIDERS: TestBenchSliderDef<BezelTuning>[] = [
  {
    key: "bezelThickness",
    label: "Bezel thickness",
    min: 4,
    max: 24,
    step: 1,
  },
  {
    key: "cornerRoundness",
    label: "Corner roundness",
    min: 0,
    max: 18,
    step: 1,
  },
];

const STATE_SPECIMENS: { state: CardState; label: string }[] = [
  { state: "resting", label: "Rest" },
  { state: "hover", label: "Hover · cursor" },
  { state: "dragging", label: "Lift" },
  { state: "active", label: "Active" },
];

function treatmentStyle(settings: CardTreatmentSettings): CSSProperties {
  const compactThickness = Math.max(3, Math.round(settings.bezel.bezelThickness * 4.2) / 10);
  const compactRoundness = Math.round(settings.bezel.cornerRoundness * 4.5) / 10;
  return {
    "--sct-bezel-thickness": `${settings.bezel.bezelThickness}px`,
    "--sct-bezel-radius": `${settings.bezel.cornerRoundness}px`,
    "--sct-bezel-thickness-compact": `${compactThickness}px`,
    "--sct-bezel-radius-compact": `${compactRoundness}px`,
  } as CSSProperties;
}

function CardPreview({
  settings,
  state = "resting",
  compact = false,
  className = "",
  style,
}: {
  settings: CardTreatmentSettings;
  state?: CardState;
  compact?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div
      className={`sct-card ${compact ? "sct-card-compact" : ""} ${className}`.trim()}
      data-face={FACE_ATTR[settings.face]}
      data-lift={settings.lift.toLowerCase()}
      data-state={state}
      style={{ ...treatmentStyle(settings), ...style }}
    >
      <span className="sct-card-corner sct-card-corner-nw" aria-hidden="true" />
      <span className="sct-card-corner sct-card-corner-se" aria-hidden="true" />
      <div className="sct-card-screen">
        <header className="sct-card-header">
          <span>SHUTTLE / 07</span>
          <span>16:9</span>
        </header>
        <div className="sct-card-content">
          <span className="sct-card-kicker">SYSTEM STUDY</span>
          <strong>One frame.<br />Clear signal.</strong>
          <span className="sct-card-rule" />
        </div>
        <footer className="sct-card-footer">
          <span>DECK 03</span>
          <span className="sct-card-page">04</span>
        </footer>
      </div>
    </div>
  );
}

function LiveCard({
  settings,
  onDragStateChange,
}: {
  settings: CardTreatmentSettings;
  onDragStateChange: (dragging: boolean) => void;
}) {
  const dragRef = useRef<{
    pointerId: number;
    clientX: number;
    clientY: number;
    scale: number;
  } | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);

  const beginDrag = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const card = event.currentTarget;
    const bounds = card.getBoundingClientRect();
    const scale = card.clientWidth > 0 ? bounds.width / card.clientWidth : 1;
    dragRef.current = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      scale: Number.isFinite(scale) && scale > 0 ? scale : 1,
    };
    card.setPointerCapture(event.pointerId);
    setDragging(true);
    onDragStateChange(true);
  };

  const moveDrag = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.stopPropagation();
    const x = (event.clientX - drag.clientX) / drag.scale;
    const y = (event.clientY - drag.clientY) / drag.scale;
    setOffset({
      x: Math.max(-42, Math.min(42, x)),
      y: Math.max(-28, Math.min(28, y)),
    });
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    event.stopPropagation();
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    dragRef.current = null;
    setDragging(false);
    setOffset({ x: 0, y: 0 });
    onDragStateChange(false);
  };

  return (
    <div
      className="sct-live-card"
      role="button"
      tabIndex={0}
      aria-label="Drag the card to inspect its lift treatment"
      data-dragging={dragging ? "true" : undefined}
      onPointerDown={beginDrag}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onKeyDown={(event) => {
        if ((event.key === " " || event.key === "Enter") && !dragging) {
          event.preventDefault();
          event.stopPropagation();
          setDragging(true);
          onDragStateChange(true);
        }
      }}
      onKeyUp={(event) => {
        if (event.key === " " || event.key === "Enter") {
          event.preventDefault();
          event.stopPropagation();
          setDragging(false);
          onDragStateChange(false);
        }
      }}
      style={
        {
          "--sct-drag-x": `${offset.x}px`,
          "--sct-drag-y": `${offset.y}px`,
        } as CSSProperties
      }
    >
      <CardPreview settings={settings} state={dragging ? "dragging" : "resting"} />
    </div>
  );
}

function DeckStack({ settings }: { settings: CardTreatmentSettings }) {
  const count = DECK_STACK_COUNT;
  return (
    <div className="sct-stack-wrap">
      <div className="sct-stack" data-depth={count}>
        {Array.from({ length: count - 1 }, (_, index) => (
          <span
            key={index}
            className="sct-stack-layer"
            data-face={FACE_ATTR[settings.face]}
            style={
              {
                ...treatmentStyle(settings),
                "--sct-layer": count - index - 1,
              } as CSSProperties
            }
          />
        ))}
        <CardPreview
          settings={settings}
          compact
          state="active"
          className="sct-stack-lead"
        />
      </div>
      <div className="sct-stack-key">
        <strong>{count}</strong>
        <span>deck cards</span>
      </div>
    </div>
  );
}

function SlideCardTreatmentsExperiment({
  settings,
}: {
  settings: CardTreatmentSettings;
}) {
  const copy = FACE_COPY[settings.face];
  const [dragging, setDragging] = useState(false);

  return (
    <div className="sct-board" data-face={FACE_ATTR[settings.face]}>
      <header className="sct-header">
        <div>
          <p className="sct-header-name">{copy.name}</p>
          <p className="sct-header-thesis">{copy.thesis}</p>
        </div>
        <p className="sct-header-note">{copy.note}</p>
      </header>

      <section className="sct-live-section" aria-label="Live card interaction specimen">
        <div className="sct-stage-copy">
          <span>LIVE SPECIMEN</span>
          <strong>{dragging ? "Controlled lift" : "Cursor-only hover"}</strong>
          <p>{dragging ? "Release to reseat—translation and shadow only." : "Grab anywhere on the card; no visible handle."}</p>
        </div>
        <LiveCard settings={settings} onDragStateChange={setDragging} />
      </section>

      <section className="sct-state-section">
        <p className="sct-section-title">State grammar</p>
        <div className="sct-state-grid">
          {STATE_SPECIMENS.map(({ state, label }) => (
            <div key={state} className="sct-state-specimen">
              <CardPreview settings={settings} state={state} compact />
              <span>{label}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="sct-deck-section">
        <div>
          <p className="sct-section-title">Deck-level card</p>
          <p className="sct-deck-note">
            Three-card depth is fixed. Paired corner brackets persist on the active lead.
          </p>
        </div>
        <DeckStack settings={settings} />
      </section>
    </div>
  );
}

function SlideCardTreatmentsSettings({
  settings,
  onChange,
}: {
  settings: CardTreatmentSettings;
  onChange: (next: CardTreatmentSettings) => void;
}) {
  const set = <K extends keyof CardTreatmentSettings>(
    key: K,
    value: CardTreatmentSettings[K],
  ) => onChange({ ...settings, [key]: value });

  return (
    <TestBenchSettings>
      <TestBenchSettingsGroup title="Card material">
        <TestBenchChoice
          label="Face / treatment"
          value={settings.face}
          options={FACE_OPTIONS}
          onChange={(value) => set("face", value)}
        />
      </TestBenchSettingsGroup>
      {settings.face === "Projection bezel" ? (
        <TestBenchSettingsGroup title="Bezel geometry">
          <TestBenchSliders
            sliders={BEZEL_SLIDERS}
            values={settings.bezel}
            onChange={(bezel) => onChange({ ...settings, bezel })}
          />
        </TestBenchSettingsGroup>
      ) : null}
      <TestBenchSettingsGroup title="Interaction">
        <TestBenchChoice
          label="Drag lift / shadow"
          value={settings.lift}
          options={LIFT_OPTIONS}
          onChange={(value) => set("lift", value)}
        />
      </TestBenchSettingsGroup>
    </TestBenchSettings>
  );
}

const PLAYING_DEFAULTS: CardTreatmentSettings = {
  face: "Playing card",
  lift: "Medium",
  bezel: {
    bezelThickness: 12,
    cornerRoundness: 2,
  },
};

const BEZEL_DEFAULTS: CardTreatmentSettings = {
  face: "Projection bezel",
  lift: "High",
  bezel: {
    bezelThickness: 7,
    cornerRoundness: 7,
  },
};

export function SlideCardTreatmentsSlide() {
  // Each pane remains independently tunable, as every Test Bench experiment
  // is: swap either face or converge the panes on one treatment for detail
  // comparison without changing code.
  const [settingsA, setSettingsA] = useState(PLAYING_DEFAULTS);
  const [settingsB, setSettingsB] = useState(BEZEL_DEFAULTS);

  return (
    <TestBenchSlide
      slideId="the-lab-slide-card-treatments"
      titlePrefix="Slide Card"
      paneA={<SlideCardTreatmentsExperiment settings={settingsA} />}
      paneB={<SlideCardTreatmentsExperiment settings={settingsB} />}
      settingsA={<SlideCardTreatmentsSettings settings={settingsA} onChange={setSettingsA} />}
      settingsB={<SlideCardTreatmentsSettings settings={settingsB} onChange={setSettingsB} />}
    />
  );
}
