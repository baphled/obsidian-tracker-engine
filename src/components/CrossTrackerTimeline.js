// @ts-check
/**
 * CrossTrackerTimeline — data-gathering component for cross-tracker event
 * timelines. Collects events from multiple tracker types, normalises them
 * into a unified event format, and sorts by time for timeline rendering.
 *
 * Constructor injection: all dependencies (TrackerQueries, TrackerDates) are
 * injected, enabling full testability outside Obsidian.
 *
 * @module
 */

export class CrossTrackerTimeline {
  /**
   * @param {Object} opts
   * @param {Object} opts.queries — TrackerQueries instance (safePagesByTag)
   * @param {Object} opts.dates   — TrackerDates instance (pageDateISO, timeToMinutes, entryTime)
   */
  constructor({ queries, dates }) {
    /** @type {Object} */
    this._queries = queries;
    /** @type {Object} */
    this._dates = dates;
  }

  /**
   * Resolve entry time from a page using a specific list of time fields.
   * Tries each field in order; returns the first match formatted as HH:mm.
   * Falls back to filename-based time extraction and then to null.
   *
   * @param {Object} page - Dataview page
   * @param {Array<string>} timeFields - priority-ordered field names
   * @returns {string|null}
   * @private
   */
  _resolveEntryTime(page, timeFields) {
    if (!page) return null;
    for (const field of timeFields) {
      const val = page[field];
      if (val != null && /^\d{1,2}:\d{2}/.test(String(val))) {
        return String(val).slice(0, 5);
      }
    }
    // Filename fallback: extract last 4 digits as HHmm
    if (page.file && page.file.name) {
      const digits = String(page.file.name).match(/(\d{4})(?=\D|$)/g);
      if (digits && digits.length) {
        const last4 = digits[digits.length - 1];
        const hh = last4.slice(0, 2);
        const mm = last4.slice(2);
        const h = parseInt(hh, 10);
        const m = parseInt(mm, 10);
        if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
          return `${hh}:${mm}`;
        }
      }
    }
    return null;
  }

  /**
   * Gather events across multiple tracker configs for a given date.
   *
   * For each config:
   *   1. Query pages via safePagesByTag
   *   2. Filter to pages matching todayISO
   *   3. Extract time via entryTime, compute sortKey via timeToMinutes
   *   4. Call summaryFn (default: returns "") for the summary string
   *   5. Build a normalised event object
   *
   * Errors per config are caught and logged; failed configs are skipped.
   *
   * @param {Object} dv — Dataview API (passed through to queries)
   * @param {string} todayISO — YYYY-MM-DD date to filter events
   * @param {Array<Object>} configs — tracker configurations
   * @param {string} configs[].tag — Dataview tag to query (e.g. "#type/cannabis")
   * @param {string} configs[].kind — event kind identifier
   * @param {string} configs[].label — human-readable tracker label
   * @param {string} configs[].icon — emoji or symbol for the tracker
   * @param {Array<string>} [configs[].timeFields] — priority-ordered time field names
   * @param {function(Object): string} [configs[].summaryFn] — extracts summary from page
   * @returns {Array<Object>} sorted event objects (earliest first)
   */
  gatherEvents(dv, todayISO, configs) {
    /** @type {Array<Object>} */
    const events = [];

    for (const config of configs) {
      try {
        const pages = this._queries.safePagesByTag(dv, config.tag);
        const matching = pages.filter(
          (page) => this._dates.pageDateISO(page) === todayISO
        );

        for (const page of matching) {
          // Use timeFields from config if provided; otherwise fall back to
          // entryTime (which tries dose_time, consumed_time, check_time).
          const time = (config.timeFields && config.timeFields.length > 0)
            ? this._resolveEntryTime(page, config.timeFields)
            : this._dates.entryTime(page);
          const summary = config.summaryFn
            ? config.summaryFn(page)
            : "";

          events.push({
            time,
            sortKey: this._dates.timeToMinutes(time),
            kind: config.kind,
            label: config.label,
            icon: config.icon,
            summary,
            page,
          });
        }
      } catch (err) {
        console.warn(
          `[CrossTrackerTimeline] error processing config "${config.tag}":`,
          err
        );
      }
    }

    events.sort((a, b) => a.sortKey - b.sortKey);
    return events;
  }

  /**
   * Gather pages for a specific tag filtered to a single date.
   *
   * @param {Object} dv — Dataview API
   * @param {string} tag — Dataview tag to query
   * @param {string} dateISO — YYYY-MM-DD date to match
   * @returns {Array<Object>} filtered pages (unsorted)
   */
  gatherByDate(dv, tag, dateISO) {
    const pages = this._queries.safePagesByTag(dv, tag);
    return pages.filter((page) => this._dates.pageDateISO(page) === dateISO);
  }

  /**
   * Gather pages for a specific tag within a date range (inclusive).
   *
   * Uses Date.parse for reliable ISO date comparison.
   *
   * @param {Object} dv — Dataview API
   * @param {string} tag — Dataview tag to query
   * @param {string} fromISO — start date YYYY-MM-DD (inclusive)
   * @param {string} toISO — end date YYYY-MM-DD (inclusive)
   * @returns {Array<Object>} filtered pages (unsorted)
   */
  gatherByDateRange(dv, tag, fromISO, toISO) {
    const fromMs = Date.parse(fromISO);
    const toMs = Date.parse(toISO);

    const pages = this._queries.safePagesByTag(dv, tag);
    return pages.filter((page) => {
      const pageISO = this._dates.pageDateISO(page);
      if (!pageISO) return false;
      const pageMs = Date.parse(pageISO);
      return pageMs >= fromMs && pageMs <= toMs;
    });
  }
}
