import { useState } from "react";
import type { SceneComponentProps } from "./types";

function SceneBody({
  scene,
  headingLevel,
}: SceneComponentProps & { headingLevel: "h1" | "h2" }) {
  const HeadingTag = headingLevel;

  return (
    <section className={`scene scene-${scene.kind}`} role="region" aria-label={scene.title}>
      {scene.eyebrow ? <p className="scene-eyebrow">{scene.eyebrow}</p> : null}
      <HeadingTag>{scene.title}</HeadingTag>
      {scene.body ? <p className="scene-body">{scene.body}</p> : null}
      {scene.accent ? <div className="scene-accent">{scene.accent}</div> : null}
      {scene.content ? <div className="scene-content">{scene.content}</div> : null}
    </section>
  );
}

type DataVizMetric = {
  label: string;
  value: number;
  className: string;
};

type DataVizVariant = {
  id: string;
  cohort: string;
  metrics: DataVizMetric[];
};

const DATA_VIZ_VARIANTS: DataVizVariant[] = [
  {
    id: "launch",
    cohort: "Launch cohort",
    metrics: [
      { label: "Activation", value: 68, className: "data-viz-bar-activation" },
      { label: "Retention", value: 52, className: "data-viz-bar-retention" },
      { label: "Share rate", value: 31, className: "data-viz-bar-share" },
    ],
  },
  {
    id: "expansion",
    cohort: "Expansion cohort",
    metrics: [
      { label: "Activation", value: 42, className: "data-viz-bar-activation" },
      { label: "Retention", value: 71, className: "data-viz-bar-retention" },
      { label: "Share rate", value: 56, className: "data-viz-bar-share" },
    ],
  },
  {
    id: "enterprise",
    cohort: "Enterprise cohort",
    metrics: [
      { label: "Activation", value: 78, className: "data-viz-bar-activation" },
      { label: "Retention", value: 64, className: "data-viz-bar-retention" },
      { label: "Share rate", value: 38, className: "data-viz-bar-share" },
    ],
  },
];

const DATA_VIZ_BAR_X = [116, 284, 452];
const DATA_VIZ_BASELINE = 272;
const DATA_VIZ_SCALE = 2.8;

function metricPoint(metric: DataVizMetric, index: number) {
  const height = Math.round(metric.value * DATA_VIZ_SCALE);
  const x = DATA_VIZ_BAR_X[index] + 36;
  const y = DATA_VIZ_BASELINE - height;

  return { height, x, y };
}

function linePathForMetrics(metrics: DataVizMetric[]) {
  const points = metrics.map(metricPoint);
  const [first, second, third] = points;

  return `M${first.x} ${first.y} C226 ${first.y - 20} 250 ${second.y + 4} ${second.x} ${second.y} C390 ${second.y - 4} 418 ${third.y + 10} ${third.x} ${third.y}`;
}

function AdoptionVelocityChart() {
  const [variantIndex, setVariantIndex] = useState(0);
  const variant = DATA_VIZ_VARIANTS[variantIndex];

  function swapData() {
    setVariantIndex((current) => (current + 1) % DATA_VIZ_VARIANTS.length);
  }

  return (
    <figure className="data-viz" data-viz-variant={variant.id}>
      <figcaption>
        <span>{variant.cohort}</span>
        <span className="data-viz-caption-actions">
          <strong>Adoption velocity</strong>
          <button
            type="button"
            className="data-viz-swap"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              swapData();
            }}
          >
            Swap data
          </button>
        </span>
      </figcaption>
      <svg
        key={variant.id}
        className="data-viz-chart"
        role="img"
        aria-label="Adoption velocity chart"
        data-animated="true"
        viewBox="0 0 640 320"
      >
        <g className="data-viz-grid" aria-hidden="true">
          <line x1="72" y1="56" x2="584" y2="56" />
          <line x1="72" y1="128" x2="584" y2="128" />
          <line x1="72" y1="200" x2="584" y2="200" />
          <line x1="72" y1="272" x2="584" y2="272" />
        </g>
        <g className="data-viz-bars" aria-hidden="true">
          {variant.metrics.map((metric, index) => {
            const point = metricPoint(metric, index);

            return (
              <rect
                key={metric.label}
                className={`data-viz-bar ${metric.className}`}
                x={DATA_VIZ_BAR_X[index]}
                y={point.y}
                width="72"
                height={point.height}
                rx="12"
              />
            );
          })}
        </g>
        <path
          className="data-viz-line"
          d={linePathForMetrics(variant.metrics)}
          pathLength="1"
          aria-hidden="true"
        />
        <g className="data-viz-points" aria-hidden="true">
          {variant.metrics.map((metric, index) => {
            const point = metricPoint(metric, index);

            return <circle key={metric.label} cx={point.x} cy={point.y} r="9" />;
          })}
        </g>
      </svg>
      <dl className="data-viz-metrics" aria-live="polite">
        {variant.metrics.map((metric) => (
          <div key={metric.label} className="data-viz-metric">
            <dt>
              <span className={`data-viz-swatch ${metric.className}`} aria-hidden="true" />
              {metric.label}
            </dt>
            <dd>{metric.value}%</dd>
          </div>
        ))}
      </dl>
    </figure>
  );
}

export function TitleScene(props: SceneComponentProps) {
  return <SceneBody {...props} headingLevel="h1" />;
}

