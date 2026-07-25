import { useState } from "react";
import {
  TestBenchRadio,
  TestBenchSettings,
  TestBenchSettingsGroup,
  TestBenchSlide,
} from "../../../webapp/src/slides/TestBench";
import "./SlideCardTreatments.css";

/**
 * P7 bench — the canvas-scene slide card ("white, nebulous playing cards")
 * head-to-head against two genuinely different candidates. Pane A defaults to
 * Warm Paper, pane B to Themed Panel; either pane can be flipped to the other
 * candidate from its own settings drawer (Treatment radio) so the operator can
 * put both candidates on one side for a close look, or swap them, without
 * touching code. Six mock tiles per pane show the resting look plus the full
 * accent-state family (`.slide-node-*` / `data-active` in
 * `webapp/src/styles/global.css:157-232,996-1056`) reproduced at this scale —
 * nothing here writes to global.css, this is comparison only.
 *
 * The two candidates take opposite positions on the pinned-white-paper
 * decision (global.css:243's standing comment) rather than one lightly
 * retouching the other — see each candidate's CANDIDATE_COPY thesis/stance
 * below for the explicit reaffirm-or-drop reasoning.
 *
 * Two calibration sections sit below the state-family grid, because the grid
 * alone answers the wrong question twice over: its tiles are portrait
 * (aspect ~0.57) while a real canvas-scene `.slide` card is landscape
 * (960x540, aspect 1.78 — corner radius, border weight and indicator size all
 * read differently three times wider), and it renders everything at 1:1 while
 * the operator's canvas grid actually sits at 11-38% zoom, where a 1px ring or
 * 6px dot is a fraction of a device pixel. LANDSCAPE_TILES adds true-16:9
 * copies at 1:1 so proportion judgments transfer; ZOOM_LEVELS scales copies
 * of those same tiles down to real grid zoom so the operator can see an
 * indicator actually vanish, not just take it on faith.
 */

type CandidateId = "paper" | "panel";

const CANDIDATE_RADIO_LABEL: Record<CandidateId, string> = {
  paper: "Warm Paper",
  panel: "Themed Panel",
};

const CANDIDATE_LABEL_TO_ID: Record<string, CandidateId> = {
  "Warm Paper": "paper",
  "Themed Panel": "panel",
};

const CANDIDATE_COPY: Record<
  CandidateId,
  { name: string; thesis: string; stance: string }
> = {
  paper: {
    name: "A — Warm Paper",
    thesis:
      "The card stays literal paper: a warm, constant tone regardless of the canvas theme, lifted off the canvas with a soft top sheen instead of a flat white slab.",
    stance:
      "Pinned-white REAFFIRMED — paper is the constant object here; the room's light (the canvas theme) changes, the page itself doesn't.",
  },
  panel: {
    name: "B — Themed Panel",
    thesis:
      "The card joins the rest of the UI as a themed panel — light/dark like every other surface — instead of standing apart as a fixed-white island.",
    stance:
      "Pinned-white DROPPED — the vanishing-border worry is solved by the ink-mix border every other panel already uses (rail, shelf, command index), not by pinning the paper white.",
  },
};

const STATE_TILES: { id: string; label: string }[] = [
  { id: "resting", label: "Resting" },
  { id: "active-slide", label: "Active slide" },
  { id: "active-deck", label: "Active deck" },
  { id: "hover", label: "Stack-lead hover" },
  { id: "dragging", label: "Dragging" },
  { id: "orphan", label: "Orphan" },
];

// True-16:9 additions (P1): the state family above is portrait-shaped by
// accident of its grid, not by design, so it can't answer a proportion
// question a real 960x540 card will actually face. Three states are enough to
// judge rest plus both indicator marks at the real ratio; ZOOM_LEVELS below
// reuses this same tile at scale so the indicator-visibility question is
// answered on the identical shape, not a second stand-in.
const LANDSCAPE_TILES: { id: string; label: string }[] = [
  { id: "resting", label: "Resting — 16:9" },
  { id: "active-slide", label: "Active slide — 16:9" },
  { id: "active-deck", label: "Active deck — 16:9" },
];

