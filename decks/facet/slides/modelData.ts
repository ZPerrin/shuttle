export type ModelId = "baseline" | "balanced" | "edge";
export type Region = "North America" | "Europe" | "Asia Pacific";
export type Channel = "Direct" | "Partner" | "Mobile";
export type Segment = "SMB" | "Mid-market" | "Enterprise";
export type Device = "Desktop" | "Mobile";
export type Dimension = "region" | "channel" | "segment";

export type Prediction = {
  id: number;
  model: ModelId;
  actual: boolean;
  score: number;
  region: Region;
  channel: Channel;
  segment: Segment;
  device: Device;
  latency: number;
};

export const MODELS: { id: ModelId; label: string; note: string }[] = [
  { id: "baseline", label: "Baseline 2.1", note: "stable" },
  { id: "balanced", label: "Balanced 3.0", note: "candidate" },
  { id: "edge", label: "Edge 3.0", note: "fast" },
];

export const DIMENSION_VALUES = {
  region: ["North America", "Europe", "Asia Pacific"],
  channel: ["Direct", "Partner", "Mobile"],
  segment: ["SMB", "Mid-market", "Enterprise"],
} as const;

export type Metrics = {
  count: number;
  tp: number;
  fp: number;
  tn: number;
  fn: number;
  precision: number;
  recall: number;
  f1: number;
  accuracy: number;
  positiveRate: number;
  averageScore: number;
  averageLatency: number;
};

export type SliceFilters = Partial<Record<Dimension, string>>;

const clamp = (value: number, min = 0.015, max = 0.985) =>
  Math.max(min, Math.min(max, value));

const noise = (seed: number) => {
  const x = Math.sin(seed * 91.173 + 17.41) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
};

const regions: Region[] = ["North America", "Europe", "Asia Pacific"];
const channels: Channel[] = ["Direct", "Partner", "Mobile"];
const segments: Segment[] = ["SMB", "Mid-market", "Enterprise"];

function truthFor(index: number, region: Region, channel: Channel, segment: Segment): boolean {
  const prevalence =
    0.24 +
    (region === "Asia Pacific" ? 0.08 : region === "Europe" ? -0.025 : 0) +
    (channel === "Partner" ? 0.07 : channel === "Mobile" ? -0.03 : 0) +
    (segment === "Enterprise" ? 0.09 : segment === "SMB" ? -0.035 : 0);

  return (noise(index * 3.7 + 4.1) + 1) / 2 < prevalence;
}

function scoreFor(
  index: number,
  model: ModelId,
  actual: boolean,
  region: Region,
  channel: Channel,
): number {
  const separation = model === "balanced" ? 0.24 : model === "baseline" ? 0.2 : 0.16;
  const center = actual ? 0.5 + separation : 0.5 - separation;
  const modelBias = model === "baseline" ? 0.025 : model === "edge" ? -0.02 : 0;
  const sliceBias =
    (region === "Asia Pacific" ? -0.045 : region === "Europe" ? 0.018 : 0) +
    (channel === "Partner" ? 0.032 : channel === "Mobile" ? -0.025 : 0);
  const spread = model === "balanced" ? 0.32 : model === "baseline" ? 0.34 : 0.36;

  return clamp(center + modelBias + sliceBias + noise(index * 11.3 + model.length * 7.9) * spread);
}

export function createPredictions(size = 540): Prediction[] {
  const rows: Prediction[] = [];

  for (let index = 0; index < size; index += 1) {
    const region = regions[index % regions.length];
    const channel = channels[Math.floor(index / 3) % channels.length];
    const segment = segments[Math.floor(index / 9) % segments.length];
    const device: Device = index % 5 < 3 ? "Desktop" : "Mobile";
    const actual = truthFor(index, region, channel, segment);

    MODELS.forEach(({ id: model }, modelIndex) => {
      const baseLatency = model === "baseline" ? 82 : model === "balanced" ? 116 : 43;
      rows.push({
        id: index,
        model,
        actual,
        score: scoreFor(index, model, actual, region, channel),
        region,
        channel,
        segment,
        device,
        latency:
          baseLatency +
          (device === "Mobile" ? 13 : 0) +
          (region === "Asia Pacific" ? 7 : 0) +
          Math.round((noise(index * 5.2 + modelIndex * 13) + 1) * 7),
      });
    });
  }

  return rows;
}

export const PREDICTIONS = createPredictions();

export function calculateMetrics(rows: Prediction[], threshold: number): Metrics {
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  let scoreTotal = 0;
  let latencyTotal = 0;

  rows.forEach((row) => {
    const predicted = row.score >= threshold;
    if (predicted && row.actual) tp += 1;
    else if (predicted) fp += 1;
    else if (row.actual) fn += 1;
    else tn += 1;
    scoreTotal += row.score;
    latencyTotal += row.latency;
  });

  const count = rows.length;
  const precision = tp + fp === 0 ? 0 : tp / (tp + fp);
  const recall = tp + fn === 0 ? 0 : tp / (tp + fn);

  return {
    count,
    tp,
    fp,
    tn,
    fn,
    precision,
    recall,
    f1: precision + recall === 0 ? 0 : (2 * precision * recall) / (precision + recall),
    accuracy: count === 0 ? 0 : (tp + tn) / count,
    positiveRate: count === 0 ? 0 : (tp + fp) / count,
    averageScore: count === 0 ? 0 : scoreTotal / count,
    averageLatency: count === 0 ? 0 : latencyTotal / count,
  };
}

export function matchesFilters(
  row: Prediction,
  filters: SliceFilters,
  except?: Dimension,
): boolean {
  return (Object.entries(filters) as [Dimension, string][]).every(
    ([dimension, value]) => dimension === except || row[dimension] === value,
  );
}

export function filterBySlices(
  rows: Prediction[],
  filters: SliceFilters,
  except?: Dimension,
): Prediction[] {
  return rows.filter((row) => matchesFilters(row, filters, except));
}

export function calibrationBins(rows: Prediction[], binCount = 6) {
  return Array.from({ length: binCount }, (_, index) => {
    const start = index / binCount;
    const end = (index + 1) / binCount;
    const members = rows.filter(
      (row) => row.score >= start && (index === binCount - 1 ? row.score <= end : row.score < end),
    );
    const positives = members.filter((row) => row.actual).length;

    return {
      start,
      end,
      confidence: members.length === 0 ? (start + end) / 2 : members.reduce((sum, row) => sum + row.score, 0) / members.length,
      observed: members.length === 0 ? 0 : positives / members.length,
      count: members.length,
    };
  });
}

export function scoreHistogram(rows: Prediction[], binCount = 12) {
  return Array.from({ length: binCount }, (_, index) => {
    const start = index / binCount;
    const end = (index + 1) / binCount;
    const members = rows.filter(
      (row) => row.score >= start && (index === binCount - 1 ? row.score <= end : row.score < end),
    );

    return {
      start,
      end,
      positive: members.filter((row) => row.actual).length,
      negative: members.filter((row) => !row.actual).length,
    };
  });
}