const ANNOTATION_FUNNEL = [
  { label: "Qualified attention", value: "72k", width: 82 },
  { label: "Demo starts", value: "31k", width: 54 },
  { label: "Shared clips", value: "12k", width: 32 },
];

const ANNOTATION_SCENARIOS = [
  {
    label: "Scenario A",
    lift: "+9%",
    description: "Baseline narration with static context cards.",
    confidence: "64%",
  },
  {
    label: "Scenario B",
    lift: "+18%",
    description: "Live comparison callouts unlock the follow-up path.",
    confidence: "81%",
  },
];

function AnnotationExperiment({ scene }: SceneComponentProps) {
  const [scenarioIndex, setScenarioIndex] = useState(0);
  const scenario = ANNOTATION_SCENARIOS[scenarioIndex];

  function runScenario() {
    setScenarioIndex((current) => (current + 1) % ANNOTATION_SCENARIOS.length);
  }

  return (
    <section className="scene scene-annotation scene-annotation-lab" role="region" aria-label={scene.title}>
      {scene.eyebrow ? <p className="scene-eyebrow">{scene.eyebrow}</p> : null}
      <h2>{scene.title}</h2>
      {scene.body ? <p className="scene-body">{scene.body}</p> : null}
      <div className="annotation-dashboard">
        <figure className="annotation-panel annotation-funnel">
          <figcaption>
            <span>Audience movement</span>
            <strong>Engagement funnel</strong>
          </figcaption>
          <svg role="img" aria-label="Engagement funnel chart" viewBox="0 0 420 220">
            <g className="annotation-chart-grid" aria-hidden="true">
              <line x1="86" y1="36" x2="386" y2="36" />
              <line x1="86" y1="104" x2="386" y2="104" />
              <line x1="86" y1="172" x2="386" y2="172" />
            </g>
            {ANNOTATION_FUNNEL.map((metric, index) => (
              <g key={metric.label} className="annotation-funnel-row">
                <text x="24" y={54 + index * 68}>
                  {metric.label}
                </text>
                <rect x="154" y={28 + index * 68} width={metric.width * 2.4} height="34" rx="10" />
                <text className="annotation-funnel-value" x={166 + metric.width * 2.4} y={51 + index * 68}>
                  {metric.value}
                </text>
              </g>
            ))}
          </svg>
        </figure>
        <figure className="annotation-panel annotation-timeline">
          <figcaption>
            <span>Deck signal</span>
            <strong>Narrative pulse</strong>
          </figcaption>
          <svg role="img" aria-label="Narrative signal timeline" viewBox="0 0 420 220">
            <path
              className="annotation-timeline-band"
              d="M32 164 C88 90 128 148 182 104 C238 58 274 126 330 70 C362 38 386 56 404 42"
              pathLength="1"
            />
            <path
              className="annotation-timeline-fill"
              d="M32 164 C88 90 128 148 182 104 C238 58 274 126 330 70 C362 38 386 56 404 42 L404 196 L32 196 Z"
            />
            <g className="annotation-timeline-points" aria-hidden="true">
              <circle cx="92" cy="102" r="9" />
              <circle cx="184" cy="104" r="9" />
              <circle cx="330" cy="70" r="9" />
            </g>
          </svg>
          <ol className="annotation-timeline-legend">
            <li>Hook</li>
            <li>Proof</li>
            <li>Ask</li>
          </ol>
        </figure>
        <div className="annotation-panel annotation-scenario">
          <div className="annotation-scenario-topline">
            <span>{scenario.label}</span>
            <strong>{scenario.lift}</strong>
          </div>
          <p>{scenario.description}</p>
          <dl>
            <div>
              <dt>Confidence</dt>
              <dd>{scenario.confidence}</dd>
            </div>
            <div>
              <dt>Next action</dt>
              <dd>Route branch</dd>
            </div>
          </dl>
          <button
            type="button"
            className="annotation-scenario-button"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              runScenario();
            }}
          >
            Run scenario
          </button>
          {scene.content ? <p className="annotation-note">{scene.content}</p> : null}
        </div>
      </div>
    </section>
  );
}

export function AnnotationScene(props: SceneComponentProps) {
  return <AnnotationExperiment {...props} />;
}

export function DataScene({ scene }: SceneComponentProps) {
  return (
    <SceneBody
      scene={{
        ...scene,
        content: <AdoptionVelocityChart />,
      }}
      headingLevel="h2"
    />
  );
}

export function MediaScene({ scene }: SceneComponentProps) {
  return (
    <section className={`scene scene-${scene.kind}`} role="region" aria-label={scene.title}>
      {scene.eyebrow ? <p className="scene-eyebrow">{scene.eyebrow}</p> : null}
      <h2>{scene.title}</h2>
      {scene.body ? <p className="scene-body">{scene.body}</p> : null}
      <div className="scene-media video-embed">
        <iframe
          title="Embedded YouTube video"
          src="https://www.youtube-nocookie.com/embed/jNQXAC9IVRw?rel=0&modestbranding=1"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
        />
        {scene.content ? <p>{scene.content}</p> : null}
      </div>
      {scene.accent ? <div className="scene-accent">{scene.accent}</div> : null}
    </section>
  );
}

export function CustomScene(props: SceneComponentProps) {
  return <SceneBody {...props} headingLevel="h2" />;
}
