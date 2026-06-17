// @ts-check
/**
 * TrackerStats — pure statistical helpers for tracker data.
 *
 * All methods are static; no constructor state. Filter inputs to finite numbers
 * before computing. Return null for insufficient data rather than throwing.
 *
 * British English throughout.
 *
 * @module
 */
class TrackerStats {
  /**
   * Filter an array to only finite numbers.
   * @param {any[]} nums
   * @returns {number[]}
   */
  static _finite(nums) {
    return nums.filter((n) => typeof n === 'number' && Number.isFinite(n));
  }

  /**
   * Arithmetic mean of finite numbers in `nums`.
   * Returns null if no finite numbers are present.
   *
   * @param {any[]} nums - Values to average; non-finite entries are ignored.
   * @returns {number|null}
   */
  static avg(nums) {
    const valid = TrackerStats._finite(nums);
    if (valid.length === 0) return null;
    const sum = valid.reduce((a, b) => a + b, 0);
    return sum / valid.length;
  }

  /**
   * Sample standard deviation (divides by n-1).
   * Returns null if fewer than 2 finite numbers.
   *
   * @param {any[]} nums - Values to compute; non-finite entries are ignored.
   * @returns {number|null}
   */
  static stdDev(nums) {
    const valid = TrackerStats._finite(nums);
    if (valid.length < 2) return null;
    const mean = valid.reduce((a, b) => a + b, 0) / valid.length;
    const variance = valid.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (valid.length - 1);
    return Math.sqrt(variance);
  }

  /**
   * Percentile using linear interpolation (Excel PERCENTILE.INC).
   * `pct` is 0–100. Edge cases: 0 → min, 100 → max.
   * Returns null if no finite numbers.
   *
   * @param {any[]} nums - Values to rank; non-finite entries are ignored.
   * @param {number} pct - Percentile in range 0–100.
   * @returns {number|null}
   */
  static percentile(nums, pct) {
    const valid = TrackerStats._finite(nums);
    if (valid.length === 0) return null;
    const sorted = [...valid].sort((a, b) => a - b);
    const n = sorted.length;
    if (n === 1) return sorted[0];
    // PERCENTILE.INC: rank = pct/100 * (n-1), then interpolate
    const rank = (pct / 100) * (n - 1);
    const lower = Math.floor(rank);
    const upper = Math.ceil(rank);
    if (lower === upper) return sorted[lower];
    const frac = rank - lower;
    return sorted[lower] + frac * (sorted[upper] - sorted[lower]);
  }

  /**
   * Format a number for display.
   * - null / undefined / NaN → em dash "—"
   * - non-number → String(n)
   * - number → n.toFixed(digits)
   *
   * @param {any} n - Value to format.
   * @param {number} [digits=1] - Decimal places for numeric output.
   * @returns {string}
   */
  static fmtNum(n, digits = 1) {
    if (n === null || n === undefined) return '—';
    if (typeof n === 'number') {
      if (Number.isNaN(n)) return '—';
      return n.toFixed(digits);
    }
    return String(n);
  }
}

export { TrackerStats };
