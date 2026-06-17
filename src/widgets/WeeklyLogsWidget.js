// @ts-check
/**
 * WeeklyLogsWidget — weekly check-in cadence row for the Home check-in.
 *
 * Extracted from Home.md section 2 (L342–370). Shows a ✅ when this week's
 * check-in exists, otherwise a days-until-Sunday prompt plus a tap-to-log
 * link. Keeps the weekly reflection cadence visible on the home page.
 *
 * All date math goes through TrackerDates (weekStartISO, countInRange,
 * lastDayInfo, lastLabel, daysUntilSunday) so there is NO Luxon dependency —
 * the original Home block used `dv.date("today")` (Luxon) and
 * `(7 - today.weekday) % 7`; both are replaced by the local-frame atom.
 *
 * Constructor injection for all dependencies — no cJS() calls.
 *
 * British English throughout.
 * @module
 */

export class WeeklyLogsWidget {
  /**
   * @param {Object} deps
   * @param {Object} deps.queries — TrackerQueries-like (has safePagesByTag).
   * @param {Object} deps.dates — TrackerDates-like (weekStartISO, countInRange,
   *   lastDayInfo, lastLabel, daysUntilSunday).
   * @param {Object} deps.capture — TemplaterCapture-like (has captureLink).
   */
  constructor(deps) {
    if (!deps || !deps.queries || !deps.dates || !deps.capture) {
      throw new Error("WeeklyLogsWidget requires { queries, dates, capture }");
    }
    /** @private */ this._queries = deps.queries;
    /** @private */ this._dates = deps.dates;
    /** @private */ this._capture = deps.capture;
  }

  /**
   * Render the weekly check-in status card.
   *
   * @param {Object} dv — Dataview API.
   * @param {HTMLElement} container
   * @param {Object} [opts]
   * @param {string} [opts.tag] weekly check-in tag (default
   *   "#type/weekly-checkin"). Excludes the cannabis weekly-review sub-tag the
   *   way Home.md does (caller passes a pre-filtered tag if needed).
   * @param {string} [opts.template] Templater template basename (default
   *   "🪞 Weekly Check-in").
   * @param {string} [opts.label] human label for the capture link (default
   *   "🗓 Weekly check-in").
   */
  async render(dv, container, opts) {
    try {
      const td = this._dates;
      const tag = (opts && opts.tag) || "#type/weekly-checkin";
      const template = (opts && opts.template) || "🪞 Weekly Check-in";
      const label = (opts && opts.label) || "🗓 Weekly check-in";

      const pages = this._queries.safePagesByTag(dv, tag) || [];

      const weekStart = td.weekStartISO();
      const doneThisWeek = td.countInRange(pages, weekStart) > 0;
      const lastCheckin = td.lastDayInfo(pages);
      const lastLabelStr = td.lastLabel(lastCheckin);
      // Replaces Home's `(7 - today.weekday) % 7` (Luxon). daysUntilSunday
      // returns 0 on Sunday; identical semantics, local-frame.
      const daysToSunday = td.daysUntilSunday();

      let statusText;
      if (doneThisWeek) {
        statusText = `🪞 ✅ Done this week (last: ${lastLabelStr})`;
      } else if (daysToSunday === 0) {
        statusText = `🪞 ⚠️ Due today · last: ${lastLabelStr}`;
      } else {
        statusText = `🪞 due Sunday (in ${daysToSunday}d) · last: ${lastLabelStr}`;
      }

      const card = document.createElement("div");
      card.style.cssText = "margin: 8px 0; padding: 10px 14px; border-radius: 6px; background: var(--background-secondary); border-left: 3px solid #8a6fae; display: flex; gap: 10px; align-items: center; flex-wrap: wrap;";

      const lbl = document.createElement("span");
      lbl.style.cssText = "font-weight: 600;";
      lbl.textContent = "🗓 Weekly:";
      card.appendChild(lbl);

      const status = document.createElement("span");
      status.textContent = statusText;
      card.appendChild(status);

      // Tap-to-log only when this week's check-in is still missing.
      if (!doneThisWeek) {
        card.appendChild(this._capture.captureLink(label, template, false));
      }

      (container || (dv && dv.container)).appendChild(card);
    } catch (err) {
      console.error("[weekly-logs] render failed:", err);
    }
  }
}
