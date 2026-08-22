// @ts-check
/**
 * TrackerCorrelations — cross-tracker correlation helpers (Sleep × Cannabis).
 *
 * Invoke via:
 *   import { TrackerCorrelations } from './TrackerCorrelations.js';
 *   const tc = new TrackerCorrelations();
 *   const result = tc.correlate(dv, daysToCheck);
 *
 * British English throughout.
 *
 * @module
 */

import { CannabisCorrelation } from "../analytics/CannabisCorrelation.js";
import { TrackerDates } from './TrackerDates.js';
import { TIMEOUTS } from "../constants/timeouts.js";
import { sleepHoursFromPage } from "./TrackerDerive.js";
const _td = new TrackerDates();

class TrackerCorrelations {
  constructor() {
    /** @type {CannabisCorrelation} */
    this._cannabis = new CannabisCorrelation();
  }

  // The local calendar date `delta` days after `dateISO` (YYYY-MM-DD).
  _shiftISO(dateISO, delta) {
    const ms = Date.parse(dateISO + "T00:00:00") + delta * TIMEOUTS.ONE_DAY_MS;
    const d = new Date(ms);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  // Aggregate cannabis doses by calendar date. Returns Map<dateISO, { g, ml, sessions, products }>.
  dailyCannabisTotals(dv, days) {
    return this._cannabis.dailyCannabisTotals(dv, days);
  }

  // Aggregate sleep by calendar date. Returns Map<dateISO, { hours, energy, mood, quality }>.
  nightlySleep(dv, days) {
    const result = new Map();
    const allSleep = this._safePagesByTag(dv, "#type/sleep");
    for (const p of allSleep) {
      const d = _td.pageDateISO(p);
      if (!d) continue;
      const matchesRange = days.some((day) => day === d);
      if (!matchesRange) continue;
      if (!result.has(d)) {
        result.set(d, {
          hours: sleepHoursFromPage(p),
          energy: typeof p.energy === "number" ? p.energy : null,
          mood: typeof p.sleep_mood === "string" ? p.sleep_mood : (typeof p.mood === "string" ? p.mood : null), // backcompat
          quality: typeof p.quality === "string" ? p.quality : null
        });
      }
    }
    return result;
  }

  // Correlate cannabis doses with sleep.
  correlate(dv, daysToCheck) {
    const cannabisByDate = this.dailyCannabisTotals(dv, daysToCheck);
    const sleepByDate = this.nightlySleep(dv, daysToCheck);

    const rows = [];
    const cannabisDays = [];
    const nonCannabisDays = [];
    const sleepAfterCannabis = [];
    const sleepAfterNoCannabis = [];
    const energyAfterCannabis = [];
    const energyAfterNoCannabis = [];

    for (const dateISO of daysToCheck) {
      const cannabis = cannabisByDate.get(dateISO);
      const sleepThatNight = sleepByDate.get(dateISO);

      const nextDateISO = this._shiftISO(dateISO, 1);
      const sleepNextNight = sleepByDate.get(nextDateISO);
      const energyNextDay = sleepNextNight ? sleepNextNight.energy : null;

      if (cannabis && cannabis.sessions > 0) {
        cannabisDays.push({ dateISO, cannabis, sleepThatNight, sleepNextNight, energyNextDay });
        if (sleepThatNight && typeof sleepThatNight.hours === "number") {
          sleepAfterCannabis.push(sleepThatNight.hours);
        }
        if (energyNextDay !== null) {
          energyAfterCannabis.push(energyNextDay);
        }
        rows.push({
          dateISO,
          cannabisG: cannabis.g,
          cannabisMl: cannabis.ml,
          cannabisSessions: cannabis.sessions,
          sleepThatNight_h: sleepThatNight ? sleepThatNight.hours : null,
          sleepNextNight_h: sleepNextNight ? sleepNextNight.hours : null,
          energyNextDay: energyNextDay
        });
      } else {
        nonCannabisDays.push({ dateISO, sleepThatNight, sleepNextNight, energyNextDay });
        if (sleepThatNight && typeof sleepThatNight.hours === "number") {
          sleepAfterNoCannabis.push(sleepThatNight.hours);
        }
        if (energyNextDay !== null) {
          energyAfterNoCannabis.push(energyNextDay);
        }
      }
    }

    const avg = (arr) => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;
    const stats = {
      cannabisDayCount: cannabisDays.length,
      nonCannabisDayCount: nonCannabisDays.length,
      pairedCannabisWithSleep: sleepAfterCannabis.length,
      avgSleepAfterCannabis: avg(sleepAfterCannabis),
      avgSleepAfterNoCannabis: avg(sleepAfterNoCannabis),
      avgEnergyAfterCannabis: avg(energyAfterCannabis),
      avgEnergyAfterNoCannabis: avg(energyAfterNoCannabis)
    };

    return { rows, stats };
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
      console.warn("[tracker-correlations] _safePagesByTag failed for", tag, err);
      return [];
    }
  }
}

export { TrackerCorrelations };
