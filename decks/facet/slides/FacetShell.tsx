import type { ReactNode } from "react";
import { MODELS, type ModelId } from "./modelData";
import { stopFacetGesture } from "./interaction";

export function FacetHeader({
  kicker,
  title,
  detail,
  step,
}: {
  kicker: string;
  title: string;
  detail: string;
  step: string;
}) {
  return (
    <header className="facet-header">
      <div>
        <p className="facet-kicker">{kicker}</p>
        <h1>{title}</h1>
      </div>
      <p className="facet-header-detail">{detail}</p>
      <span className="facet-step">{step}</span>
    </header>
  );
}

export function FacetMetric({
  label,
  value,
  context,
}: {
  label: string;
  value: string;
  context?: string;
}) {
  return (
    <div className="facet-metric">
      <span>{label}</span>
      <strong>{value}</strong>
      {context ? <small>{context}</small> : null}
    </div>
  );
}

export function ModelTabs({
  value,
  onChange,
}: {
  value: ModelId;
  onChange: (value: ModelId) => void;
}) {
  return (
    <div className="facet-model-tabs" aria-label="Model version">
      {MODELS.map((model) => (
        <button
          type="button"
          key={model.id}
          className={value === model.id ? "is-active" : ""}
          aria-pressed={value === model.id}
          onPointerDown={stopFacetGesture}
          onClick={(event) => {
            stopFacetGesture(event);
            onChange(model.id);
          }}
        >
          <span>{model.label}</span>
          <small>{model.note}</small>
        </button>
      ))}
    </div>
  );
}

export function FacetPanel({
  title,
  meta,
  className = "",
  children,
}: {
  title: string;
  meta?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`facet-panel ${className}`.trim()}>
      <div className="facet-panel-heading">
        <h2>{title}</h2>
        {meta ? <span>{meta}</span> : null}
      </div>
      {children}
    </section>
  );
}

export const percent = (value: number) => `${Math.round(value * 100)}%`;
