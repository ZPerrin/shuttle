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

type DragBounds = {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
};

const FACE_COPY: Record<Face, { name: string; thesis: string; note: string }> = {
  "Playing card": {
    name: "Handled playing-card frame",
    thesis:
      "A handled 3:2 alternate with muted live accents and more tactile motion than the shipped bezel.",
    note: "The lab surface stays neutral; the fork is expressed inside the prototype card itself.",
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

const SHIPPED_DECK_STACK_COUNT = 3;
const ALTERNATE_DECK_STACK_COUNT = 5;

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
  const isPlaying = settings.face === "Playing card";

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
      {isPlaying ? (
        <span className="sct-card-handle" aria-hidden="true">
          <span />
        </span>
      ) : null}
      <div className="sct-card-screen">
        <header className="sct-card-header">
          <span>SHUTTLE / 07</span>
          <span>16:9</span>
        </header>
        <div className="sct-card-content">
          <span className="sct-card-kicker">SYSTEM STUDY</span>
          <strong>One frame.<br />Clear signal.</strong>
          <span className="sct-card-rule" />
          {isPlaying ? (
            <span className="sct-card-dynamics" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
          ) : null}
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
    bounds: DragBounds;
  } | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);

  const beginDrag = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    const card = event.currentTarget;
    const bounds = card.getBoundingClientRect();
    const stage = card.parentElement?.getBoundingClientRect();
    const scale = card.clientWidth > 0 ? bounds.width / card.clientWidth : 1;
    const safeScale = Number.isFinite(scale) && scale > 0 ? scale : 1;
    const margin = 8;
    const rawBounds = stage
      ? {
          minX: (stage.left + margin - bounds.left) / safeScale,
          maxX: (stage.right - margin - bounds.right) / safeScale,
          minY: (stage.top + margin - bounds.top) / safeScale,
          maxY: (stage.bottom - margin - bounds.bottom) / safeScale,
        }
      : { minX: -120, maxX: 120, minY: -80, maxY: 80 };
    const dragBounds = {
      minX: Math.min(rawBounds.minX, 0),
      maxX: Math.max(rawBounds.maxX, 0),
      minY: Math.min(rawBounds.minY, 0),
      maxY: Math.max(rawBounds.maxY, 0),
    };
    dragRef.current = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      scale: safeScale,
      bounds: dragBounds,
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
      x: Math.max(drag.bounds.minX, Math.min(drag.bounds.maxX, x)),
      y: Math.max(drag.bounds.minY, Math.min(drag.bounds.maxY, y)),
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
      data-face={FACE_ATTR[settings.face]}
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

function DeckStack({ settings, count }: { settings: CardTreatmentSettings; count: number }) {
  return (
    <div className="sct-stack-wrap">
      <div className="sct-stack" data-depth={count} data-face={FACE_ATTR[settings.face]}>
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
  deckCount,
}: {
  settings: CardTreatmentSettings;
  deckCount: number;
}) {
  const copy = FACE_COPY[settings.face];
  const [dragging, setDragging] = useState(false);
  const isPlaying = settings.face === "Playing card";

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
          <strong>
            {dragging
              ? "Controlled lift"
              : isPlaying
                ? "Handle-led motion"
                : "Cursor-only hover"}
          </strong>
          <p>
            {dragging
              ? "Release to reseat; translation stays inside the specimen area."
              : isPlaying
                ? "The left handle and measured accents keep the alternate visibly alive."
                : "Grab anywhere on the card; the shipped reference stays quiet."}
          </p>
        </div>
        <div className="sct-specimen-stage">
          <LiveCard settings={settings} onDragStateChange={setDragging} />
        </div>
      </section>

      <section className="sct-comparison-section">
        <div className="sct-state-section">
          <p className="sct-section-title">State grammar</p>
          <div className="sct-state-grid">
            {STATE_SPECIMENS.map(({ state, label }) => (
              <div key={state} className="sct-state-specimen">
                <CardPreview settings={settings} state={state} compact />
                <span>{label}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="sct-deck-section">
          <div>
            <p className="sct-section-title">Deck-level card</p>
            <p className="sct-deck-note">
              {deckCount}-card depth is fixed. Paired corner brackets persist on the active lead.
            </p>
          </div>
          <DeckStack settings={settings} count={deckCount} />
        </div>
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
  lift: "High",
  bezel: {
    bezelThickness: 18,
    cornerRoundness: 18,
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
  // Pane A is the shipped Shuttle projection-card reference; pane B is the
  // earlier playing-card alternative. Both remain independently tunable.
  const [settingsA, setSettingsA] = useState(BEZEL_DEFAULTS);
  const [settingsB, setSettingsB] = useState(PLAYING_DEFAULTS);

  return (
    <TestBenchSlide
      slideId="the-lab-slide-card-treatments"
      titlePrefix="Slide Card"
      paneA={<SlideCardTreatmentsExperiment settings={settingsA} deckCount={SHIPPED_DECK_STACK_COUNT} />}
      paneB={<SlideCardTreatmentsExperiment settings={settingsB} deckCount={ALTERNATE_DECK_STACK_COUNT} />}
      settingsA={<SlideCardTreatmentsSettings settings={settingsA} onChange={setSettingsA} />}
      settingsB={<SlideCardTreatmentsSettings settings={settingsB} onChange={setSettingsB} />}
    />
  );
}
