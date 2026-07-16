/**
 * Human-readable byte weights for the scale: exact bytes under a kilobyte,
 * one decimal place in KB below 100 KB, whole KB above, two decimals in MB.
 * Pure so the scale can be audited without a DOM.
 */
export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return "—";
  }
  if (bytes < 1024) {
    return `${Math.round(bytes)} B`;
  }
  const kb = bytes / 1024;
  if (kb < 1024) {
    return kb >= 100 ? `${Math.round(kb)} KB` : `${kb.toFixed(1)} KB`;
  }
  return `${(kb / 1024).toFixed(2)} MB`;
}

/**
 * How many times lighter the compressed crate is: one decimal below 10×,
 * whole numbers above. Undefined weights (still measuring) read as an em dash.
 */
export function formatRatio(masterBytes?: number, compressedBytes?: number): string {
  if (
    masterBytes === undefined ||
    compressedBytes === undefined ||
    !Number.isFinite(masterBytes) ||
    !Number.isFinite(compressedBytes) ||
    compressedBytes <= 0 ||
    masterBytes <= 0
  ) {
    return "—";
  }
  const ratio = masterBytes / compressedBytes;
  return ratio >= 10 ? `${Math.round(ratio)}×` : `${ratio.toFixed(1)}×`;
}

/**
 * The wire a bundled URL rides, for the evidence readout only: "http:" when
 * dev serves cargo over the network (bundled URLs are root-relative paths
 * there, so they resolve against the document), "data:" when the exported
 * artifact carries the bytes inline. No behavior may branch on this — the
 * URL stays an opaque handle everywhere else; display is the one sanctioned
 * use of the scheme.
 */
export function wireScheme(url: string, base: string): string {
  try {
    return new URL(url, base).protocol;
  } catch {
    return "—";
  }
}

/**
 * Bar width for a specimen, as a percentage of its row's master weight.
 * Slivers clamp to a visible floor — the printed bytes carry the precision;
 * the bar carries the drama.
 */
export function barPercent(bytes?: number, masterBytes?: number): number {
  if (
    bytes === undefined ||
    masterBytes === undefined ||
    !Number.isFinite(bytes) ||
    !Number.isFinite(masterBytes) ||
    masterBytes <= 0
  ) {
    return 0;
  }
  return Math.min(100, Math.max(0.75, (bytes / masterBytes) * 100));
}
