// @ts-check
/**
 * SafeSection — error boundary for DataviewJS dashboard section rendering.
 *
 * Wraps a section renderer function in a try/catch, isolating failures so a
 * single bad panel cannot blank the whole dashboard. Logs the error and
 * surfaces a one-line notice to the user instead.
 *
 * Extracted from duplicated implementations in:
 *   - cannabis-dose-log/dashboard.js (line 118)
 *   - state-check-log/dashboard.js (line 83)
 *
 * No constructor injection needed — operates on the dv API directly.
 *
 * British English throughout.
 * @module
 */

export class SafeSection {
  /**
   * Execute a section renderer safely, catching and surfacing errors.
   *
   * @param {Object} dv — Dataview API (has .paragraph() method)
   * @param {string} label — human-readable section name
   * @param {function(): void} fn — the section renderer function to call
   * @returns {void}
   */
  static safeSection(dv, label, fn) {
    try {
      fn();
    } catch (err) {
      console.error(`[SafeSection] section "${label}" failed:`, err);
      const message =
        err && err.message ? err.message : err;
      dv.paragraph(`_⚠ ${label} unavailable: ${message}_`);
    }
  }
}
