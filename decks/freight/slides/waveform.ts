/**
 * Waveform geometry for the chime slide, kept pure so the peak math can be
 * unit-tested against synthetic sample buffers. The slide feeds this the
 * channel data it actually decoded from the shipped audio crate — the drawing is the
 * proof that the asset round-trips as data, not just as a src attribute.
 */

export type WavePeak = {
  min: number;
  max: number;
};

/**
 * Collapse a full sample buffer into one min/max pair per bucket. Min/max (not
 * averaging) keeps transients visible: a chime's attack should stay sharp even
 * at 200 buckets. Never returns more buckets than there are samples.
 */
export function downsamplePeaks(samples: Float32Array, buckets: number): WavePeak[] {
  if (!Number.isFinite(buckets) || buckets <= 0 || samples.length === 0) {
    return [];
  }
  const count = Math.min(Math.floor(buckets), samples.length);
  const peaks: WavePeak[] = [];
  for (let bucket = 0; bucket < count; bucket += 1) {
    const start = Math.floor((bucket * samples.length) / count);
    const end = Math.max(start + 1, Math.floor(((bucket + 1) * samples.length) / count));
    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    for (let index = start; index < end; index += 1) {
      const value = samples[index];
      if (value < min) {
        min = value;
      }
      if (value > max) {
        max = value;
      }
    }
    peaks.push({ min, max });
  }
  return peaks;
}

/**
 * Render peaks as a closed SVG band: the max edge drawn left to right, then
 * the min edge traced back. Samples are assumed in [-1, 1] (clamped if not);
 * y = 0 is the top of the box and the zero line sits at height / 2.
 */
export function peaksToPath(peaks: WavePeak[], width: number, height: number): string {
  if (peaks.length === 0 || width <= 0 || height <= 0) {
    return "";
  }
  const mid = height / 2;
  const step = width / peaks.length;
  const x = (index: number) => ((index + 0.5) * step).toFixed(2);
  const y = (value: number) => (mid - Math.max(-1, Math.min(1, value)) * mid).toFixed(2);
  const alongTop = peaks
    .map((peak, index) => `${index === 0 ? "M" : "L"} ${x(index)} ${y(peak.max)}`)
    .join(" ");
  const backAlongBottom = peaks
    .map((peak, index) => `L ${x(index)} ${y(peak.min)}`)
    .reverse()
    .join(" ");
  return `${alongTop} ${backAlongBottom} Z`;
}
