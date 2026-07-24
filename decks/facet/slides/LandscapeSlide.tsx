import { useMemo, useState } from "react";
import {
  calibrationBins,
  calculateMetrics,
  MODELS,
  PREDICTIONS,
  scoreHistogram,
  type ModelId,
} from "./modelData";
import { FacetHeader, FacetMetric, FacetPanel, ModelTabs, percent } from "./FacetShell";
import { stopFacetGesture } from "./interaction";
import "./facet.css";

type ScoreBand = "all" | "low" | "review" | "high";

const bandRange: Record<ScoreBand, [number, number]> = {
  all: [0, 1],
  low: [0, 0.4],
  review: [0.4, 0.7],
  high: [0.7, 1],
};

const bandLabel: Record<ScoreBand, string> = {
  all: "all scores",
  low: "low confidence",
  review: "review band",
  high: "high confidence",
};

function rowsFor(model: ModelId, band: ScoreBand) {
  const [start, end] = bandRange[band];
  return PREDICTIONS.filter(
    (row) =>
      row.model === model &&
      row.score >= start &&
      (end === 1 ? row.score <= end : row.score < end),
  );
}

export function LandscapeSlide() {
  const [model, setModel] = useState<ModelId>("balanced");
  const [band, setBand] = useState<ScoreBand>("all");
  const rows = useMemo(() => rowsFor(model, band), [model, band]);
  const metrics = useMemo(() => calculateMetrics(rows, 0.58), [rows]);
  const calibration = useMemo(() => calibrationBins(rows), [rows]);
  const histogram = useMemo(
    () => scoreHistogram(PREDICTIONS.filter((row) => row.model === model), 15),
    [model],
  );
  const modelPoints = MODELS.map((candidate) => ({
    ...candidate,
    metrics: calculateMetrics(rowsFor(candidate.id, band), 0.58),
  }));
  const maxBin = Math.max(...histogram.map((item) => item.positive + item.negative), 1);

  return (
    <div className="facet-slide facet-landscape">
      <FacetHeader
        kicker="FACET / MODEL INTELLIGENCE"
        title="Choose the model in context."
        detail="Every mark is live. Select a model, then isolate a confidence band—the comparison and calibration views recalculate together."
        step="01 / LANDSCAPE"
      />

      <div className="facet-toolbar">
        <ModelTabs value={model} onChange={setModel} />
        <div className="facet-band-readout">
          <span>active population</span>
          <strong>{bandLabel[band]}</strong>
          <small>{metrics.count} predictions</small>
        </div>
      </div>

      <div className="facet-landscape-grid">
        <FacetPanel title="Decision frontier" meta="threshold · 0.58" className="facet-frontier">
          <svg
            viewBox="0 0 430 230"
            role="img"
            aria-label="Model precision and recall comparison for the selected score band"
          >
            <title>Model decision frontier</title>
            {[0.7, 0.8, 0.9, 1].map((tick) => {
              const x = 48 + ((tick - 0.65) / 0.35) * 342;
              const y = 190 - ((tick - 0.65) / 0.35) * 150;
              return (
                <g key={tick} className="facet-chart-grid">
                  <line x1={x} y1="30" x2={x} y2="190" />
                  <line x1="48" y1={y} x2="390" y2={y} />
                  <text x={x} y="210" textAnchor="middle">{Math.round(tick * 100)}</text>
                  <text x="36" y={y + 4} textAnchor="end">{Math.round(tick * 100)}</text>
                </g>
              );
            })}
            <text className="facet-axis-label" x="219" y="228" textAnchor="middle">recall %</text>
            <text className="facet-axis-label" x="12" y="112" textAnchor="middle" transform="rotate(-90 12 112)">precision %</text>
            <path className="facet-frontier-line" d="M65 172 C155 118 252 77 380 42" />
            {modelPoints.map((point, index) => {
              const x = 48 + ((point.metrics.recall - 0.65) / 0.35) * 342;
              const y = 190 - ((point.metrics.precision - 0.65) / 0.35) * 150;
              return (
                <g
                  key={point.id}
                  className={`facet-model-point facet-series-${index + 1} ${model === point.id ? "is-active" : ""}`}
                  transform={`translate(${Math.max(48, Math.min(390, x))} ${Math.max(30, Math.min(190, y))})`}
                  onPointerDown={stopFacetGesture}
                  onClick={(event) => {
                    stopFacetGesture(event);
                    setModel(point.id);
                  }}
                  role="button"
                  aria-label={`${point.label}: ${percent(point.metrics.precision)} precision, ${percent(point.metrics.recall)} recall`}
                >
                  <circle r={model === point.id ? 11 : 8} />
                  <text x="14" y={index === 1 ? -8 : 4}>{point.label.replace(" 3.0", "")}</text>
                </g>
              );
            })}
          </svg>
        </FacetPanel>

        <div className="facet-metric-column">
          <FacetMetric label="precision" value={percent(metrics.precision)} context="+4 pts vs baseline" />
          <FacetMetric label="recall" value={percent(metrics.recall)} context={`${metrics.fn} misses`} />
          <FacetMetric label="p95 latency" value={`${Math.round(metrics.averageLatency * 1.18)} ms`} context="live slice estimate" />
        </div>

        <FacetPanel title="Calibration" meta="observed ↔ predicted" className="facet-calibration">
          <svg viewBox="0 0 310 180" role="img" aria-label="Calibration curve for the active model and score band">
            <title>Calibration curve</title>
            <line className="facet-calibration-ideal" x1="34" y1="150" x2="286" y2="24" />
            {[0, 0.5, 1].map((tick) => (
              <g key={tick} className="facet-chart-grid">
                <line x1={34 + tick * 252} y1="20" x2={34 + tick * 252} y2="150" />
                <line x1="34" y1={150 - tick * 126} x2="286" y2={150 - tick * 126} />
                <text x={34 + tick * 252} y="169" textAnchor="middle">{Math.round(tick * 100)}</text>
              </g>
            ))}
            <polyline
              className="facet-calibration-path"
              points={calibration
                .filter((item) => item.count > 0)
                .map((item) => `${34 + item.confidence * 252},${150 - item.observed * 126}`)
                .join(" ")}
            />
            {calibration.filter((item) => item.count > 0).map((item) => (
              <circle
                key={item.start}
                className="facet-calibration-dot"
                cx={34 + item.confidence * 252}
                cy={150 - item.observed * 126}
                r={3 + Math.sqrt(item.count) / 2}
              />
            ))}
          </svg>
        </FacetPanel>
      </div>

      <FacetPanel title="Confidence distribution" meta="select a band to cross-filter">
        <div className="facet-histogram" aria-label="Confidence distribution">
          {histogram.map((item) => {
            const center = (item.start + item.end) / 2;
            const itemBand: ScoreBand = center < 0.4 ? "low" : center < 0.7 ? "review" : "high";
            const total = item.positive + item.negative;
            return (
              <button
                type="button"
                key={item.start}
                className={band === itemBand ? "is-active" : ""}
                style={{ "--facet-bar-height": `${Math.max(4, (total / maxBin) * 100)}%` } as React.CSSProperties}
                aria-label={`${Math.round(item.start * 100)} to ${Math.round(item.end * 100)} percent confidence, ${total} predictions`}
                onPointerDown={stopFacetGesture}
                onClick={(event) => {
                  stopFacetGesture(event);
                  setBand((current) => (current === itemBand ? "all" : itemBand));
                }}
              >
                <span />
              </button>
            );
          })}
          <div className="facet-histogram-bands" aria-hidden="true">
            <span>low</span><span>review</span><span>high</span>
          </div>
        </div>
      </FacetPanel>
    </div>
  );
}
