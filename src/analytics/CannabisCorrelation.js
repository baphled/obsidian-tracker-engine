// @ts-check
/**
 * CannabisCorrelation — cannabis dose-log aggregation and correlation helpers.
 *
 * Invoke via:
 *   import { CannabisCorrelation } from './CannabisCorrelation.js';
 *   const cc = new CannabisCorrelation();
 *   const totals = cc.dailyCannabisTotals(dv, days);
 *
 * British English throughout.
 *
 * @module
 */

import { TrackerDates } from '../atoms/TrackerDates.js';

const _td = new TrackerDates();

class CannabisCorrelation {
  /**
   * Aggregate cannabis doses by calendar date.
   * @param {Object} dv - Dataview API.
   * @param {string[]} days - Array of ISO date strings (YYYY-MM-DD) to include.
   * @returns {Map<string, { g: number, ml: number, sessions: number, products: string[] }>}
   */
  dailyCannabisTotals(dv, days) {
    const result = new Map();
    const allDoses = this._safePagesByTag(dv, '#type/cannabis-dose-log');
    for (const p of allDoses) {
      const d = _td.pageDateISO(p);
      if (!d) continue;
      const matchesRange = days.some((day) => day === d);
      if (!matchesRange) continue;
      if (!result.has(d)) {
        result.set(d, { g: 0, ml: 0, sessions: 0, products: new Set() });
      }
      const entry = result.get(d);
      entry.sessions++;
      if (p.route === 'flower' && typeof p.amount_g === 'number') entry.g += p.amount_g;
      if (p.route === 'oil' && typeof p.amount_ml === 'number') entry.ml += p.amount_ml;
      if (p.product) entry.products.add(String(p.product));
    }
    for (const entry of result.values()) {
      entry.products = [...entry.products];
    }
    return result;
  }

  /**
   * Safe Dataview query with error handling. Queries `dv.pages(tag)` and
   * returns an array (empty on error).
   * @param {Object} dv - Dataview API.
   * @param {string} tag - Tag to query (with or without leading "#").
   * @returns {Array} Dataview page objects.
   */
  _safePagesByTag(dv, tag) {
    if (!dv || !tag) return [];
    try {
      const r = dv.pages(tag);
      return r ? Array.from(r) : [];
    } catch (err) {
      console.warn('[cannabis-correlation] _safePagesByTag failed for', tag, err);
      return [];
    }
  }
}

export { CannabisCorrelation };
