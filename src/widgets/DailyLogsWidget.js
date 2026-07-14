// @ts-check
/**
 * DailyLogsWidget — one-row-per-daily-tracker card for the Home check-in.
 *
 * Extracted from Home.md section 1 (L297–340). For every daily tracker shows
 * ✅ + streak count when logged (using the nightBefore shift for sleep), or
 * the tracker's emoji plus a tap-to-log link when still missing. A header
 * summarises progress as "📋 Daily logs (done/total)".
 *
 * All date logic goes through TrackerDates (dayISOSet, isLogged, streak,
 * hasTag) so there is no Luxon dependency. Each tracker is queried through
 * the injected `queries` adapter, so the widget is self-contained.
 *
 * Constructor injection for all dependencies — no cJS() calls.
 *
 * British English throughout.
 * @module
 */

import { TrackerDates } from '../atoms/TrackerDates.js';
import { TAGS } from '../constants/tags.js';

export class DailyLogsWidget {
  /**
   * @param {Object} deps
   * @param {Object} deps.queries — TrackerQueries-like (has safePagesByTag).
   * @param {Object} deps.dates — TrackerDates-like (dayISOSet, isLogged,
   *   streak). Must also expose the static hasTag for excludeTags filtering.
   * @param {Object} deps.capture — TemplaterCapture-like (has captureLink).
   */
  constructor(deps) {
    if (!deps || !deps.queries || !deps.dates || !deps.capture) {
      throw new Error("DailyLogsWidget requires { queries, dates, capture }");
    }
    /** @private */ this._queries = deps.queries;
    /** @private */ this._dates = deps.dates;
    /** @private */ this._capture = deps.capture;
  }

  /**
   * Default daily tracker row (matches Home.md section 1). Sleep uses
   * nightBefore (checks yesterday — sleep logs cover the prior night) and
   * excludes night-routine pages; Self-Care excludes the routine sub-logs so
   * it isn't double-counted with Morning / Wind-Down.
   *
   * Each descriptor: { label, short, tag, template, nightBefore?, excludeTags? }.
   *
   * @returns {Array<Object>}
   * @private
   */
  _defaultTrackers() {
    return [
      { label: "💤 Sleep", short: "💤", tag: TAGS.SLEEP, template: "💤 Daily Sleep Tracker", nightBefore: true, excludeTags: [TAGS.NIGHT_ROUTINE] },
      { label: "🌞 Morning", short: "🌞", tag: TAGS.MORNING_ROUTINE, template: "🌞 Morning Routine" },
      { label: "🌙 Wind-Down", short: "🌙", tag: TAGS.NIGHT_ROUTINE, template: "🌙 Wind-Down Routine" },
      { label: "🌱 Self-Care", short: "🌱", tag: TAGS.SELFCARE, template: "🌱 Self-Care Tracker", excludeTags: [TAGS.MORNING_ROUTINE, TAGS.NIGHT_ROUTINE] },
      { label: "🔥 Burn", short: "🔥", tag: TAGS.CALORIE_TRACKER, template: "🔥 Daily Burn Tracker" },
    ];
  }

  /**
   * Render the daily-logs card.
   *
   * @param {Object} dv — Dataview API.
   * @param {HTMLElement} container
   * @param {Object} [opts]
   * @param {Array<Object>} [opts.trackers] override the default tracker row.
   */
  async render(dv, container, opts) {
    try {
      const td = this._dates;
      const trackers = (opts && Array.isArray(opts.trackers) && opts.trackers.length)
        ? opts.trackers
        : this._defaultTrackers();

      // Resolve each tracker once: query, exclude-tag filter, logged + streak.
      const resolved = trackers.map((t) => {
        let pages = this._queries.safePagesByTag(t.tag) || [];
        if (t.excludeTags && t.excludeTags.length) {
          pages = pages.filter((p) => !t.excludeTags.some((et) => TrackerDates.hasTag(p, et)));
        }
        const set = td.dayISOSet(pages);
        const done = td.isLogged(t, set);
        const streakCount = done ? td.streak(set) : 0;
        return { t, done, streakCount };
      });

      const doneCount = resolved.filter((r) => r.done).length;

      const card = document.createElement("div");
      card.style.cssText = "margin: 8px 0; padding: 10px 14px; border-radius: 6px; background: var(--background-secondary); border-left: 3px solid var(--text-accent);";

      const h = document.createElement("div");
      h.style.cssText = "font-weight: 600; margin-bottom: 6px;";
      h.textContent = `📋 Daily logs (${doneCount}/${resolved.length})`;
      card.appendChild(h);

      const row = document.createElement("div");
      row.style.cssText = "display: flex; gap: 16px; flex-wrap: wrap; align-items: center;";

      for (const { t, done, streakCount } of resolved) {
        const cell = document.createElement("div");
        cell.style.cssText = "display: flex; align-items: center; gap: 4px;";
        const status = document.createElement("span");
        if (done) {
          // Matches Home: "💤 ✅" or "💤 ✅ 3" when the streak is 2+.
          status.textContent = `${t.short} ✅${streakCount > 1 ? ` ${streakCount}` : ""}`;
          cell.appendChild(status);
        } else {
          status.textContent = t.short;
          cell.appendChild(status);
          cell.appendChild(this._capture.captureLink(t.label, t.template, false));
        }
        row.appendChild(cell);
      }
      card.appendChild(row);

      (container || (dv && dv.container)).appendChild(card);
    } catch (err) {
      console.error("[daily-logs] render failed:", err);
    }
  }
}
