import { useMemo, useState } from "react";
import {
  calculateMetrics,
  DIMENSION_VALUES,
  filterBySlices,
  MODELS,
  PREDICTIONS,
  scoreHistogram,
  type Dimension,
  type SliceFilters,
} from "./modelData";
import { FacetHeader, FacetMetric, FacetPanel, percent } from "./FacetShell";
import { stopFacetGesture } from "./interaction";
import "./facet.css";

const DIMENSION_LABEL: Record<Dimension, string> = {
  region: "Region",
  channel: "Acquisition channel",
  segment: "Customer segment",
};

function CrossFilterBars({
  dimension,
  filters,
  onChange,
}: {
  dimension: Dimension;
  filters: SliceFilters;
  onChange: (filters: SliceFilters) => void;
}) {
  const baseRows = PREDICTIONS.filter((row) => row.model === "balanced");
  const candidates = filterBySlices(baseRows, filters, dimension);
  const items = DIMENSION_VALUES[dimension].map((value) => {
    const rows = candidates.filter((row) => row[dimension] === value);
    const metrics = calculateMetrics(rows, 0.58);
    return { value, count: rows.length, errorRate: 1 - metrics.accuracy };
  });
  const maxCount = Math.max(...items.map((item) => item.count), 1);

  return (
    <FacetPanel
      title={DIMENSION_LABEL[dimension]}
      meta={filters[dimension] ? "filtered · click again to clear" : "select a bar"}
      className="facet-filter-panel"
    >
      <div className="facet-filter-bars">
        {items.map((item) => {
          const active = filters[dimension] === item.value;
          return (
            <button
              type="button"
              key={item.value}
              className={active ? "is-active" : ""}
              aria-pressed={active}
              onPointerDown={stopFacetGesture}
              onClick={(event) => {
                stopFacetGesture(event);
                const next = { ...filters };
                if (active) delete next[dimension];
                else next[dimension] = item.value;
                onChange(next);
              }}
            >
              <span className="facet-filter-label">{item.value}</span>
              <span className="facet-filter-track">
                <i style={{ width: `${(item.count / maxCount) * 100}%` }} />
                <em style={{ left: `${Math.min(96, item.errorRate * 260)}%` }} />
              </span>
              <strong>{item.count}</strong>
            </button>
          );
        })}
      </div>
      <div className="facet-filter-legend"><span>volume</span><span>◆ error rate</span></div>
    </FacetPanel>
  );
}

export function SlicesSlide() {
  const [filters, setFilters] = useState<SliceFilters>({});
  const balancedRows = useMemo(
    () => PREDICTIONS.filter((row) => row.model === "balanced"),
    [],
  );
  const activeRows = useMemo(
    () => filterBySlices(balancedRows, filters),
    [balancedRows, filters],
  );
  const activeMetrics = useMemo(() => calculateMetrics(activeRows, 0.58), [activeRows]);
  const histogram = useMemo(() => scoreHistogram(activeRows, 18), [activeRows]);
  const maxBin = Math.max(...histogram.map((item) => item.positive + item.negative), 1);
  const modelMetrics = MODELS.map((model) => ({
    ...model,
    metrics: calculateMetrics(
      filterBySlices(PREDICTIONS.filter((row) => row.model === model.id), filters),
      0.58,
    ),
  }));
  const filterEntries = Object.entries(filters);

  return (
    <div className="facet-slide facet-slices">
      <FacetHeader
        kicker="FACET / CROSS-FILTER"
        title="Ask the data a narrower question."
        detail="Select any category. Every sibling chart, model comparison, and score distribution recomputes against the same population."
        step="03 / SLICES"
      />

      <div className="facet-slice-status">
        <div>
          <span>active population</span>
          <strong>{activeRows.length}</strong>
          <small>of {balancedRows.length} observations</small>
        </div>
        <div className="facet-filter-chips" aria-label="Active filters">
          {filterEntries.length === 0 ? (
            <span className="facet-filter-empty">all dimensions open</span>
          ) : (
            filterEntries.map(([dimension, value]) => (
              <span key={dimension}>{dimension} · {value}</span>
            ))
          )}
        </div>
        <div className="facet-inline-metrics">
          <FacetMetric label="accuracy" value={percent(activeMetrics.accuracy)} />
          <FacetMetric label="F1" value={activeMetrics.f1.toFixed(2)} />
          <FacetMetric label="avg latency" value={`${Math.round(activeMetrics.averageLatency)} ms`} />
        </div>
      </div>

      <div className="facet-crossfilter-grid">
        {(["region", "channel", "segment"] as Dimension[]).map((dimension) => (
          <CrossFilterBars
            key={dimension}
            dimension={dimension}
            filters={filters}
            onChange={setFilters}
          />
        ))}
      </div>

      <div className="facet-slice-lower">
        <FacetPanel title="Model performance in slice" meta="precision ○ / recall ◇" className="facet-model-race">
          <svg viewBox="0 0 420 160" role="img" aria-label="Model precision and recall in the active slice">
            {[0.6, 0.7, 0.8, 0.9, 1].map((tick) => (
              <g key={tick} className="facet-chart-grid">
                <line x1={110 + ((tick - 0.6) / 0.4) * 280} y1="12" x2={110 + ((tick - 0.6) / 0.4) * 280} y2="132" />
                <text x={110 + ((tick - 0.6) / 0.4) * 280} y="151" textAnchor="middle">{Math.round(tick * 100)}</text>
              </g>
            ))}
            {modelMetrics.map((model, index) => {
              const precisionX = 110 + ((model.metrics.precision - 0.6) / 0.4) * 280;
              const recallX = 110 + ((model.metrics.recall - 0.6) / 0.4) * 280;
              const y = 30 + index * 43;
              return (
                <g key={model.id} className={`facet-race-row facet-series-${index + 1}`}>
                  <text x="4" y={y + 4}>{model.label}</text>
                  <line x1={Math.max(110, precisionX)} y1={y} x2={Math.max(110, recallX)} y2={y} />
                  <circle cx={Math.max(110, Math.min(390, precisionX))} cy={y} r="6" />
                  <path d={`M ${Math.max(110, Math.min(390, recallX))} ${y - 7} l 7 7 -7 7 -7 -7 Z`} />
                </g>
              );
            })}
          </svg>
        </FacetPanel>

        <FacetPanel title="Score shape" meta="active slice · Balanced 3.0" className="facet-slice-histogram">
          <div className="facet-score-bars" role="img" aria-label="Score distribution for the active slice">
            {histogram.map((item) => (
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
            ))}
          </div>
          <div className="facet-score-axis"><span>0</span><span>confidence score</span><span>1</span></div>
        </FacetPanel>
      </div>
    </div>
  );
}