// The operator's canvas grid runs 11-38% zoom (the addressless boot lands
// near 11%); the state-family grid above shows every indicator at 1:1, the
// one scale where "is it visible" can't be asked. transform: scale() on a
// copy of the fixed-size reference tile is the honest way to show the
// question, since the indicators are literal px (1px ring, 6px dot, 2px
// stripe) that don't shrink with the tile — only the zoom does that to them.
const ZOOM_LEVELS: { zoomAttr: "11" | "38"; label: string }[] = [
  { zoomAttr: "11", label: "11% — boot zoom" },
  { zoomAttr: "38", label: "38% — max grid zoom" },
];

const ZOOM_INDICATOR_STATES: { id: string; label: string }[] = [
  { id: "active-slide", label: "Active slide" },
  { id: "active-deck", label: "Active deck" },
];

function SlideCardTreatmentsExperiment({ candidate }: { candidate: CandidateId }) {
  const copy = CANDIDATE_COPY[candidate];
  return (
    <div className="sct-board">
      <header className="sct-header">
        <p className="sct-header-name">{copy.name}</p>
        <p className="sct-header-thesis">{copy.thesis}</p>
        <p className="sct-header-stance">{copy.stance}</p>
      </header>
      <div className="sct-grid">
        {STATE_TILES.map((state) => (
          <div key={state.id} className="sct-tile" data-candidate={candidate} data-state={state.id}>
            <span className="sct-tile-label">{state.label}</span>
          </div>
        ))}
      </div>
      <section className="sct-section">
        <p className="sct-section-title">Real aspect (960x540, 16:9) — proportion check</p>
        <div className="sct-landscape-row">
          {LANDSCAPE_TILES.map((state) => (
            <div
              key={state.id}
              className="sct-tile sct-tile-landscape"
              data-candidate={candidate}
              data-state={state.id}
            >
              <span className="sct-tile-label">{state.label}</span>
            </div>
          ))}
        </div>
      </section>
      <section className="sct-section">
        <p className="sct-section-title">Indicators at real canvas-grid zoom</p>
        <div className="sct-zoom-groups">
          {ZOOM_LEVELS.map((level) => (
            <div key={level.zoomAttr} className="sct-zoom-group">
              <p className="sct-zoom-group-label">{level.label}</p>
              <div className="sct-zoom-items">
                {ZOOM_INDICATOR_STATES.map((state) => (
                  <div key={state.id} className="sct-zoom-item">
                    <div className="sct-zoom-frame" data-zoom={level.zoomAttr}>
                      <div
                        className="sct-tile sct-tile-landscape sct-tile-zoom-base sct-zoom-tile-scaled"
                        data-candidate={candidate}
                        data-state={state.id}
                        data-zoom={level.zoomAttr}
                      />
                    </div>
                    <span className="sct-zoom-item-label">{state.label}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function SlideCardTreatmentsSettings({
  candidate,
  onCandidateChange,
}: {
  candidate: CandidateId;
  onCandidateChange: (next: CandidateId) => void;
}) {
  return (
    <TestBenchSettings>
      <TestBenchSettingsGroup title="Treatment">
        <TestBenchRadio
          label="Candidate"
          value={CANDIDATE_RADIO_LABEL[candidate]}
          options={["Warm Paper", "Themed Panel"] as const}
          onChange={(next) => onCandidateChange(CANDIDATE_LABEL_TO_ID[next])}
        />
      </TestBenchSettingsGroup>
    </TestBenchSettings>
  );
}

export function SlideCardTreatmentsSlide() {
  // Independently stateful per pane (the ChromeLabSlide pattern) — either side
  // can be flipped to either candidate from its own drawer, test-bench-lifetime
  // only, so it resets to the A/Paper vs B/Panel default on remount.
  const [candidateA, setCandidateA] = useState<CandidateId>("paper");
  const [candidateB, setCandidateB] = useState<CandidateId>("panel");

  return (
    <TestBenchSlide
      slideId="the-lab-slide-card-treatments"
      titlePrefix="Slide Card"
      paneA={<SlideCardTreatmentsExperiment candidate={candidateA} />}
      paneB={<SlideCardTreatmentsExperiment candidate={candidateB} />}
      settingsA={<SlideCardTreatmentsSettings candidate={candidateA} onCandidateChange={setCandidateA} />}
      settingsB={<SlideCardTreatmentsSettings candidate={candidateB} onCandidateChange={setCandidateB} />}
    />
  );
}
