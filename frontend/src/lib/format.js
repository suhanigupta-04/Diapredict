/** Shared formatting helpers used by the dataset and compare pages. */

/**
 * Format a number for display in dataset tables.
 *
 * Null, undefined, NaN and Infinity render as a dash so missing or
 * non-computable statistics never leak non-finite values into the view.
 */
export function formatNumber(value) {
  if (value == null) return "—";
  if (!Number.isFinite(value)) return "—";
  if (Number.isInteger(value)) return String(value);
  if (Math.abs(value) >= 1000) return value.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (Math.abs(value) >= 100) return value.toLocaleString(undefined, { maximumFractionDigits: 2 });
  if (Math.abs(value) >= 10) return value.toLocaleString(undefined, { maximumFractionDigits: 3 });
  return value.toLocaleString(undefined, { maximumFractionDigits: 4 });
}

/**
 * Format a z-score for the compare page.
 *
 * Z-scores are signed and usually small, so we show up to two decimals and
 * always include the sign so a reader can tell positive from negative at a
 * glance. Missing or non-finite z-scores render as a dash.
 */
export function formatZ(value) {
  if (value == null) return "—";
  if (!Number.isFinite(value)) return "—";
  return (value > 0 ? "+" : "") + value.toFixed(2);
}
