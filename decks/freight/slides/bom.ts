/**
 * Bill-of-materials math for the packing list: pure so the totals can be
 * audited without a DOM. A row carries a master weight and (once packing has
 * run) a packed weight; the totals fold the rows into the numbers the doctrine
 * slide prints — master, packed, and the base64-inlined estimate.
 */

export type BomRow = {
  file: string;
  masterBytes?: number;
  packedBytes?: number;
};

export type BomTotals = {
  master?: number;
  packed?: number;
  inlined?: number;
};

/**
 * Fold rows into totals. Each total sums only the rows whose weight is defined,
 * so a hole leaves a partial sum rather than NaN, and a total with no defined
 * rows is left undefined. The inlined estimate — packed × 4/3, rounded up, the
 * base64 surcharge — is offered only when every row already has a packed weight.
 */
export function bomTotals(rows: BomRow[]): BomTotals {
  const masterValues = rows
    .map((row) => row.masterBytes)
    .filter((bytes): bytes is number => bytes !== undefined);
  const packedValues = rows
    .map((row) => row.packedBytes)
    .filter((bytes): bytes is number => bytes !== undefined);

  const totals: BomTotals = {};
  if (masterValues.length > 0) {
    totals.master = masterValues.reduce((sum, bytes) => sum + bytes, 0);
  }
  if (packedValues.length > 0) {
    totals.packed = packedValues.reduce((sum, bytes) => sum + bytes, 0);
  }
  if (rows.length > 0 && packedValues.length === rows.length) {
    totals.inlined = Math.ceil((totals.packed! * 4) / 3);
  }
  return totals;
}

/**
 * How many times lighter the packed crate is: one decimal below 10×, whole
 * numbers above. Undefined weights (still measuring) read as an em dash.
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
