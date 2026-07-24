import { useMemo, useState } from "react";
import {
  calculateMetrics,
  DIMENSION_VALUES,
  PREDICTIONS,
  scoreHistogram,
  type ModelId,
} from "./modelData";
import { FacetHeader, FacetMetric, FacetPanel, ModelTabs, percent } from "./FacetShell";
import { stopFacetGesture } from "./interaction";
import "./facet.css";

type MatrixCell = "tp" | "fp" | "fn" | "tn";

const CELL_META: Record<MatrixCell, { label: string; detail: string }> = {
  tp: { label: "true positive", detail: "correct interventions" },
  fp: { label: "false positive", detail: "unnecessary reviews" },
  fn: { label: "false negative", detail: "missed opportunities" },
  tn: { label: "true negative", detail: "correct passes" },
};

export function ThresholdSlide() {
  const [model, setModel] = useState<ModelId>("balanced");
  const [threshold, setThreshold] = useState(0.58);
  const [cell, setCell] = useState<MatrixCell>("fp");
  const rows = useMemo(() => PREDICTIONS.filter((row) => row.model === model), [model]);
  const metrics = useMemo(() => calculateMetrics(rows, threshold), [rows, threshold]);
  const histogram = useMemo(() => scoreHistogram(rows, 20), [rows]);
  const maxBin = Math.max(...histogram.map((item) => item.positive + item.negative), 1);
  const selectedRows = rows.filter((row) => {
    const predicted = row.score >= threshold;
    if (cell === "tp") return predicted && row.actual;
    if (cell === "fp") return predicted && !row.actual;
    if (cell === "fn") return !predicted && row.actual;
    return !predicted && !row.actual;
  });
  const segmentCounts = DIMENSION_VALUES.segment.map((segment) => ({
    segment,
    count: selectedRows.filter((row) => row.segment === segment).length,
  }));
  const maxSegment = Math.max(...segmentCounts.map((item) => item.count), 1);

  return (
    <div className="facet-slide facet-threshold">
      <FacetHeader
        kicker="FACET / DECISION POLICY"
        title="Move the line. See the cost."
        detail="The threshold changes every outcome in place. Select a confusion-matrix cell to trace exactly where that population lives."
        step="02 / THRESHOLD"
      />

      <div className="facet-toolbar">
        <ModelTabs value={model} onChange={setModel} />
        <label className="facet-threshold-control" onPointerDown={stopFacetGesture}>
          <span>confidence threshold</span>
          <strong>{threshold.toFixed(2)}</strong>
          <input
            type="range"
            min="0.25"
            max="0.85"
            step="0.01"
            value={threshold}
            onChange={(event) => setThreshold(Number(event.target.value))}
            onInput={(event) => setThreshold(Number(event.currentTarget.value))}
            onClick={stopFacetGesture}
            aria-label="Confidence threshold"
          />
        </label>
      </div>

      <div className="facet-threshold-grid">
        <FacetPanel title="Score distribution" meta="teal · positive / amber · negative" className="facet-score-panel">
          <div className="facet-score-chart" role="img" aria-label={`Prediction score histogram with threshold at ${threshold.toFixed(2)}`}>
            <div className="facet-score-bars">
              {histogram.map((item) => {
                return (
                  <div className="facet-score-bin" key={item.start}>
                    <span
                      className="facet-score-positive"
                      style={{
                        height: `${(item.positive / maxBin) * 100}%`,
                        bottom: `${(item.negative / maxBin) * 100}%`,
                      }}
                    />
                    <span
                      className="facet-score-negative"
                      style={{ height: `${(item.negative / maxBin) * 100}%` }}
                    />
                  </div>
                );
              })}
            </div>
            <div className="facet-threshold-line" style={{ left: `${threshold * 100}%` }}>
              <span>{threshold.toFixed(2)}</span>
            </div>
            <div className="facet-score-axis"><span>0</span><span>confidence score</span><span>1</span></div>
          </div>
        </FacetPanel>

        <FacetPanel title="Outcome matrix" meta="click a cell" className="facet-matrix-panel">
          <div className="facet-matrix-labels"><span /><span>predicted +</span><span>predicted −</span></div>
          <div className="facet-matrix">
            <span className="facet-matrix-row-label">actual +</span>
            {(["tp", "fn"] as MatrixCell[]).map((key) => (
              <button
                type="button"
                key={key}
                className={`${key === "tp" || key === "tn" ? "is-correct" : "is-error"} ${cell === key ? "is-active" : ""}`}
                aria-pressed={cell === key}
                onPointerDown={stopFacetGesture}
                onClick={(event) => {
                  stopFacetGesture(event);
                  setCell(key);
                }}
              >
                <span>{CELL_META[key].label}</span>
                <strong>{metrics[key]}</strong>
              </button>
            ))}
            <span className="facet-matrix-row-label">actual −</span>
            {(["fp", "tn"] as MatrixCell[]).map((key) => (
              <button
                type="button"
                key={key}
                className={`${key === "tp" || key === "tn" ? "is-correct" : "is-error"} ${cell === key ? "is-active" : ""}`}
                aria-pressed={cell === key}
                onPointerDown={stopFacetGesture}
                onClick={(event) => {
                  stopFacetGesture(event);
                  setCell(key);
                }}
              >
                <span>{CELL_META[key].label}</span>
                <strong>{metrics[key]}</strong>
              </button>
            ))}
          </div>
        </FacetPanel>

        <div className="facet-threshold-metrics">
          <FacetMetric label="precision" value={percent(metrics.precision)} context={`${metrics.fp} false alerts`} />
          <FacetMetric label="recall" value={percent(metrics.recall)} context={`${metrics.fn} misses`} />
          <FacetMetric label="F1 score" value={metrics.f1.toFixed(2)} context={`${Math.round(metrics.positiveRate * 100)}% routed`} />
        </div>
      </div>

      <FacetPanel
        title={`${CELL_META[cell].label} anatomy`}
        meta={`${selectedRows.length} records · ${CELL_META[cell].detail}`}
        className="facet-anatomy"
      >
        <div className="facet-segment-bars">
          {segmentCounts.map((item) => (
            <div key={item.segment}>
              <span>{item.segment}</span>
              <div><i style={{ width: `${(item.count / maxSegment) * 100}%` }} /></div>
              <strong>{item.count}</strong>
            </div>
          ))}
        </div>
      </FacetPanel>
    </div>
  );
}
