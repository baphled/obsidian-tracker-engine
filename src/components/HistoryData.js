// @ts-check
/**
 * HistoryData — date-windowed history view over DailySnapshot.
 *
 * Wraps DailySnapshot.lookup() into a sorted, bounded row array with a byDate
 * lookup map, window bounds, and a 7-day slice helper. All dates are
 * LOCAL-frame (derived via TrackerDates, never toISOString()).
 *
 * Constructor injection: snapshot (DailySnapshot instance), dates
 * (TrackerDates instance), and i18n (LocalisationAdapter) are all required.
 *
 * British English throughout.
 *
 * @module
 */

import { TrackerDates } from '../atoms/TrackerDates.js';

export class HistoryData {
  /**
   * @param {Object} deps
   * @param {Object} deps.snapshot — DailySnapshot instance (lookup() → Map)
   * @param {TrackerDates} deps.dates — TrackerDates instance
   * @param {Object} deps.i18n — LocalisationAdapter instance
   */
  constructor(deps) {
    if (!deps || !deps.snapshot) {
      throw new Error('HistoryData requires snapshot (DailySnapshot)');
    }
    if (!deps.dates) {
      throw new Error('HistoryData requires dates (TrackerDates)');
    }
    if (!deps.i18n) {
      throw new Error('HistoryData requires i18n (LocalisationAdapter)');
    }
    /** @private */
    this._snapshot = deps.snapshot;
    /** @private */
    this._dates = deps.dates;
    /** @private */
    this._i18n = deps.i18n;
    /** @private @type {Array<Object>} */
    this._rows = [];
  }

  /**
   * Build the history window.
   *
   * @param {Object} dv — Dataview API (passed through to DailySnapshot.lookup())
   * @param {Object} [opts]
   * @param {number} [opts.days=14] — Window length in days
   * @param {string} [opts.endDate] — Window end (ISO), defaults to today
   * @returns {{ rows: Array<Object>, byDate: Map<string, Object>, startISO: string, endISO: string }}
   */
  build(dv, { days = 14, endDate } = {}) {
    const endISO = endDate || this._dates.todayISO();
    const windowDates = this._dates.lastNDays(days, endISO);
    const startISO = windowDates[0];

    /** @type {Map<string, Object>} */
    const all = this._snapshot.lookup(dv);
    /** @type {Array<Object>} */
    const rows = [];

    for (const iso of windowDates) {
      if (all.has(iso)) {
        rows.push(all.get(iso));
      }
    }

    this._rows = rows;

    /** @type {Map<string, Object>} */
    const byDate = new Map();
    for (const r of rows) {
      byDate.set(r.date, r);
    }

    return { rows, byDate, startISO, endISO };
  }

  /**
   * Return the 7 most recent rows from the last build().
   * Returns an empty array before build() has been called.
   *
   * @returns {Array<Object>}
   */
  sliceSevenDay() {
    return this._rows.slice(-7);
  }
}
