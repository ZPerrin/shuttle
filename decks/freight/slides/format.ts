/**
 * Human-readable byte weights for the packing list: exact bytes under a
 * kilobyte, one decimal place in KB below 100 KB, whole KB above, two decimals
 * in MB. Pure so the weights can be audited without a DOM.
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
